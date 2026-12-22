"""Render Exact Change's arrangement of Pocket Altitude: three stems of the same 32 bars that play together, so the game
can open them one by one, and the finish answer. The tune and its band (marimba, electric piano, whistle, glockenspiel)
come from the committed MIDI scores through FluidSynth and GeneralUser GS, as in the other games; the drums, the bass
and the synths are made here. See audio/change/README.md.

    python tools/make_change_audio.py [--fluidsynth PATH] [--soundfont PATH]
"""
import argparse
from pathlib import Path
import struct
import subprocess

import numpy as np
from scipy.signal import butter, sosfilt
import soundfile as sf

from make_downhill_music import Note, ROOT, read_score, variable

OUT, WORK = ROOT / "audio/change", ROOT / ".mnot-qa/change-audio"
RATE, BPM, BARS, LEAD = 44100, 132, 32, .04        # LEAD: the first downbeat comes this much into each file
BEAT = 60 / BPM
PERIOD = round(BARS * 4 * BEAT * RATE)
rng = np.random.default_rng(1337)


def hz(key): return 440 * 2 ** ((key - 69) / 12)
def clock(seconds): return np.arange(round(seconds * RATE)) / RATE
def cut(x, kind, freq, order=2): return sosfilt(butter(order, freq, kind, fs=RATE, output="sos"), x, axis=0)


def put(track, sound, beat, gain=1., pan=0.):
    """Add a mono or stereo sound at a beat; what runs over the end comes back in at the start, so the loop is whole."""
    if sound.ndim == 1:
        a = (pan + 1) * np.pi / 4
        sound = np.stack([sound * np.cos(a), sound * np.sin(a)], 1) * 2 ** .5
    at = (round(beat * BEAT * RATE) + np.arange(len(sound))) % len(track)
    track[at] += sound * gain


def saw(freq, seconds, detune=(0.,), phase=None):
    """Band-limited enough: a saw with its step smoothed (polyBLEP)"""
    t, out = clock(seconds), 0
    for cents in detune:
        step = freq * 2 ** (cents / 1200) / RATE
        p = (rng.random() if phase is None else phase) + np.arange(len(t)) * step
        p %= 1
        x = 2 * p - 1
        low, high = p < step, p > 1 - step
        u = p[low] / step; x[low] -= u + u - u * u - 1
        u = (p[high] - 1) / step; x[high] -= u * u + u + u + 1
        out = out + x
    return out / len(detune) ** .5


def shape(seconds, attack, decay, hold=0., release=.02):
    t = clock(seconds)
    env = np.minimum(1, t / attack) * np.where(t < attack + hold, 1, np.exp(-(t - attack - hold) / decay))
    n = round(release * RATE)
    env[-n:] *= np.linspace(1, 0, n)
    return env


# ------------------------------------------------------------------ the drums

def kick():
    t = clock(.42)
    body = np.sin(2 * np.pi * (47 * t + 210 * .032 * (1 - np.exp(-t / .032)))) * np.exp(-t / .17)
    click = cut(rng.standard_normal(len(t)), "high", 1800) * np.exp(-t / .004) * .22
    return np.tanh(2.1 * (body + click)) * shape(.42, .0008, 9)
def snare():
    t = clock(.3)
    body = (np.sin(2 * np.pi * 186 * t) + .6 * np.sin(2 * np.pi * 331 * t)) * np.exp(-t / .055)
    return np.tanh(1.6 * (body * .7 + cut(rng.standard_normal(len(t)), "bandpass", [900, 9000]) * np.exp(-t / .085) * .85))
def clap():
    t, out = clock(.34), 0
    for late in (0, .011, .023): out = out + np.where(t >= late, np.exp(-np.maximum(0, t - late) / (.012 if late < .02 else .085)), 0)
    noise = rng.standard_normal((len(t), 2))
    return cut(noise, "bandpass", [950, 6500]) * out[:, None] * .8
def hat(length=.05): return cut(rng.standard_normal(round((length * 5) * RATE)), "high", 7600, 4) * shape(length * 5, .0006, length)
def tom(freq):
    t = clock(.4)
    return np.sin(2 * np.pi * (freq * t + freq * .02 * (1 - np.exp(-t / .03)))) * np.exp(-t / .12) + .1 * rng.standard_normal(len(t)) * np.exp(-t / .02)
def crash():
    t = clock(2.6)
    return cut(rng.standard_normal((len(t), 2)), "high", 3800) * (np.exp(-t / .62) * np.minimum(1, t / .002))[:, None]
def shaker(): return cut(rng.standard_normal(round(.09 * RATE)), "bandpass", [4200, 11000]) * np.sin(np.linspace(0, np.pi, round(.09 * RATE))) ** 2
def coin(key):
    t = clock(.5)
    return sum(a * np.sin(2 * np.pi * hz(key) * k * t) * np.exp(-t / d) for a, k, d in [(1, 1, .16), (.5, 2.76, .09), (.25, 5.4, .04)])


def pump(track, depth, length=.13):
    """Everything makes way for the kick"""
    phase = (np.arange(len(track)) / RATE) % BEAT
    dip = np.minimum(1, phase / .004) * np.exp(-np.maximum(0, phase - .02) / length)
    return track * (1 - depth * dip)[:, None]


def roots(score):
    """The tune's own bass line: the root and the fifth of every bar"""
    out = []
    for bar in range(BARS):
        low = sorted((n for n in score.notes if n.channel == 2 and bar * 4 <= n.beat + .02 < bar * 4 + 4), key=lambda n: n.beat)
        chord = sorted({n.key for n in score.notes if n.channel == 1 and bar * 4 <= n.beat + .02 < bar * 4 + 2})
        out.append((low[0].key, low[-1].key, chord))
    return out


# A/A'/B/A'': four on the floor, then with a clap and running hats; half time in the first half of B and a build in the
# second; all of it for the last eight bars
def drive(score):
    drums, bass = np.zeros((PERIOD, 2)), np.zeros((PERIOD, 2))
    k, s, c, h, o, sh, cr = kick(), snare(), clap(), hat(.022), hat(.09), shaker(), crash()
    for bar in range(BARS):
        at, part, last = bar * 4, bar // 8, bar % 8 == 7
        half = 16 <= bar < 20
        for beat in range(4):
            if not half or beat in (0,): put(drums, k, at + beat, 1.)
            put(drums, o, at + beat + .5, .2, .12)
            if beat % 2 and not half: put(drums, s, at + beat, .42 if part == 0 else .5); put(drums, c, at + beat, .22 if part == 0 else .5)
        if half: put(drums, s, at + 2, .72); put(drums, c, at + 2, .6); put(drums, k, at + 1.75, .8); put(drums, k, at + 2.75, .7)
        for i in range(16):
            if part or i % 2 == 0: put(drums, h, at + i / 4, (.12 if i % 4 == 0 else .08 if i % 2 == 0 else .055) * (1.15 if part == 3 else 1), -.18)
            if part in (1, 3): put(drums, sh, at + i / 4, .06 + .04 * (i % 4 == 2), .4)
        if bar % 8 == 0: put(drums, cr, at, .2)
        if bar in (22, 23):
            for i in range(8 if bar == 22 else 14): put(drums, s, at + i * (.5 if bar == 22 else .25), .16 + .3 * (i + (0 if bar == 22 else 8)) / 22)
        elif last:
            for i, f in enumerate([190, 150, 120, 95]): put(drums, tom(f), at + 3 + i / 4, .62, -.4 + .27 * i)
        # the bass: a pumping line of eighths with its octave on the off-beat, an answer at the end of every other bar
        root, fifth, _ = score_roots[bar]
        line = [(0, root, .42), (.5, root + 12, .3), (1, root, .42), (1.5, root + 12, .3), (2, root, .42), (2.5, root + 12, .3), (3, fifth, .42), (3.5, fifth + 12, .3)]
        if half: line = [(0, root, 1.4), (1.75, root, .3), (2, root, .9), (3.25, fifth, .3), (3.5, root + 12, .3)]
        elif bar % 2: line[-1:] = [(3.5, fifth + 12, .2), (3.75, root + 12, .2)]
        for beat, key, length in line:
            key = key + 12 if key < 31 else key
            sec = length * BEAT + .05
            t, env = clock(sec), shape(sec, .004, .5, length * BEAT * .6, .03)
            growl = saw(hz(key), sec, (-7, 6), 0)
            bright = 260 + 1500 * np.exp(-t / .07)
            # a filter that closes: three fixed ones, crossed over
            low, mid = cut(growl, "low", 320, 2), cut(growl, "low", 1100, 2)
            mixed = low + (mid - low) * np.clip((bright - 260) / 1100, 0, 1)
            put(bass, np.tanh(1.7 * (mixed * .55 + np.sin(2 * np.pi * hz(key) * t) * .85)) * env, beat + at, .5)
    return cut(drums, "low", 9500, 1) * .82 + pump(cut(bass, "high", 32), .62) * .78


def rush(score):
    chords, lead, tick, air = (np.zeros((PERIOD, 2)) for _ in range(4))
    for bar in range(BARS):
        at, (root, fifth, chord) = bar * 4, score_roots[bar]
        half = 16 <= bar < 20
        # wide chords: long under the tune, stabbed in the last part
        hits = [(0, 1.4), (1.5, .4), (2.5, .4), (3, .8)] if bar >= 24 else [(0, 3.9)] if half else [(0, .7), (1.5, .4), (2.5, 1.3)]
        for beat, length in hits:
            sec = length * BEAT + .12
            for n in chord:
                for side in (-1, 1):
                    put(chords, cut(saw(hz(n + 12), sec, (-13 * side, 4 * side, 17 * side)), "low", 3400 if bar >= 24 else 2300) * shape(sec, .008, 1.1, length * BEAT * .7, .08), at + beat, .17, side * .8)
        # a coin counter on the sixteenths, up and down the chord
        for i in range(16):
            n = [chord[0], chord[1], chord[2], chord[0] + 12, chord[2], chord[1]][i % 6] + 24
            put(tick, coin(n), at + i / 4, .10 if i % 4 else .15, .55 * np.sin(i * .9 + bar))
        if bar % 8 == 0: put(air, crash(), at, .4)
        if bar % 8 == 6:
            t = clock(8 * BEAT)
            noise = rng.standard_normal((len(t), 2)); k = (t / t[-1])[:, None]
            put(air, (cut(noise, "bandpass", [500, 2200]) * (1 - k) + cut(noise, "high", 3500) * k) * k ** 2.2, at, .34)
    # the tune, an octave of brass-like saws, with an echo
    for n in score.notes:
        if n.channel != 4: continue
        sec, key = n.length * BEAT + .14, n.key if n.key < 80 else n.key - 12
        t = clock(sec); vib = 1
        voice = cut(saw(hz(key), sec, (-9, 0, 8)), "low", 4200) + .55 * cut(saw(hz(key - 12), sec, (-6, 6)), "low", 1800) + .22 * np.sign(np.sin(2 * np.pi * hz(key + 12) * t))
        voice = np.tanh(1.1 * voice) * shape(sec, .009, .7, n.length * BEAT * .8, .09)
        put(lead, voice, n.beat, .42)
        for k, (late, side) in enumerate([(.75, -.7), (1.5, .7), (2.25, -.5)]): put(lead, cut(voice, "bandpass", [500, 3000]), n.beat + late, .15 / (k + 1), side)
    return pump(chords, .66) * .85 + pump(cut(lead, "high", 180), .25) * .72 + tick * .55 + cut(air, "low", 9000, 1) * .4


# ------------------------------------------------------------------ the band, by FluidSynth

def midi(notes, ppq, bars, repeats, band):
    events = [(0, b"\xff\x51\x03" + round(60_000_000 / BPM).to_bytes(3, "big"))]
    for ch, (program, volume, pan) in band.items():
        events += [(0, bytes([0xc0 | ch, program])), (0, bytes([0xb0 | ch, 7, volume])), (0, bytes([0xb0 | ch, 10, pan]))]
    for repeat in range(repeats):
        for n in notes:
            start = round((n.beat + repeat * bars * 4) * ppq)
            events += [(start, bytes([0x90 | n.channel, n.key, n.velocity])), (start + round(n.length * ppq), bytes([0x80 | n.channel, n.key, 0]))]
    events.sort(key=lambda e: (e[0], 0 if e[1][0] & 0xf0 == 0x80 else 1))
    body, last = bytearray(), 0
    for tick, message in events:
        body += variable(max(0, tick - last)) + message
        last = max(tick, last)
    body += variable(max(0, bars * 4 * repeats * ppq - last)) + b"\xff\x2f\0"
    return b"MThd" + struct.pack(">IHHH", 6, 0, 1, ppq) + b"MTrk" + struct.pack(">I", len(body)) + body


def play(args, name, notes, ppq, bars, repeats, band):
    (OUT / f"{name}.mid").write_bytes(midi(notes, ppq, bars, 1, band))
    feed, wav = WORK / f"{name}.mid", WORK / f"{name}.wav"
    feed.write_bytes(midi(notes, ppq, bars, repeats, band))
    subprocess.run([args.fluidsynth, "-ni", "-F", wav, "-r", str(RATE), "-o", "synth.chorus.active=0", "-o", "synth.reverb.level=0.2",
                    "-o", "synth.reverb.room-size=0.5", args.soundfont, feed], check=True, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    return sf.read(wav, dtype="float64", always_2d=True)[0]


def shelf(args, score):
    # marimba, electric piano, a soft finger bass, glockenspiel and the whistle: the other games' band, no drums
    notes = [n for n in score.notes if n.channel in (0, 1, 2, 3, 4)]
    x = play(args, "shelf", notes, score.ppq, BARS, 3, {0: (12, 104, 44), 1: (4, 88, 84), 2: (33, 74, 64), 3: (9, 66, 78), 4: (78, 84, 58)})
    take = x[PERIOD:2 * PERIOD].copy()
    n = round(.025 * RATE)
    ease = np.linspace(0, 1, n)[:, None]
    take[:n] = x[2 * PERIOD:2 * PERIOD + n] * (1 - ease) + take[:n] * ease
    return take


def finish(args):
    score = read_score(ROOT / "audio/music/peak-summit.mid")
    notes = [n for n in score.notes if n.channel != 9]
    tail = max(n.beat + n.length for n in notes)
    x = play(args, "finish", notes, score.ppq, 2, 1, {0: (12, 104, 44), 1: (4, 88, 84), 2: (33, 90, 64), 3: (9, 88, 78), 4: (61, 104, 58)})
    x = np.concatenate([x, np.zeros((RATE * 3, 2))])[:round((tail * BEAT + 1.6) * RATE)]
    x /= np.max(np.abs(x))
    for beat in range(int(tail)): put(x, kick(), beat, .5); put(x, clap(), beat + .5, .16)
    put(x, crash(), 0, .22); put(x, crash(), int(tail), .3)
    x[-RATE // 2:] *= np.linspace(1, 0, RATE // 2)[:, None]
    return x * .8 / np.max(np.abs(x))


def save(name, x, rate="112k"):
    sf.write(WORK / f"{name}-master.wav", x, RATE, subtype="PCM_24")
    subprocess.run(["ffmpeg", "-v", "error", "-y", "-i", WORK / f"{name}-master.wav", "-c:a", "libmp3lame", "-b:a", rate, "-write_xing", "1",
                    "-metadata", "artist=Peak Mnot", "-metadata", f"title=Pocket Altitude: Vendor Lock-in ({name})", OUT / f"{name}.mp3"], check=True)


def level(x): return np.sqrt(np.mean(x * x))


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--fluidsynth", default=ROOT / ".mnot-qa/music/tools/fluidsynth/fluidsynth-v2.6.1-win10-x64-cpp11/bin/fluidsynth.exe")
    parser.add_argument("--soundfont", default=ROOT / ".mnot-qa/music/tools/GeneralUser-GS.sf2")
    args = parser.parse_args()
    OUT.mkdir(exist_ok=True); WORK.mkdir(parents=True, exist_ok=True)
    climb = read_score(ROOT / "audio/music/peak-climb.mid")
    score_roots = roots(climb)
    stems = {"shelf": shelf(args, climb), "drive": drive(climb), "rush": rush(climb)}
    # how loud each is next to the others, then all of them together so the whole mix keeps some room
    for name, rms in [("shelf", .085), ("drive", .15), ("rush", .088)]: stems[name] *= rms / level(stems[name])
    whole = sum(stems.values())
    room = .86 / np.max(np.abs(whole))
    for name, x in stems.items(): save(name, np.roll(x * room, round(LEAD * RATE), axis=0))
    sf.write(WORK / "mix.wav", whole * room, RATE)
    sf.write(WORK / "mix1.wav", (stems["shelf"] + stems["drive"]) * room, RATE)
    save("finish", finish(args))
    print({name: round(float(level(x * room)), 3) for name, x in {**stems, "whole": whole}.items()}, "peak factor", round(float(room), 2))

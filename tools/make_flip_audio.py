"""Render Table Flip's Pocket Altitude arrangement and tabletop foley."""
import argparse
from pathlib import Path
import struct
import subprocess

import numpy as np
import soundfile as sf

from make_downhill_music import Note, read_score, variable
from make_downhill_sounds import RATE, add, clatter, hit, noise, time, tone

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / "audio/flip"
WORK = ROOT / ".mnot-qa/flip-audio"
BPM = 128


def foley():
    # Two gloves, a springy release, and the legs hitting just after the slab.
    grip = hit(.25, 310, "wood")
    add(grip, hit(.18, 385, "wood"), .047, .78)
    t = time(.36)
    flip = noise(.36, 180, 2300)*np.sin(np.pi*t/.36)**3*.32
    flip += tone(.36, 145, 490, .106) + hit(.36, 210, "wood")*.65
    thud = hit(.55, 119, "wood") + tone(.55, 112, 43, .106)
    add(thud, noise(.24, 55, 740)*np.exp(-time(.24)/.04), .012, .4)
    add(thud, hit(.28, 193, "wood"), .083, .6)
    add(thud, hit(.18, 244, "wood"), .156, .32)
    chain = hit(.4, 212, "wood")
    add(chain, clatter(.3, 380, "plastic", 4), .018, .52)
    perfect = noise(.55, 2300, 6200)*np.exp(-time(.55)/.083)*.13
    for i, hz in enumerate([587.33, 739.99, 880, 1174.66]):
        add(perfect, tone(.3, hz, hz, .084), .045*i, .83)
    clips = dict(grip=grip, flip=flip, thud=thud, chain=chain, perfect=perfect,
                 gold=hit(.24, 1174.66, "metal")*.42 + tone(.24, 880, 880, .055),
                 link=tone(.36, 587.33, 587.33, .09) + hit(.36, 587.33, "metal")*.32,
                 miss=tone(.26, 320, 95, .09), clutter=clatter(.44, 690, "metal", 5),
                 step=hit(.12, 229, "wood") + noise(.12, 650, 2900)*np.exp(-time(.12)/.027)*.18)
    for name, x in clips.items():
        x[-220:] *= np.linspace(1, 0, 220)
        sf.write(OUT/f"{name}.wav", x*.76/np.max(np.abs(x)), RATE)


def arrange(score, bars):
    # Keep the melody. The bass answers the offbeat keyboard and ducks out for the drum fills.
    notes = [n for n in score.notes if n.channel != 9]
    for bar in range(bars):
        start = bar*4
        bass = [n for n in score.notes if n.channel == 2 and start <= n.beat+.02 < start+4]
        if bars > 2 and bass:
            notes.append(Note(start+1.5, .21, 2, bass[0].key+12, 56))
            notes.append(Note(start+3.55, .19, 2, bass[-1].key, 51))
        for beat in range(4):
            at = start+beat
            notes.append(Note(at, .1, 9, 36 if beat%2 == 0 else 38, 72 if beat%2 == 0 else 59))
            notes.append(Note(at+.55, .07, 9, 46 if beat == 3 else 42, 37))
            if beat == 2:
                notes.append(Note(at+.53, .1, 9, 36, 52))
        if bar%8 == 7:
            for i, drum in enumerate([50, 47, 45]):
                notes.append(Note(start+3.25+i*.25, .1, 9, drum, 53+i*6))
        if bar%8 == 0:
            notes.append(Note(start, .24, 9, 49, 42))
    return notes


def midi(notes, ppq, bars, repeats):
    tempo = round(60_000_000/BPM)
    events = [(0, b"\xff\x51\x03"+tempo.to_bytes(3, "big"))]
    # Marimba, electric piano, finger bass, bells and brass.
    for ch, program, volume, pan in [(0,12,94,46), (1,4,82,84), (2,33,96,64),
                                     (3,9,55,75), (4,61,65,57), (9,0,66,64)]:
        events.extend([(0, bytes([0xc0|ch, program])), (0, bytes([0xb0|ch, 7, volume])),
                       (0, bytes([0xb0|ch, 10, pan]))])
    for repeat in range(repeats):
        for n in notes:
            start = round((n.beat+repeat*bars*4)*ppq)
            events.append((start, bytes([0x90|n.channel, n.key, n.velocity])))
            events.append((start+round(n.length*ppq), bytes([0x80|n.channel, n.key, 0])))
    body, last = bytearray(), 0
    for tick, msg in sorted(events):
        body += variable(tick-last)+msg
        last = tick
    body += variable(max(0, bars*4*repeats*ppq-last))+b"\xff\x2f\0"
    return b"MThd"+struct.pack(">IHHH", 6, 0, 1, ppq)+b"MTrk"+struct.pack(">I", len(body))+body


def render(synth, font, name, source, bars):
    score = read_score(ROOT/f"audio/music/peak-{source}.mid")
    notes = arrange(score, bars)
    loop = name == "terrace"
    (OUT/f"{name}.mid").write_bytes(midi(notes, score.ppq, bars, 1))
    feed, wav = WORK/f"{name}.mid", WORK/f"{name}.wav"
    feed.write_bytes(midi(notes, score.ppq, bars, 3 if loop else 1))
    subprocess.run([synth, "-ni", "-F", wav, "-r", "44100", "-o", "synth.chorus.active=0",
                    "-o", "synth.reverb.level=0.14", font, feed], check=True)
    x, rate = sf.read(wav, dtype="float32")
    if loop:
        period = round(bars*4*60/BPM*rate)
        start = period-round(.04*rate)
        take = x[start:start+period].copy()
        n = round(.025*rate)
        take[:n] += (x[start+period:start+period+n]-take[:n])*np.linspace(1, 0, n)[:, None]
    else:
        take = x[:round((max(n.beat+n.length for n in notes)*60/BPM+1)*rate)]
        take[-rate//4:] *= np.linspace(1, 0, rate//4)[:, None]
    take *= min(.78/np.max(np.abs(take)), .105/np.sqrt(np.mean(take**2)))
    master = WORK/f"{name}-master.wav"
    sf.write(master, take, rate, subtype="PCM_24")
    subprocess.run(["ffmpeg", "-v", "error", "-y", "-i", master, "-b:a", "128k", OUT/f"{name}.mp3"], check=True)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("fluidsynth")
    parser.add_argument("soundfont")
    args = parser.parse_args()
    OUT.mkdir(exist_ok=True)
    WORK.mkdir(parents=True, exist_ok=True)
    foley()
    render(args.fluidsynth, args.soundfont, "terrace", "climb", 32)
    render(args.fluidsynth, args.soundfont, "finish", "summit", 2)

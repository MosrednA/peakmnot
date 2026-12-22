// The tune: Pocket Altitude, the song of all the games, at 132 a minute for a machine that has had too much coffee.
// Three recordings of the same 32 bars (audio/change/, made by tools/make_change_audio.py) that run side by side, and
// `level` says how many you hear: 0 the band on the shelf, 1 and 2 the drums and the bass with it, 3 the synths on top.
// muffle() puts it behind glass for a moment (a fall, a tilt); finish() plays the answer for the party.
import { sounds } from './sound.js';

export const BPM = 132;
const BEAT = 60 / BPM, LEAD = 0.04, LONG = 32 * 4 * BEAT, OPEN = 19000;      // the first downbeat is 40 ms into each file
const FILES = { shelf: new URL('../../audio/change/shelf.mp3', import.meta.url), drive: new URL('../../audio/change/drive.mp3', import.meta.url),
  rush: new URL('../../audio/change/rush.mp3', import.meta.url), finish: new URL('../../audio/change/finish.mp3', import.meta.url) };
// how loud each of them is at every level
const MIX = [{ shelf: 1.35, drive: 0, rush: 0 }, { shelf: 1, drive: 0.72, rush: 0 }, { shelf: 1, drive: 1, rush: 0.4 }, { shelf: 0.8, drive: 1.08, rush: 1 }];
export const LOUD = 0.44;

export class Music {
  constructor() { Object.assign(this, { level: 0, bus: null, stems: null, start: 0, own: 0, beat: 0, heard: -1, answer: null }); }

  // The clock in beats: the music's while it plays, else its own
  update(dt) {
    const c = sounds.context;
    if (c?.state === 'running' && sounds.master && !this.bus) this.begin(c);
    this.own += dt / BEAT;
    if (this.stems && this.c.state === 'running') this.own = (this.c.currentTime - this.start - LEAD) / BEAT;
    if (this.stems && this.heard !== this.level) {
      this.heard = this.level;
      for (const [name, gain] of Object.entries(this.stems)) gain.gain.setTargetAtTime(MIX[this.level][name], this.c.currentTime, 0.09);
    }
    return (this.beat = this.own);
  }

  begin(c, out = sounds.master) {
    this.c = c;
    const squash = c.createDynamicsCompressor();
    squash.threshold.value = -14; squash.ratio.value = 3; squash.release.value = 0.14;
    this.bus = c.createGain();
    this.bus.gain.value = LOUD;
    this.glass = c.createBiquadFilter();
    this.glass.frequency.value = OPEN;
    this.band = c.createGain();                    // the three of them: they make way for the finish
    this.band.connect(this.glass).connect(this.bus);
    this.bus.connect(squash).connect(out);
    this.ready = this.load().catch(error => console.warn('Cannot load the music', error));
  }

  async load() {
    const { c } = this, load = async url => { const r = await fetch(url); if (!r.ok) throw new Error(`HTTP ${r.status}`); return c.decodeAudioData(await r.arrayBuffer()); };
    const names = Object.keys(FILES), all = Object.fromEntries(await Promise.all(names.map(async name => [name, await load(FILES[name])])));
    this.answer = all.finish;
    this.stems = {};
    // in on a beat of the clock that ran until now, so nothing on the table skips
    this.start = c.currentTime + (Math.ceil(this.own) - this.own) * BEAT - LEAD;
    if (this.start < c.currentTime + 0.01) this.start += BEAT;
    for (const name of names) {
      if (name === 'finish') continue;
      const source = c.createBufferSource(), gain = c.createGain();
      source.buffer = all[name];
      source.loop = true;
      source.loopEnd = Math.min(LONG, all[name].duration);
      gain.gain.value = MIX[this.level][name];
      source.connect(gain).connect(this.band);
      source.start(this.start);
      this.stems[name] = gain;
    }
  }

  // behind glass, and slowly back
  muffle(seconds = 1) {
    if (!this.stems) return;
    const { frequency } = this.glass, t = this.c.currentTime;
    frequency.cancelScheduledValues(t);
    frequency.setTargetAtTime(420, t, 0.05);
    frequency.setTargetAtTime(OPEN, t + seconds, 0.45);
  }

  // the answer, on the next beat; the band is back two bars later
  finish() {
    if (!this.answer) return;
    const { c } = this, at = c.currentTime + (Math.ceil(this.beat) - this.beat) * BEAT, source = c.createBufferSource();
    source.buffer = this.answer;
    source.connect(this.bus);
    source.start(at);
    this.band.gain.cancelScheduledValues(at);
    this.band.gain.setTargetAtTime(0, at, 0.02);
    this.band.gain.setTargetAtTime(1, at + 8 * BEAT - 0.02, 0.05);
  }
}

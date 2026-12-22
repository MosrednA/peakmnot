// The machine's sounds, made on the spot with Web Audio: placeholders to feel the hits by, until Codex makes the real
// ones. They play through the shared sound switch (sounds.js), which also has Mnot's wave and hard landing.
import { MnotSounds } from '../../sounds.js';

export const sounds = new MnotSounds({ effects: ['wave', 'land-hard'] });
let noise = null, lastWall = 0;

function out() {
  const { context, master, enabled, paused } = sounds;
  return enabled && !paused && master && context?.state === 'running' ? { context, master } : null;
}
function envelope({ context, master }, at, length, level) {
  const gain = context.createGain();
  gain.gain.setValueAtTime(0.0001, at);
  gain.gain.exponentialRampToValueAtTime(level, at + 0.004);
  gain.gain.exponentialRampToValueAtTime(0.0001, at + length);
  gain.connect(master);
  return gain;
}
function tone(from, { to = from, length = 0.12, level = 0.2, type = 'triangle', delay = 0 } = {}) {
  const o = out();
  if (!o) return;
  const at = o.context.currentTime + delay, osc = o.context.createOscillator();
  osc.type = type;
  osc.frequency.setValueAtTime(from, at);
  osc.frequency.exponentialRampToValueAtTime(to, at + length);
  osc.connect(envelope(o, at, length, level));
  osc.start(at);
  osc.stop(at + length + 0.02);
}
function hiss(pitch, { length = 0.05, level = 0.3 } = {}) {
  const o = out();
  if (!o) return;
  const { context } = o;
  if (!noise) {
    noise = context.createBuffer(1, context.sampleRate, context.sampleRate);
    const data = noise.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
  }
  const source = context.createBufferSource(), band = context.createBiquadFilter();
  source.buffer = noise;
  Object.assign(band, { type: 'bandpass' });
  band.frequency.value = pitch;
  source.connect(band).connect(envelope(o, context.currentTime, length, level));
  source.start(0, Math.random() * 0.5);
  source.stop(context.currentTime + length + 0.02);
}
const tune = (notes, step, more) => notes.forEach((f, i) => tone(f, { delay: i * step, ...more }));

const metal = (f, level = 0.2) => { tone(f, { to: f * 0.8, length: 0.14, level, type: 'square' }); tone(f * 2.76, { length: 0.26, level: level * 0.5 }); tone(f * 5.4, { length: 0.12, level: level * 0.2 }); };
const scale = [523, 587, 740, 880, 988, 1175, 1480, 1760];
const boom = (level = 0.8) => { hiss(110, { length: 0.6, level }); tone(120, { to: 34, length: 0.7, level: 0.6, type: 'sine' }); };
const sweep = (from, to, length, level = 0.2) => { tone(from, { to, length, level, type: 'sawtooth' }); tone(from * 1.01, { to: to * 1.5, length, level: level * 0.6, type: 'square' }); };

const CUES = {
  flipper: () => { hiss(1900, { length: 0.035, level: 0.35 }); tone(190, { to: 90, length: 0.05, level: 0.25 }); },
  flip: ({ strength }) => tone(300, { to: 700, length: 0.07, level: 0.12 + 0.12 * strength }),
  wall: ({ strength }) => {
    const now = performance.now();
    if (now - lastWall < 50) return;
    lastWall = now;
    hiss(900 + 900 * strength, { length: 0.05, level: 0.08 + 0.3 * strength });
    tone(520, { to: 410, length: 0.06, level: 0.12 * strength });      // it is a can, after all
  },
  land: ({ strength }) => { hiss(300, { length: 0.1, level: 0.3 + 0.4 * strength }); tone(150, { to: 70, length: 0.12, level: 0.3 }); },
  clink: ({ strength }) => metal(1400, 0.05 + 0.12 * strength),
  bumper: ({ thing }) => metal(420 + 34 * thing.y % 500, 0.2),
  sling: () => sweep(240, 760, 0.09, 0.2),
  target: ({ thing }) => { if (thing.group === 'pin') { tone(1568, { length: 0.1, level: 0.2, type: 'square' }); return; } metal(880, 0.16); hiss(2600, { length: 0.05, level: 0.3 }); },
  belt: () => sweep(150, 520, 0.14, 0.15),
  coin: c => { const f = 880 + 3 * c.cents; tone(f, { length: 0.07, level: 0.2, type: 'square' });
    tone(f * 1.335, { length: 0.3, level: 0.18, type: 'square', delay: 0.07 }); },
  tip: c => CUES.coin(c),
  tubeCoin: ({ row }) => { const f = scale[row % 8] * (row > 24 ? 2 : 1); tone(f, { length: 0.12, level: 0.17, type: 'square' }); },
  through: () => sweep(500, 1400, 0.16, 0.08),
  bar: () => { boom(0.7); tune([220, 165], 0.09, { length: 0.14, level: 0.2, type: 'sawtooth' }); },
  refused: () => tune([150, 120], 0.09, { length: 0.09, level: 0.12, type: 'sawtooth' }),
  launch: ({ charge }) => { sweep(120, 700 + 600 * charge, 0.45, 0.2); hiss(700, { length: 0.3 }); },
  extra: () => CUES.launch({ charge: 0.6 }),
  sweet: () => tune([1175, 1480, 1760], 0.06, { length: 0.2, level: 0.18, type: 'square' }),
  ride: () => { sweep(260, 1300, 0.5, 0.13); hiss(1800, { length: 0.5, level: 0.2 }); },
  rail: ({ combo }) => tune(scale.slice(0, Math.min(8, 2 + combo)), 0.055, { length: 0.16, level: 0.18, type: 'square' }),
  slot: () => tune([988, 740, 988, 1175, 1480], 0.11, { length: 0.14, level: 0.18, type: 'square' }),
  lift: () => sweep(200, 1600, 0.5, 0.14),
  jackpot: () => { boom(); tune([740, 880, 1175, 1480, 1175, 1480, 1760, 2349], 0.07, { length: 0.24, level: 0.2, type: 'square' }); },
  multiball: () => { boom(); tune([294, 440, 587, 880, 1175, 1760], 0.09, { length: 0.3, level: 0.2, type: 'sawtooth' }); },
  rush: () => { sweep(90, 1800, 0.9, 0.2); boom(0.5); },
  rushOver: () => sweep(900, 110, 0.6, 0.12),
  warranty: () => tune([587, 880, 1175], 0.08, { length: 0.2, level: 0.18 }),
  lost: () => tune([392, 294], 0.1, { length: 0.16, level: 0.15 }),
  paid: () => tune([587, 740, 880, 1175, 1480], 0.08, { length: 0.26, level: 0.22, type: 'square' }),
  sold: () => { boom(0.6); tune([784, 988, 1175, 1568, 1976, 2349], 0.08, { length: 0.34, level: 0.2 }); sounds.play('wave'); },
  unpaid: () => tune([392, 330, 262, 196], 0.12, { length: 0.2, level: 0.22 }),
  cancelled: () => tune([440, 330], 0.14, { length: 0.2, level: 0.2, type: 'square' }),
  bonus: ({ kind }) => { if (kind === 'tunnel') { sweep(220, 70, 0.7, 0.14); hiss(500, { length: 0.9, level: 0.3 }); } else CUES.pop(); },
  pop: () => { tone(240, { to: 900, length: 0.13, level: 0.3, type: 'sine' }); hiss(1200, { length: 0.12, level: 0.35 }); },
  next: () => CUES.pop(),
  // six locks, a note higher every time; the last one opens the lot
  unlock: ({ lock }) => { const f = scale['LOCKIN'.indexOf(lock.letter)]; hiss(3400, { length: 0.03, level: 0.4 }); tone(f, { length: 0.09, level: 0.2, type: 'square' }); tone(f * 1.5, { length: 0.22, level: 0.16, delay: 0.06 }); },
  freed: () => { boom(0.7); tune([587, 740, 880, 1175, 880, 1175, 1480, 2349], 0.065, { length: 0.26, level: 0.2, type: 'square' }); },
  disc: () => { tone(330, { to: 262, length: 0.22, level: 0.1, type: 'sine' }); hiss(380, { length: 0.2, level: 0.14 }); },
  extended: () => CUES.paid(),
  spin: () => tone(1250, { to: 980, length: 0.035, level: 0.13, type: 'square' }),
  aside: () => { sweep(620, 240, 0.12, 0.16); hiss(900, { length: 0.08, level: 0.35 }); },
  kicker: () => { sweep(140, 980, 0.2, 0.24); hiss(400, { length: 0.14, level: 0.6 }); },
  // the floor goes, a moment of nothing, and then the long way down
  trap: () => { hiss(260, { length: 0.16, level: 0.8 }); tone(110, { to: 60, length: 0.14, level: 0.4, type: 'square' }); setTimeout(() => tone(1100, { to: 170, length: 0.75, level: 0.2, type: 'triangle' }), 600); },
  suck: () => { sweep(160, 900, 1, 0.13); hiss(700, { length: 1, level: 0.35 }); },
  levelOver: () => {},
  bonusOver: () => { CUES.pop(); tune([587, 880, 1175, 1760], 0.1, { length: 0.3, level: 0.18, type: 'square' }); },
  smash: ({ points }) => { metal(600 + Math.min(900, points * 0.4), 0.22); hiss(3200, { length: 0.12, level: 0.35 }); },
  bossHit: () => { boom(0.7); metal(190, 0.3); },
  bossDown: () => { for (let i = 0; i < 5; i++) setTimeout(() => boom(0.8), i * 160); tune([294, 370, 440, 587, 740, 880, 1175, 1760], 0.12, { length: 0.4, level: 0.2, type: 'square' }); },
  cleared: () => tune(scale, 0.07, { length: 0.3, level: 0.18, type: 'square' }),
  perfect: () => CUES.jackpot(),
  timeUp: () => tone(700, { to: 180, length: 0.7, level: 0.2, type: 'square' }),
  shake: () => { hiss(140, { length: 0.25, level: 0.9 }); tone(80, { to: 50, length: 0.2, level: 0.35 }); },
  // a cassette deck: the button's clunk and the motor
  pause: () => { hiss(1500, { length: 0.05, level: 0.6 }); tone(150, { to: 62, length: 0.09, level: 0.5, type: 'square' }); tone(230, { to: 34, length: 0.85, level: 0.1, type: 'sawtooth' }); },
  play: () => { hiss(2100, { length: 0.04, level: 0.6 }); tone(190, { to: 90, length: 0.07, level: 0.45, type: 'square' }); tone(40, { to: 210, length: 0.4, level: 0.08, type: 'sawtooth' }); },
  tilt: () => tone(400, { to: 60, length: 0.8, level: 0.3, type: 'sawtooth' }),
  tray: outcome => { if (outcome === 'sold') hiss(500, { length: 0.12, level: 0.5 }); else sounds.play('land-hard'); },
};
export const cue = (name, data) => CUES[name]?.(data);

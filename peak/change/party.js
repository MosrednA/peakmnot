// The finish party: out of tries, so the machine is sold out and closes for the day. Mnot comes back up through the
// post one last time and dances on the giant euro with the other two of its multipack, and the whole machine joins in:
// flippers, bumpers, slingshots and letters, all on the music's beat (the kit's Beat). Four bars, round and round:
// hops, a lap on the turning coin, Mnot's big somersault, and a wave that ends in a jump and confetti.
// No three.js in here: perform() plays the machine, dancer(i) says where a can is and what it does.
import { Beat } from '../kit/party.js';
import { MAIN } from './table.js';

const LOOP = 16, ENTER = 1.3;                      // beats; seconds for the way in
const SPOTS = [[0, -1.1], [-1.9, 0.6], [1.9, 0.6]];
const TAU = Math.PI * 2;
const clamp = x => Math.max(0, Math.min(1, x)), ease = x => { const k = clamp(x); return k * k * (3 - 2 * k); };
const arc = (x, high) => x > 0 && x < 1 ? 4 * high * x * (1 - x) : 0;
const press = (x, much) => x > 0 && x < 0.25 ? much * (1 - x / 0.25) : 0;       // squashed just after a landing

export class Party {
  constructor(seconds) {                           // a beat
    this.clock = new Beat(seconds);
    this.seconds = seconds;
    this.on = false;
  }
  start(clock) { this.on = true; this.beat = -1; this.clock.start(clock, ENTER); }
  stop() { this.on = false; }
  get b() { return this.clock.b; }

  // Moves on, and returns what happened: 'beat', 'stomp' (the somersault lands), 'finale' (the jump at the end)
  update(dt, clock) {
    const b = this.clock.update(dt, clock), beat = Math.floor(b);
    if (b < 0 || beat <= this.beat) return [];
    this.beat = beat;
    const at = beat % LOOP;
    return ['beat', ...(at === 11 ? ['stomp'] : []), ...(at === 15 ? ['finale'] : [])];
  }

  // How far round the coin is: a whole turn in the second bar, there and still the rest of the time
  get lap() { return this.b < 0 ? 0 : ease((this.b % LOOP - 4) / 4) * TAU; }

  // The machine dances too: the field's own parts, which the meshes follow
  perform(field) {
    if (this.b < 0) return;
    const { beat } = this, u = this.b - beat, fade = Math.exp(-5 * u);
    field.flippers.forEach((f, i) => { const p = beat % 2 === (f.side > 0 ? 1 : 0) || i > 3 ? Math.sin(Math.PI * clamp(u * 1.6)) : 0; f.angle = f.rest + (f.up - f.rest) * p; });
    field.bumpers.forEach((o, i) => { o.glow = i === 4 || beat % 4 === i ? fade : 0; });
    field.slings[beat % 2] = fade;
    field.slings[1 - beat % 2] = 0;
    field.targets.filter(t => t.group === 'mnot').forEach((t, i) => { t.down = Math.floor(this.b * 2) % 4 === i; });
    field.discs[0].angle = this.lap;
  }

  // Can i (0 is Mnot itself): its place, height, turns, clip, pose, squash and size
  dancer(i) {
    const { b } = this, [disc] = MAIN.discs, [ox, oy] = SPOTS[i], side = i === 1 ? -1 : i === 2 ? 1 : 0;
    const out = { x: disc.x + ox, y: disc.y + oy, h: 0, yaw: 0, roll: 0, clip: 'Idle', pose: null, squash: 0, size: 1 };
    if (b < 0) {                                   // out of the post in the middle, each to its own spot
      const way = clamp((1 + b / this.clock.lead) * 1.35 - 0.17 * i);
      return Object.assign(out, { x: disc.x + ox * way, y: disc.y + oy * way, h: arc(way, 2.6), yaw: TAU * ease(way), pose: 'hero', clip: 'Fall', size: ease(way * 5) });
    }
    const at = b % LOOP, k = Math.floor(at), u = at - k;
    if (at < 4) {
      const swing = (k % 2 ? 1 : -1) * Math.sin(Math.PI * u);
      return Object.assign(out, { h: arc((u - 0.15) / 0.75, k === 3 ? 1 : 0.55), yaw: 0.45 * swing, pose: 'cheer', squash: press(u, 0.7) });
    }
    if (at < 8) {                                  // standing on the coin, taken round with it
      const a = this.lap, c = Math.cos(a), s = Math.sin(a);
      return Object.assign(out, { x: disc.x + ox * c - oy * s, y: disc.y + ox * s + oy * c, yaw: a, clip: 'Dance' });
    }
    if (at < 12) {
      const jump = (at - 9) / 2;
      if (i === 0) return Object.assign(out, at < 9 ? { pose: 'brace', squash: 0.8 * ease(at - 8) }
        : { h: arc(jump, 3.2), roll: -2 * TAU * ease((jump - 0.12) / 0.76), clip: jump < 1 ? 'Fall' : 'Idle', pose: jump < 1 ? 'tuck' : 'cheer', squash: press(at - 11, 1) });
      // the others watch it go up, and bounce when it lands
      return Object.assign(out, { yaw: -0.8 * side, clip: at < 11 ? 'LookUp' : 'Idle', pose: at < 11 ? null : 'flail', h: arc((at - 11.05) / 0.8, 0.9) });
    }
    if (at < 15) {                                 // the wave goes along the row, and back
      const turn = (at - 12) / 1.5, order = (turn < 1 ? side + 1 : 1 - side) / 3, x = (turn % 1 - order * 0.8) / 0.45;
      return Object.assign(out, { h: arc(x, 1.1), pose: x > -0.1 && x < 1.1 ? 'cheer' : null, squash: press(x - 1, 0.6) });
    }
    return Object.assign(out, { h: arc((u - 0.05) / 0.95, 1.9), yaw: TAU * ease(u), pose: 'hero' });
  }
}

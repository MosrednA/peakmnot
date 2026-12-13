// Records a round of Table Flip for the score server (server/flip.py checks it), on the round's own ticks (120 a
// second, round.js): where Mnot is and how fast it goes every 0.1 s of the clock, and on every tick something
// happened, with what happened, and every table set flying, how and when.
//
//   { v: 1, route: fingerprint, phase: 0,
//     samples: [[t ms, x, y, z mm, vx, vy, vz mm/s, mode, flags, yaw mrad], ...],
//     inputs: [], events: [[t ms, name, table], ...],
//     launches: [[t ms, table, source, speed mm/s, yaw mrad], ...] }
//
// t is the round's clock (game.time). mode: 0 walking or standing, 1 holding a table's edge. yaw: the way Mnot faces
// (and, holding a table, aims). The velocity is the tick's own: how far Mnot went in it. flags: what happened since
// the sample before (FLAG). Events: grab, throw and letgo (Esc, or knocked out of Mnot's hands) name the table held;
// chain the table a flying one hit; tip a table that went over (a table counts once); unlock (1) the gate opening,
// the run's one checkpoint. A table is its index in game.tables: the terrace's first, then the rooftop's. A launch's
// source is -1 for a flip, -2 for a perfect one, else the flying table that knocked it on. A grab, throw or letgo
// happens between ticks, so it goes with the next tick's sample; a flip's launch too, as the tick it flies from.
export const FLAG = { start: 1, grab: 2, throw: 4, letgo: 8, chain: 16, tip: 32, unlock: 64, roof: 128, finish: 256 };
export const MODE = { free: 0, hold: 1 };
const EVERY = 0.1;                    // seconds of the round's clock between samples
const MAX_SAMPLES = 30000;            // about 50 minutes: past that the run is too long for the board (server too)
const ms = s => Math.round(s * 1000);
const mm = v => Math.round(v * 1000);
export const yawOf = dir => Math.round(1000 * Math.atan2(dir.x, dir.z));

export class Recorder {
  constructor(game) {
    this.game = game;
    this.prev = game.pos.clone();
    this.reset();
  }

  // A new round: nothing recorded until the clock starts.
  reset() {
    this.state = 'idle';              // 'idle' → 'recording' → 'done' (or 'full')
    this.samples = [];
    this.events = [];
    this.launches = [];
    this.flags = 0;
    this.later = [];                  // events and launches for the next sample
    this.last = -Infinity;
    this.prev.copy(this.game.pos);
  }

  get recording() { return this.state === 'recording'; }

  // What the round says happened (round.js, log): name, its table, and a launch's source, speed and way.
  log(name, table, source, speed, dir) {
    if (this.state !== 'idle' && this.state !== 'recording') return;
    this.flags |= FLAG[name];
    if (table !== undefined) this.later.push(['event', name, table]);
    if (speed !== undefined) this.later.push(['launch', table, source, mm(speed), yawOf(dir)]);
  }

  // At the end of each of the round's ticks.
  tick() {
    const g = this.game;
    if (this.state === 'idle' && g.time > 0) {
      this.state = 'recording';
      this.flags |= FLAG.start;
    }
    if (this.recording && (this.flags || g.time - this.last >= EVERY - 1e-9)) this.sample();
    this.prev.copy(g.pos);
  }

  sample() {
    const g = this.game, t = ms(g.time), k = 1 / (g.tick || 1 / 120);
    const v = g.pos.clone().sub(this.prev).multiplyScalar(k);
    this.samples.push([t, mm(g.pos.x), mm(g.pos.y), mm(g.pos.z), mm(v.x), mm(v.y), mm(v.z),
      g.held ? MODE.hold : MODE.free, this.flags, yawOf(g.dir)]);
    for (const [kind, ...row] of this.later) (kind === 'event' ? this.events : this.launches).push([t, ...row]);
    const finished = this.flags & FLAG.finish;
    this.flags = 0;
    this.later.length = 0;
    this.last = g.time;
    if (finished) this.state = 'done';
    else if (this.samples.length >= MAX_SAMPLES) this.state = 'full';
  }

  data(route) {
    return { v: 1, route, phase: 0, samples: this.samples, inputs: [], events: this.events, launches: this.launches };
  }
}

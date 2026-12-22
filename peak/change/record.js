// Records a round of Exact Change: nothing but the buttons, each with the tick it was pressed or let go on (round.js,
// 600 a second). The rules never roll dice and count the same everywhere (maths.js), so the buttons are the whole
// round: the score server plays it again with the same rules (server/change_check.mjs), and so do a watched round
// and a ghost (replay.js).
//
//   { v: 1, route: fingerprint, ticks: how many the round took, inputs: [[tick, button], ...] }
//
// button: 0, 1 the left flipper let go, up; 2, 3 the right one; 4 the spiral pressed, or a shake; 5 the spiral let go.
// The round's clock starts at the first press, however long Mnot stood on the spiral before it.
import { PRESS } from './round.js';

export const TICKS = 600;                          // a second
export const LONGEST = 60 * 60 * TICKS;            // an hour, and as long on the spiral: past that it's not for the board
export const MOST = 60000;                         // buttons

// The tick of the first press, where the clock starts; Infinity before it.
export const startOf = inputs => inputs.find(([, button]) => button === PRESS)?.[0] ?? Infinity;
export const clockOf = ticks => Math.round(ticks * 1000 / TICKS);        // ms

export class Recorder {
  constructor(round) {
    this.round = round;
    round.log = button => this.log(button);
    this.reset();
  }

  reset() {
    this.state = 'idle';                           // 'idle' → 'recording' → 'done' (or 'full')
    this.inputs = [];
    this.start = Infinity;
  }

  log(button) {
    if (this.state !== 'idle' && this.state !== 'recording') return;
    const { ticks } = this.round;
    this.inputs.push([ticks, button]);
    if (this.state === 'idle' && button === PRESS) { this.state = 'recording'; this.start = ticks; }
  }

  // once a frame, after the round's step
  update() {
    if (this.state !== 'recording') return;
    const { state, ticks } = this.round;
    if (state === 'over') this.state = 'done';
    else if (this.start > LONGEST || ticks - this.start > LONGEST || this.inputs.length > MOST) this.state = 'full';
  }

  get recording() { return this.state === 'recording'; }
  get seconds() { return Math.max(0, this.round.ticks - this.start) / TICKS || 0; }

  // What the finish says: the points (the board's "time": here more is better), the clock, the sales and the jackpots
  result() {
    const { score, sold, jackpots, ticks } = this.round;
    return { time: score, clock: clockOf(ticks - this.start), falls: sold, dents: jackpots };
  }

  data(route) { return { v: 1, route, ticks: this.round.ticks, inputs: this.inputs }; }
}

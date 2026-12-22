// The bonus levels, one after each sale: the coin tunnel, the stockroom under the machine and the competition on its
// roof. The machine's pneumatic post takes Mnot there and back (a short Tunnel, see post). Each has step(dt, held),
// where held is [left, right], and says when it's done; on(event, data) reports, points adds up. No three.js here.
import { ARENA, BONUS } from './table.js';
import { Field, STEP } from './physics.js';
import { cos, sin, wrap } from './maths.js';

const TAU = Math.PI * 2;
function random(seed) { return () => (seed = (seed * 16807) % 2147483647) / 2147483647; }

// Down the machine's own coin tube: Mnot slides round the wall of it (left and right), through lines of coins and
// past the bars across it. Coins in a row count up; a bar breaks the row and the speed.
export const TUBE = { radius: 5, length: 640, start: 24, most: 46, reach: 0.36 };
export class Tunnel {
  constructor(on, round = 0, { length = TUBE.length, start = TUBE.start, post = null } = {}) {
    Object.assign(this, { kind: 'tunnel', name: 'The Coin Slot', hint: 'Left and right: round the tube. Mind the bars.', length, post,
      on, points: 0, time: 0, s: 0, angle: 0, turn: 0, speed: start, least: start, row: 0, best: 0, taken: 0, done: false, hurt: 0 });
    const rand = random(77 + round * 13);
    this.coins = [];
    this.bars = [];
    let a = 0;
    for (let s = post ? 26 : 40; s < length - 30;) {
      const bend = (rand() - 0.5) * 0.36, n = 8 + Math.floor(rand() * 7);
      for (let i = 0; i < n; i++, s += 2.6) { a += bend; this.coins.push({ s, a: wrap(a), taken: false }); }
      s += 7;
      // a bar covers most of the way round; the line goes on in its gap
      if (!post && rand() < 0.85) { a += (rand() - 0.5) * 2.2; this.bars.push({ s, gap: wrap(a), half: 0.95 - 0.08 * Math.min(4, round), passed: false }); s += 7; }
    }
  }
  step(dt, [left, right]) {
    if (this.done) return;
    this.time += dt;
    this.hurt = Math.max(0, this.hurt - dt);
    this.speed += (Math.min(TUBE.most, this.least + this.time * 1.5) - this.speed) * Math.min(1, 1.6 * dt);
    this.s += this.speed * dt;
    this.turn += ((right - left) * 3.4 - this.turn) * Math.min(1, 11 * dt);
    this.angle = wrap(this.angle + this.turn * dt);
    for (const c of this.coins) {
      if (c.taken || Math.abs(c.s - this.s) > 1 || Math.abs(wrap(c.a - this.angle)) > TUBE.reach) continue;
      c.taken = true;
      this.taken++;
      this.best = Math.max(this.best, ++this.row);
      const points = 100 * Math.min(10, 1 + Math.floor(this.row / 5));
      this.points += points;
      this.on('tubeCoin', { points, row: this.row });
    }
    for (const b of this.bars) {
      if (b.passed || b.s > this.s) continue;
      b.passed = true;
      if (Math.abs(wrap(b.gap - this.angle)) < b.half) { this.points += 250; this.on('through', b); continue; }
      this.row = 0;
      this.speed = 9;
      this.hurt = 0.8;
      this.on('bar', b);
    }
    if (this.s < this.length) return;
    this.done = true;
    if (!this.post && this.taken === this.coins.length) { this.points += 25000; this.on('perfect'); }
  }
  get left() { return Math.max(0, (this.length - this.s) / this.length); }
}
// The post: a short ride through the same tubes, with a sign that says where to
export const post = (on, sign) => new Tunnel(on, 0, { length: 125, start: 38, post: sign });

// The two on a platform share its table, flippers and clock. Mnot shoots up out of the post's mouth in the floor, and
// at the end it's sucked back in.
export const MOUTH = { x: 0, y: 8.6 };
const SUCK = 1.1;
class Platform {
  constructor(on, seconds, table = BONUS) {
    Object.assign(this, { on, seconds, points: 0, time: 0, clock: 0, done: false, over: 0, row: 0 });
    this.field = new Field(table, (kind, data) => this.touched(kind, data));
    this.field.add(MOUTH.x, MOUTH.y, { vx: 2.4, vy: 2, vh: 17 });
  }
  get left() { return Math.max(0, 1 - this.time / this.seconds); }
  score(points, data) { this.points += points; return { points, ...data }; }
  end(event) { if (!this.over) { this.over = 2.3; this.on(event); } }
  step(dt, held) {
    if (this.done) return;
    this.field.flip(0, held[0]);
    this.field.flip(1, held[1]);
    this.clock += dt;
    while (this.clock >= STEP) { this.clock -= STEP; this.field.step(STEP); }
    this.field.unstick(dt);
    this.time += dt;
    this.move(dt);
    if (this.over) this.leave(dt); else if (this.time >= this.seconds) this.end('timeUp');
  }
  leave(dt) {
    const [b] = this.field.balls, before = this.over;
    this.over -= dt;
    if (this.over > SUCK) return;
    if (before > SUCK) { this.from = [b.x, b.y, b.h]; b.hold = 99; this.on('suck', { ball: b, mouth: MOUTH }); }
    const k = Math.min(1, 1 - this.over / SUCK), way = Math.min(1, k / 0.7), ease = way * way * (3 - 2 * way), down = Math.max(0, (k - 0.7) / 0.3);
    b.x = this.from[0] + (MOUTH.x - this.from[0]) * ease;
    b.y = this.from[1] + (MOUTH.y - this.from[1]) * ease;
    b.h = this.from[2] * (1 - ease) + 3.5 * sin(Math.PI * Math.min(1, way)) - 9 * down * down;
    if (this.over <= 0) this.done = true;
  }
  move() {}
}

// A wall of cans to knock over: breakout, with flippers and gravity.
export class Stockroom extends Platform {
  static sign = 'STOCKROOM';
  constructor(on, round = 0, table = BONUS) {
    super(on, 38, table);
    Object.assign(this, { kind: 'stockroom', name: 'The Stockroom', hint: 'Returns go back on the pile. Knock it over.' });
    const colors = ['#ff4f8b', '#ffb52e', '#22e0b8', '#4aa8f0', '#c08bff'], rows = Math.min(5, 4 + round);
    for (let r = 0; r < rows; r++) {
      const n = r % 2 ? 6 : 7;
      for (let i = 0; i < n; i++) {
        this.field.bumpers.push({ x: (i - (n - 1) / 2) * 1.75, y: 12.6 + r * 1.75, r: 0.68, kick: 9, color: colors[r], layer: 'main', glow: 0, gone: false });
      }
    }
    this.cans = this.field.bumpers.length;
  }
  touched(kind, data) {
    if (kind !== 'bumper') { if (kind === 'flip') this.row = 0; this.on(kind, data); return; }
    data.thing.gone = true;
    this.cans--;
    this.row++;
    this.on('smash', this.score(200 * this.row, data));
    if (this.cans === 0) { this.points += 20000; this.end('cleared'); }
  }
}

// The competition: a can three times Mnot's size, with cans of its own flying round it. Every hit dents it, and it
// takes it personally.
export class Boss extends Platform {
  static sign = 'ROOF';
  constructor(on, round = 0, table = BONUS) {
    super(on, 55, table);
    Object.assign(this, { kind: 'boss', name: 'The Competition', hint: 'Vendor ordered your replacement. Send it back.' });
    this.boss = { x: 0, y: 16, r: 1.9, kick: 15, color: '#c9d3e6', layer: 'main', glow: 0, boss: true };
    this.most = this.hp = 10 + 3 * Math.min(4, round);
    this.guards = [0, 1, 2].map(i => ({ x: 0, y: 0, r: 0.55, kick: 9, color: '#4aa8f0', layer: 'main', glow: 0, i, gone: false, back: 0 }));
    this.field.bumpers.push(this.boss, ...this.guards);
    this.anger = 0;
    this.immune = 0;
    this.move(0);
  }
  move(dt) {
    this.anger = 1 - this.hp / this.most;
    this.immune = Math.max(0, this.immune - dt);
    this.phase = (this.phase ?? 0) + dt * (0.7 + 1.1 * this.anger);
    if (this.hp > 0) { this.boss.x = 3.4 * sin(this.phase); this.boss.y = 16 + 1.6 * sin(this.phase * 1.7); }
    for (const g of this.guards) {
      if (g.gone && this.hp > 0 && (g.back -= dt) <= 0) g.gone = false;
      const a = g.i * TAU / 3 + this.phase * 1.9;
      g.x = this.boss.x + 3.3 * cos(a);
      g.y = this.boss.y + 3 * sin(a);
    }
  }
  touched(kind, data) {
    if (kind !== 'bumper') { this.on(kind, data); return; }
    if (!data.thing.boss) { data.thing.gone = true; data.thing.back = 5; this.on('smash', this.score(300, data)); return; }
    if (this.immune > 0 || this.hp <= 0) return;
    this.immune = 0.25;
    this.hp--;
    if (this.hp > 0) { this.on('bossHit', this.score(1000 + 100 * (this.most - this.hp), data)); return; }
    data.thing.gone = true;
    for (const g of this.guards) g.gone = true;
    this.on('bossDown', this.score(50000, data));
    this.end('cleared');
  }
}
export const LEVELS = [Tunnel, Stockroom, Boss];

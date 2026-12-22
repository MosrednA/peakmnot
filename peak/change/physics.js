// The balls (one Mnot, or a multipack of them) on a field: circles under gravity against capsules, bumpers, targets
// and flippers on their own storey, with a height of their own, so they drop, fly and land. On a rail a ball is a bead
// on a wire: how far along it is and how fast, slowed by the climb. Fixed substeps, the same on every screen.
// hit(kind, { ball, strength, thing }) reports what was touched.
import { BALL, along } from './table.js';
import { cos, long, power, sin } from './maths.js';

export const STEP = 1 / 600;
// The feel. up and down: how fast a flipper swings (rad/s); bounce: how much speed a hit gives back.
export const FEEL = { max: 36, up: 11, down: 9, wall: 0.42, flipper: 0.22, rub: 0.012, bumper: 16, target: 0.5,
  fall: 34, land: 0.38, climb: 15, coast: 0.04, pull: 8, draw: 60, shake: [4, 7], grip: 3.2, slippy: 18 };
const LOW = 1.3;                                   // over this height Mnot flies over the bumpers and the flippers

// The walls of each storey, with the box outside which a ball surely doesn't touch them: a hair wide, so it never
// decides anything touch() wouldn't, and a round plays the same to the last bit.
const HAIR = 1e-6, boxed = new WeakMap();
function wallsOf(def) {
  if (!boxed.has(def)) {
    const walls = {};
    for (const s of def.segments) {
      const [ax, ay] = s.a, [bx, by] = s.b, near = s.r + BALL + HAIR;
      (walls[s.layer] ??= []).push({ s, ax, ay, bx, by, x0: Math.min(ax, bx) - near, x1: Math.max(ax, bx) + near,
        y0: Math.min(ay, by) - near, y1: Math.max(ay, by) + near });
    }
    boxed.set(def, walls);
  }
  return boxed.get(def);
}

export class Field {
  constructor(def, hit = () => {}) {
    Object.assign(this, { def, hit, balls: [], next: 0, volley: 0, power: 1 });
    this.flippers = def.flippers.map(f => ({ ...f, angle: f.rest, speed: 0, on: false, out: false }));
    this.bumpers = def.bumpers.map(b => ({ ...b, glow: 0 }));
    this.targets = def.targets.map(t => ({ ...t, down: false, glow: 0 }));
    this.slings = [0, 0];
    this.kickers = def.kickers.map(k => ({ ...k, armed: true, glow: 0 }));
    this.gates = def.gates.map(g => ({ ...g, angle: 0, speed: 0 }));
    this.discs = def.discs.map(d => ({ ...d, angle: 0, w: d.speed, way: 1 }));
    this.rails = new Map(def.rails.map(r => [r.id, r]));
    this.walls = wallsOf(def);
  }

  add(x, y, more = {}) {
    const ball = { id: this.next++, x, y, h: 0, vx: 0, vy: 0, vh: 0, layer: 'main', rail: null, s: 0, v: 0, hold: 0,
      squash: 0, nx: 0, ny: 1, still: 0, ...more };
    this.balls.push(ball);
    return ball;
  }
  remove(ball) { this.balls = this.balls.filter(b => b !== ball); }
  // onto a rail; slip is how far off its start the ball was, which eases away, so it never jumps
  mount(ball, id, v = 0) {
    const rail = this.rails.get(id), [x, y, h] = rail.samples[0];
    Object.assign(ball, { rail, s: 0, v, vx: 0, vy: 0, vh: 0, hold: 0, slip: [ball.x - x, ball.y - y, ball.h - h] });
  }
  flip(side, on) { for (const f of this.flippers) if ((f.side > 0) === (side === 1)) f.on = on; }
  // the small flippers upstairs go off duty
  upstairs(open) { for (const f of this.flippers) if (f.layer === 'mezz') f.out = !open; }
  tip(f) { return [f.x - f.side * f.length * cos(f.angle), f.y + f.length * sin(f.angle)]; }

  step(dt = STEP) {
    for (const f of this.flippers) {
      const on = f.on && !f.out, before = f.angle, most = (on ? FEEL.up : FEEL.down) * dt;
      f.angle += Math.max(-most, Math.min(most, (on ? f.up : f.rest) - f.angle));
      f.speed = (f.angle - before) / dt;
    }
    for (const o of this.bumpers) o.glow = Math.max(0, o.glow - 4 * dt);
    for (const t of this.targets) t.glow = Math.max(0, t.glow - 3 * dt);
    for (let i = 0; i < 2; i++) this.slings[i] = Math.max(0, this.slings[i] - 5 * dt);
    for (const k of this.kickers) k.glow = Math.max(0, k.glow - 2 * dt);
    for (const g of this.gates) this.spin(g, dt);
    for (const d of this.discs) { d.w += (d.way * d.speed - d.w) * 2.5 * dt; d.angle += d.w * dt; }
    for (const b of this.balls) {
      b.squash = Math.max(0, b.squash - 5 * dt);
      if (b.hold > 0) { b.hold -= dt; if (b.hold <= 0) this.hit('release', { ball: b }); } else if (b.rail) this.ride(b, dt);
      else this.roll(b, dt);
    }
    for (let i = 0; i < this.balls.length; i++) for (let j = i + 1; j < this.balls.length; j++) this.pair(this.balls[i], this.balls[j]);
  }

  // A bead on the wire. Too slow for the climb, it rolls back out of the mouth it came in by.
  ride(b, dt) {
    for (let i = 0; i < 3; i++) b.slip[i] *= 1 - 9 * dt;
    if (b.wait) { this.place(b, along(b.rail, b.s).p); return; }
    const { rail } = b, { t } = along(rail, b.s), [from, speed] = rail.drive;
    b.v -= (this.def.gravity * t[1] + FEEL.climb * t[2] + FEEL.coast * b.v) * dt;
    if (b.s > from * rail.length && b.v < speed) b.v += Math.min(speed - b.v, 90 * dt);
    b.v = Math.min(b.v, FEEL.max);
    b.s += b.v * dt;
    const at = along(rail, b.s);
    this.place(b, at.p);
    if (b.s >= rail.length) {
      const v = Math.min(b.v, rail.out ?? 15);
      Object.assign(b, { rail: null, layer: rail.to, vx: at.t[0] * v, vy: at.t[1] * v, vh: Math.min(0, at.t[2] * v) });
      this.hit('off', { ball: b, thing: rail });
    } else if (b.s < 0) {
      Object.assign(b, { rail: null, layer: 'main', h: 0, vx: at.t[0] * b.v, vy: at.t[1] * b.v });
      this.hit('back', { ball: b, thing: rail });
    }
  }

  place(b, p) { b.x = p[0] + b.slip[0]; b.y = p[1] + b.slip[1]; b.h = p[2] + b.slip[2]; }

  // The turnstile: Mnot sets it going, and it rattles on for a while
  spin(g, dt) {
    if (g.speed === 0) return;
    const before = Math.floor(g.angle / Math.PI);
    g.angle += g.speed * dt;
    g.speed = Math.abs(g.speed) < 1.5 ? 0 : g.speed * (1 - 0.9 * dt);
    if (Math.floor(g.angle / Math.PI) !== before) this.hit('spin', { thing: g });
  }
  lanes(b, y) {
    for (const g of this.gates) {
      if ((y - g.y) * (b.y - g.y) >= 0 || b.x < g.x0 || b.x > g.x1) continue;
      g.speed = b.vy * 1.5;
      if (!g.aside || b.vy > 0) continue;
      b.vx = Math.max(b.vx, g.aside);
      this.hit('aside', { ball: b, thing: g });
    }
    this.kickers.forEach((k, side) => {
      if (!k.armed || b.vy > 0 || b.y > k.y || b.x < k.x0 || b.x > k.x1) return;
      Object.assign(k, { armed: false, glow: 1 });
      Object.assign(b, { vx: 0, vy: k.v, y: k.y });
      this.dent(b, 0, 1, 1);
      this.hit('kicker', { ball: b, thing: k, side });
    });
  }

  roll(b, dt) {
    const y = b.y;
    b.vy -= this.def.gravity * dt;
    b.x += b.vx * dt;
    b.y += b.vy * dt;
    if (b.layer === 'main' && b.h < LOW) { this.lanes(b, y); this.turn(b, dt); }
    this.height(b, dt);
    if (b.rail) return;
    const air = b.h - this.def.layers[b.layer].h;
    if (air < 0.6 && this.enter(b, dt)) return;
    for (const w of this.walls[b.layer]) if (b.x > w.x0 && b.x < w.x1 && b.y > w.y0 && b.y < w.y1) this.capsule(b, w);
    for (const t of this.targets) if (!t.down && t.layer === b.layer && air < LOW) this.target(b, t);
    if (b.thrown && b.vy > 0 && b.y < 6.5) return;
    b.thrown = false;
    for (const f of this.flippers) if (f.layer === b.layer && air < LOW) this.flipper(b, f);
    for (const o of this.bumpers) if (o.layer === b.layer && !o.gone) this.bumper(b, o, air);
    const v = long(b.vx, b.vy);
    if (v > FEEL.max) { b.vx *= FEEL.max / v; b.vy *= FEEL.max / v; }
  }

  // On a turning disc: what rolls slowly goes along with it, a fast shot hardly notices
  turn(b, dt) {
    const d = this.discs.find(o => long(b.x - o.x, b.y - o.y) < o.r), on = !!d && b.h < 0.3;
    if (on && !b.riding) this.hit('disc', { ball: b, thing: d });
    b.riding = on;
    if (!on) return;
    const grip = FEEL.grip * Math.max(0, 1 - long(b.vx, b.vy) / FEEL.slippy) * dt;
    b.vx += (-d.w * (b.y - d.y) - b.vx) * grip;
    b.vy += (d.w * (b.x - d.x) - b.vy) * grip;
  }

  height(b, dt) {
    const layer = this.def.layers[b.layer];
    if (layer.front !== undefined && b.y < layer.front) {      // over the edge of the mezzanine
      b.layer = 'main';
      this.mount(b, b.x < this.def.mid ? 'exitL' : 'exitR', Math.max(5, long(b.vx, b.vy)));
      this.hit('drop', { ball: b });
      return;
    }
    const floor = this.def.layers[b.layer].h;
    if (b.h <= floor && b.vh <= 0) { b.h = floor; b.vh = 0; return; }
    b.vh -= FEEL.fall * dt;
    b.h += b.vh * dt;
    if (b.h > floor) return;
    b.h = floor;
    if (b.vh < -5) { this.hit('land', { ball: b, strength: Math.min(1, -b.vh / 22) }); this.dent(b, 0, 1, 0.7); }
    b.vh = b.vh < -5 ? -b.vh * FEEL.land : 0;
  }

  // Into a rail's mouth, or the slot
  enter(b, dt) {
    if (b.layer !== 'main') return false;
    for (const rail of this.def.rails) {
      const m = rail.mouth;
      if (!m) continue;
      const ox = b.x - m.x, oy = b.y - m.y, ahead = ox * m.dir[0] + oy * m.dir[1], v = b.vx * m.dir[0] + b.vy * m.dir[1];
      const off = ox * m.dir[1] - oy * m.dir[0];
      // a shot that's nearly right gets a little help: the mouth pulls it in
      if (ahead < 0 && ahead > -6 && v > 13 && Math.abs(off) < m.half + 0.9) {
        const pull = -(off * 9 + (b.vx * m.dir[1] - b.vy * m.dir[0])) * Math.min(1, FEEL.pull * dt);
        b.vx += pull * m.dir[1];
        b.vy -= pull * m.dir[0];
      }
      if (ahead < 0 || ahead > 0.7 || v < 2 || Math.abs(off) > m.half) continue;
      this.mount(b, rail.id, long(b.vx, b.vy));
      this.hit('on', { ball: b, thing: rail });
      return true;
    }
    const slot = this.def.slot;
    const away = slot ? long(b.x - slot.x, b.y - slot.y) : 99;
    if (away < 3.4 && away > 0.01) {               // it draws Mnot in
      b.vx += (slot.x - b.x) / away * FEEL.draw * dt;
      b.vy += (slot.y - b.y) / away * FEEL.draw * dt;
    }
    if (away < slot?.r) {
      Object.assign(b, { x: slot.x, y: slot.y, h: -1, vx: 0, vy: 0, vh: 0, hold: 1.3 });
      this.hit('slot', { ball: b });
      return true;
    }
    return false;
  }

  // Where the ball touches the capsule a-b with radius r: the way out (nx, ny), how deep, and the spot along it.
  touch(ball, ax, ay, bx, by, r) {
    const dx = bx - ax, dy = by - ay;
    const t = Math.max(0, Math.min(1, ((ball.x - ax) * dx + (ball.y - ay) * dy) / (dx * dx + dy * dy)));
    const ox = ball.x - (ax + dx * t), oy = ball.y - (ay + dy * t), near = r + BALL;
    if (Math.abs(ox) > near || Math.abs(oy) > near) return null;
    const d = long(ox, oy);
    return d >= near || d < 1e-9 ? null : { nx: ox / d, ny: oy / d, deep: near - d, t };
  }

  // Out along the normal, with its bounce, against a surface moving at (sx, sy). Returns how hard it came in.
  bounce(b, { nx, ny, deep }, back, sx = 0, sy = 0) {
    b.x += nx * deep;
    b.y += ny * deep;
    const vn = (b.vx - sx) * nx + (b.vy - sy) * ny;
    if (vn >= 0) return 0;
    const j = -(1 + back * Math.min(1, -vn / 3)) * vn;          // a slow touch hardly bounces, so Mnot can be held
    b.vx += j * nx;
    b.vy += j * ny;
    const vt = -(b.vx - sx) * ny + (b.vy - sy) * nx;
    b.vx += FEEL.rub * vt * ny;
    b.vy -= FEEL.rub * vt * nx;
    this.dent(b, nx, ny, -vn / 20);
    return -vn;
  }
  dent(b, nx, ny, amount) {
    if (amount > 0.08 && amount > b.squash) Object.assign(b, { squash: Math.min(1, amount), nx, ny });
  }
  // Off at least this fast along the normal
  kick(b, { nx, ny }, speed) {
    const vn = b.vx * nx + b.vy * ny;
    if (vn < speed) { b.vx += (speed - vn) * nx; b.vy += (speed - vn) * ny; }
    this.dent(b, nx, ny, 0.8);
  }

  capsule(b, { s, ax, ay, bx, by }) {
    const at = this.touch(b, ax, ay, bx, by, s.r);
    if (!at) return;
    const hard = this.bounce(b, at, FEEL.wall);
    if (s.carry && Math.abs(b.x) > 0.15) {         // held on to, along the belt and towards the middle
      const [dx, dy] = [s.b[0] - s.a[0], s.b[1] - s.a[1]], v = (b.x > 0 ? -s.carry : s.carry) / long(dx, dy);
      Object.assign(b, { vx: dx * v, vy: dy * v });
    } else if (s.belt) {
      this.kick(b, at, s.kick);
      // with a hop, over the flippers whatever they're doing: from below they'd keep knocking it back
      if (s.carry) Object.assign(b, { vx: -b.x * s.kick / 3, vh: 9, thrown: true });
      this.hit('belt', { ball: b, strength: 1 });
    }
    else if (s.kick && hard > 1.2 && at.t > 0.05 && at.t < 0.95) {
      // each hit in a row is weaker, or Mnot would go to and fro between the two for ever
      this.kick(b, at, s.kick * power(0.75, this.volley++));
      this.slings[s.sling] = 1;
      this.hit('sling', { ball: b, strength: 1, thing: s });
    } else if (hard > 1.5) this.hit('wall', { ball: b, strength: Math.min(1, hard / 18), thing: s });
  }

  target(b, t) {
    const at = this.touch(b, t.a[0], t.a[1], t.b[0], t.b[1], t.r);
    if (!at) return;
    const hard = this.bounce(b, at, FEEL.target);
    if (hard < 1.5) return;
    this.volley = 0;
    t.glow = 1;
    t.down = true;
    this.hit('target', { ball: b, strength: Math.min(1, hard / 18), thing: t });
  }

  flipper(b, f) {
    const reach = f.length + f.radius + BALL + HAIR;
    if (Math.abs(b.x - f.x) > reach || Math.abs(b.y - f.y) > reach) return;
    const [tx, ty] = this.tip(f), at = this.touch(b, f.x, f.y, tx, ty, f.radius);
    if (!at) return;
    this.volley = 0;
    // the flipper's own speed where Mnot is; a right one swings the other way round
    const w = -f.side * f.speed, rx = (tx - f.x) * at.t, ry = (ty - f.y) * at.t;
    const hard = this.bounce(b, at, FEEL.flipper, -w * ry, w * rx);
    if (hard > 5 && f.speed > 1) this.hit('flip', { ball: b, strength: Math.min(1, hard / 25), thing: f });
    else if (hard > 1.5) this.hit('wall', { ball: b, strength: Math.min(1, hard / 18), thing: f });
  }

  bumper(b, o, air) {
    const dx = b.x - o.x, dy = b.y - o.y, d = long(dx, dy) || 1e-6;
    if (d >= o.r + BALL) return;
    const at = { nx: dx / d, ny: dy / d, deep: o.r + BALL - d };
    if (air > LOW) {                                            // from above: off its lid
      if (b.vh < 0 && air < LOW + 0.5 && d < o.r + 0.2) { b.vh = 11; b.vx += at.nx * 5; b.vy += at.ny * 5; this.ding(b, o); }
      return;
    }
    this.bounce(b, at, FEEL.wall);
    this.kick(b, at, (o.kick ?? FEEL.bumper) * this.power);
    this.ding(b, o);
  }
  ding(b, o) { this.volley = 0; o.glow = 1; this.hit('bumper', { ball: b, strength: 1, thing: o }); }

  pair(a, b) {
    if (a.rail || b.rail || a.hold > 0 || b.hold > 0 || Math.abs(a.h - b.h) > 1) return;
    const dx = b.x - a.x, dy = b.y - a.y, d = long(dx, dy);
    if (d >= 2 * BALL || d < 1e-6) return;
    const nx = dx / d, ny = dy / d, deep = (2 * BALL - d) / 2, vn = (b.vx - a.vx) * nx + (b.vy - a.vy) * ny;
    a.x -= nx * deep; a.y -= ny * deep; b.x += nx * deep; b.y += ny * deep;
    if (vn >= 0) return;
    const j = -0.92 * vn;
    a.vx -= j * nx; a.vy -= j * ny; b.vx += j * nx; b.vy += j * ny;
    if (-vn > 3) this.hit('clink', { ball: b, strength: Math.min(1, -vn / 18) });
  }

  // The whole machine gets a shove: up, and away from the hole in the middle
  shake() {
    for (const b of this.balls) {
      if (b.rail || b.hold > 0) continue;
      b.vx += (b.x < this.def.mid ? -1 : 1) * FEEL.shake[0];
      b.vy += FEEL.shake[1];
      if (b.vh === 0) b.vh = 5;
    }
  }

  // A ball at a standstill anywhere but on a raised flipper: the machine hums and nudges it along.
  unstick(dt) {
    const held = this.flippers.some(f => f.on);
    for (const b of this.balls) {
      b.still = !held && !b.rail && b.hold <= 0 && long(b.vx, b.vy) < 0.25 ? b.still + dt : 0;
      if (b.still < 1) continue;
      b.still = 0;
      b.vx += b.x < this.def.mid ? 3 : -3;
      b.vy += 6;
    }
  }
}

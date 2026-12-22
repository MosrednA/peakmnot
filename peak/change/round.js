// The rules. Mnot is the last can in the machine and wants to be bought, and the machine takes exact change only.
// Coins add up to the price; one that would go over it is refused. Unpaid, the hole between the flippers costs a try.
// Paid, it is the way out: the hatch is open for HATCH seconds, and until Mnot drops, everything it hits is a tip.
// A sale opens a bonus level (bonus.js). Round that: combos over the rails, MNOT for a multipack, the slot's lucky
// dip, the caffeine meter, the card reader's PIN, the six locks in the floor and the jackpot upstairs. No three.js in here; main.js listens to on(event, data).
import { BALL, COIN, COINS, LANE, LOCKS, MAIN, TABLES } from './table.js';
import { Field, STEP } from './physics.js';
import { LEVELS, Tunnel, post } from './bonus.js';
import { long, wrap } from './maths.js';

export const CANS = 3;
export const HATCH = 20;
export const SWEET = [0.7, 0.88];                  // let go of the spiral in here and Mnot takes the shortcut upstairs
const BACK = 4;                                    // seconds before a coin is back
const CHARGE = 1;                                  // seconds to press the spiral all the way
const WARRANTY = 14;                               // seconds after a launch in which a drop is free
const COMBO = 9;                                   // seconds to the next rail
export const CAFFEINE = { full: 24, lasts: 15 };   // bumper hits, seconds
export const UNLOCKED = 20;                        // seconds of warranty for opening all six locks
const SHAKES = { most: 3, within: 6, out: 3 };     // the third shake within 6 s is a tilt: flippers off for 3 s
export const SALES = [
  { name: 'Cola, monolithic', cents: 150 },
  { name: 'Mate, unofficial', cents: 230 },
  { name: 'Water, enterprise', cents: 320 },
  { name: 'Coffee, deprecated', cents: 280 },
  { name: 'Tea, Earl Grey, warm-ish', cents: 410 },
  { name: 'Energy drink, legacy', cents: 460 },
  { name: 'Juice, 2% juice', cents: 520 },
];

// What a button does, as the recorder writes it down (record.js): 0 and 1 the left flipper down and up, 2 and 3 the
// right one, and these two.
export const PRESS = 4, RELEASE = 5;

export class Round {
  // on(event, data): what happens; log(button): what was pressed. script(tick), if any, plays a recorded round, on the
  // tables it was played on (replay.js).
  constructor(on = () => {}, log = () => {}, tables = TABLES) {
    Object.assign(this, { on, log, tables, script: null });
    this.reset();
  }

  reset() {
    this.field = new Field(this.tables.main, (kind, data) => this.touched(kind, data));
    Object.assign(this, { state: 'lane', time: 0, clock: 0, ticks: 0, score: 0, cans: CANS, sold: 0, paid: 0, tips: 0, hatch: 0,
      charge: 0, charging: false, tilt: 0, shakes: [], wait: 0, outcome: null, held: [false, false], combo: 0,
      comboLeft: 0, warranty: 0, caffeine: 0, rush: 0, queue: [], bonus: null, legs: [], trap: false, visits: 0, faller: null, jackpots: 0, freed: 0 });
    this.locks = LOCKS.map(l => ({ ...l, open: false, on: new Set() }));
    this.coins = COINS.map(c => ({ ...c, away: 0, on: new Set() }));
    this.toLane();
  }

  get sale() { return SALES[this.sold % SALES.length]; }
  get price() { return this.sale.cents + 200 * Math.floor(this.sold / SALES.length); }
  get due() { return this.price - this.paid; }
  get open() { return this.hatch > 0; }
  get mult() { return Math.min(5, 1 + Math.floor(this.combo / 2)) * (this.rush > 0 ? 2 : 1); }
  get balls() { return this.field.balls; }
  get multiball() { return this.balls.length + this.queue.length > 1; }
  // would the machine take this coin now?
  fits(coin) { return this.open || coin.cents <= this.due; }

  toLane() {
    this.field.balls = [];
    this.field.mount(this.field.add(LANE.mid, LANE.floor), 'launch');
    this.balls[0].wait = true;
    this.balls[0].slip[2] = -2.6;                  // up out of the pipe, onto the spiral
    this.state = 'lane';
    this.trap = false;
  }

  add(points, ball, label) {
    const all = points * this.mult;
    this.score += all;
    if (this.open) this.tips += all;
    if (ball) this.on('points', { points: all, ball, label });
    return all;
  }

  // ---------------------------------------------------------------- the controls

  flip(side, on) {                                 // side 0: left, 1: right
    on = on && this.tilt <= 0 && this.state !== 'over';
    if (on === this.held[side]) return;
    this.log(side * 2 + (on ? 1 : 0));
    if (on) this.on('flipper', side);
    this.held[side] = on;
    this.field.flip(side, on);
  }
  // The one button: hold and let go in the lane launches; anywhere else it shakes the machine.
  press() {
    if (!['lane', 'play'].includes(this.state)) return;
    this.log(PRESS);
    if (this.state === 'lane') this.charging = true; else this.shake();
  }
  release() {
    if (this.state !== 'lane' || !this.charging) return;
    this.log(RELEASE);
    const ball = this.balls[0], sweet = this.charge >= SWEET[0] && this.charge <= SWEET[1];
    Object.assign(ball, { wait: false, v: 20 + 14 * this.charge, sweet });
    this.state = 'play';
    this.warranty = WARRANTY;
    this.on('launch', { charge: this.charge, sweet, ball });
    Object.assign(this, { charging: false, charge: 0 });
  }
  shake() {
    if (this.tilt > 0) return;
    this.shakes = this.shakes.filter(t => this.time - t < SHAKES.within);
    this.shakes.push(this.time);
    if (this.shakes.length >= SHAKES.most) {
      this.tilt = SHAKES.out;
      this.shakes = [];
      this.flip(0, false);
      this.flip(1, false);
      this.on('tilt');
      return;
    }
    this.field.shake();
    this.on('shake', this.shakes.length);
  }

  // ---------------------------------------------------------------- what is hit

  touched(kind, data) {
    if (this.state !== 'play') return;
    const { ball, thing } = data;
    if (kind === 'bumper') {
      this.add(100, ball);
      if (this.rush <= 0 && ++this.caffeine >= CAFFEINE.full) {
        Object.assign(this, { caffeine: 0, rush: CAFFEINE.lasts });
        this.field.power = 1.25;
        this.on('rush');
      }
    } else if (kind === 'sling') this.add(50, ball);
    else if (kind === 'target') this.target(ball, thing);
    else if (kind === 'drop' && !this.balls.some(b => b.layer === 'mezz')) {
      this.field.upstairs(true);
      for (const t of this.field.targets) if (t.group === 'jackpot') t.down = false;
    }
    else if (kind === 'on') { if (thing.id !== 'launch') this.on('ride', data); return; }
    else if (kind === 'off') return this.arrived(ball, thing);
    else if (kind === 'slot') { this.dip(ball); return; }
    else if (kind === 'release') {                 // out of the slot by the lift, or out of the pipe into the lane
      if (ball.back) { ball.back = false; this.field.mount(ball, 'launch', 26); this.on('extra', data); return; }
      this.field.mount(ball, 'lift', 6);
      this.on('lift', data);
      return;
    } else if (kind === 'spin') this.add(150);
    else if (kind === 'kicker') this.add(500, ball, 'KICKED');
    this.on(kind, data);
  }

  target(ball, t) {
    this.add(250, ball);
    if (t.group === 'kick') { t.down = false; this.field.kickers[t.side].armed = true; return; }
    if (t.group === 'pin') for (const d of this.field.discs) d.way *= -1;      // every key turns the big coin round
    const group = this.field.targets.filter(o => o.group === t.group);
    if (group.some(o => !o.down)) return;
    // MNOT pops up again at once; the sevens stay down until Mnot has been away, so it's one jackpot a visit
    if (t.group === 'mnot') for (const o of group) { o.down = false; o.glow = 1; }
    if (t.group === 'pin') { for (const o of group) { o.down = false; o.glow = 1; } this.contactless(ball); return; }
    if (t.group === 'jackpot') {
      // the visit is over: the flippers up there go off duty until Mnot has dropped back down
      this.field.upstairs(false);
      this.jackpots++;
      this.on('jackpot', { ball, points: this.add(5000 * Math.min(5, this.jackpots), ball, 'JACKPOT') });
    } else if (!this.multiball) this.multipack();
    else this.add(3000, ball, 'MNOT!');
  }

  // 1337: the card pays what's still due, or keeps the way out open
  contactless(ball) {
    this.add(3000, ball, 'PIN OK');
    const already = this.open;
    this.paid = this.price;
    this.hatch = HATCH;
    this.on(already ? 'extended' : 'paid', { pin: true });
  }

  multipack() {
    this.queue.push(0.7, 1.7);
    this.warranty = Math.max(this.warranty, 16);
    this.on('multiball');
  }

  arrived(ball, rail) {
    if (rail.id === 'launch') { if (ball.sweet) { ball.sweet = false; this.field.mount(ball, 'skill', 14); this.on('sweet', { ball, points: this.add(2500, ball, 'SHORTCUT') }); } return; }
    if (!rail.mouth) return;
    this.combo = this.comboLeft > 0 ? this.combo + 1 : 1;
    this.comboLeft = COMBO;
    this.on('rail', { ball, rail, combo: this.combo, points: this.add(1000 * this.combo, ball, this.combo > 1 ? `COMBO ×${this.combo}` : rail.name) });
  }

  // The slot under the mezzanine: a lucky dip, then the lift upstairs. It goes round, so there's always a new one.
  dip(ball) {
    const kind = ['sample', 'caffeine', 'warranty', 'multi'][this.visits++ % 4];
    if (kind === 'sample') this.add(4000, ball, 'FREE SAMPLE');
    else if (kind === 'caffeine') { this.rush = CAFFEINE.lasts; this.caffeine = 0; this.field.power = 1.25; this.on('rush'); }
    else if (kind === 'warranty') this.warranty = 25;
    else if (!this.multiball) this.multipack();
    this.on('slot', { ball, kind });
  }

  // Rolling over a lock opens it. All six: a while in which the hole gives Mnot back, both kickers, and they lock again
  lock(l, b) {
    if (b.rail || b.layer !== 'main' || b.h > 0.4 || long(b.x - l.x, b.y - l.y) > l.r) { l.on.delete(b.id); return; }
    if (l.open || l.on.has(b.id)) return;
    l.on.add(b.id);                                // the one it's on when they lock again waits until it has rolled off
    l.open = true;
    this.add(300);
    this.on('unlock', { ball: b, lock: l });
    if (this.locks.some(o => !o.open)) return;
    for (const o of this.locks) o.open = false;
    this.freed++;
    this.warranty = Math.max(this.warranty, UNLOCKED);
    for (const k of this.field.kickers) k.armed = true;
    this.on('freed', { ball: b, points: this.add(5000 * Math.min(4, this.freed), b, 'UNLOCKED') });
  }

  coin(c, b) {
    const near = c.rail ? b.rail?.id === c.rail && Math.abs(b.s - c.s) < 0.9
      : !b.rail && b.layer === c.layer && long(b.x - c.x, b.y - c.y) < COIN + BALL && b.h - MAIN.layers[c.layer].h < 1.4;
    if (!near) { c.on.delete(b.id); return; }
    if (c.away > 0 || c.on.has(b.id)) return;
    c.on.add(b.id);
    if (!this.fits(c)) { this.on('refused', c); return; }
    c.away = BACK;
    this.add(c.cents * 10);
    if (this.open) { this.on('tip', { ...c, ball: b }); return; }
    this.paid += c.cents;
    this.on('coin', { ...c, ball: b });
    if (this.due === 0) { this.hatch = HATCH; this.on('paid', { pin: false }); }
  }

  // ---------------------------------------------------------------- time

  // Moves on by dt, in whole substeps; what's left waits for the next frame. Everything goes by these ticks, the bonus
  // levels too, so the buttons and their ticks are the whole round (replay.js).
  step(dt) {
    this.clock += dt;
    while (this.clock >= STEP) { this.clock -= STEP; this.tick(STEP); }
  }

  tick(dt) {
    if (this.state === 'over') return;
    this.script?.(this.ticks);                     // a recorded round: its buttons for this tick
    this.ticks++;
    this.time += dt;
    if (this.state === 'bonus') {
      this.bonus.step(dt, this.held);
      if (this.bonus.done) this.closeBonus();
      return;
    }
    this.tilt = Math.max(0, this.tilt - dt);
    for (const c of this.coins) c.away = Math.max(0, c.away - dt);
    if (this.state === 'tray') return this.tray(dt);
    if (this.charging) this.charge = Math.min(1, this.charge + dt / CHARGE);
    this.field.step(dt);
    if (this.state !== 'play') return;
    this.warranty = Math.max(0, this.warranty - dt);
    if (this.comboLeft > 0 && (this.comboLeft -= dt) <= 0) this.combo = 0;
    if (this.rush > 0 && (this.rush -= dt) <= 0) { this.rush = 0; this.field.power = 1; this.on('rushOver'); }
    for (let i = 0; i < this.queue.length; i++) this.queue[i] -= dt;
    if (this.queue[0] <= 0) {
      this.queue.shift();
      const b = this.field.add(LANE.mid, LANE.floor);
      this.field.mount(b, 'launch', 26);
      this.on('extra', { ball: b });
    }
    for (const b of this.balls) { for (const c of this.coins) this.coin(c, b); for (const l of this.locks) this.lock(l, b); }
    if (this.hatch > 0 && (this.hatch -= dt) <= 0) Object.assign(this, { hatch: 0, paid: 0, tips: 0 }), this.on('cancelled');
    this.field.unstick(dt);
    for (const b of this.balls) if (!b.rail && b.y < MAIN.drain) { this.drop(b); if (this.state !== 'play') return; }
  }

  drop(ball) {
    if (!this.open && this.warranty > 0) {
      this.on('warranty', { ball: { ...ball } });
      Object.assign(ball, { x: LANE.mid, y: LANE.floor, h: -2.6, vx: 0, vy: 0, vh: 0, hold: 0.8, back: true });
      return;
    }
    if (!this.open && this.multiball) { this.field.remove(ball); this.on('lost', { ball }); return; }
    const good = this.open, others = this.balls.length + this.queue.length - 1;
    Object.assign(this, { state: 'tray', outcome: good ? 'sold' : 'unpaid', wait: good ? 3.4 : 2.6, trap: false, faller: ball, queue: [], charging: false });
    this.field.balls = [ball];
    Object.assign(ball, { vy: Math.max(-7, ball.vy), layer: 'main' });
    if (good) {
      const bonus = this.price * 50 + this.tips;
      this.score += bonus;
      this.on('sold', { bonus, tips: this.tips, sale: this.sale, ball, others });
      this.sold++;
    } else {
      this.cans--;
      this.on('unpaid', { ball });
    }
    Object.assign(this, { paid: 0, tips: 0, hatch: 0, combo: 0, comboLeft: 0, rush: 0 });
    this.field.power = 1;
  }

  // Out over the front edge, into the pick-up tray and a moment there. Then its floor opens: everything comes back as
  // a return, through the pneumatic post, to a bonus level or straight to the lane.
  tray(dt) {
    const b = this.faller, floor = this.trap && this.wait < 0.5 ? -60 : -3;
    if (!this.trap && this.wait < 1.1) { this.trap = true; this.on('trap', this.outcome); }
    b.squash = Math.max(0, b.squash - 5 * dt);
    b.vx *= 1 - 4 * dt;
    b.vy = b.y > -2 ? Math.min(b.vy, -4) : b.vy * (1 - 9 * dt);
    b.x += b.vx * dt;
    b.x = Math.max(MAIN.mid - 3, Math.min(MAIN.mid + 3, b.x));
    b.y += b.vy * dt;
    if (b.y < 0.2) {
      b.vh -= 34 * dt;
      b.h += b.vh * dt;
      if (b.h < floor) {
        if (b.vh < -5) { this.field.dent(b, 0, 1, 0.8); this.on('tray', this.outcome); }
        b.h = floor;
        b.vh = b.vh < -5 ? -0.35 * b.vh : 0;
      }
    }
    if ((this.wait -= dt) > 0) return;
    if (this.cans === 0) { this.trap = false; this.state = 'over'; this.on('over'); return; }
    if (this.outcome === 'sold') { this.openBonus(this.sold - 1); return; }
    this.toLane();
    this.on('next');
  }

  openBonus(n) {
    const Level = LEVELS[n % LEVELS.length], on = (name, data) => this.on(name, data), again = Math.floor(n / LEVELS.length);
    const level = () => (Level === Tunnel ? new Level(on, again) : new Level(on, again, this.tables.bonus));
    // the coin slot is a stretch of the post itself; the others are a ride away
    this.legs = Level === Tunnel ? [level] : [() => post(on, Level.sign), level, () => post(on, 'BACK TO SHELF')];
    this.state = 'bonus';
    this.trap = false;
    this.nextLeg();
  }
  nextLeg() { this.bonus = this.legs.shift()(); this.on('bonus', this.bonus); }
  closeBonus() {
    const { points, name, post: ride } = this.bonus;
    this.score += points;
    if (!ride) this.on('levelOver', { points, name });
    if (this.legs.length) { this.nextLeg(); return; }
    this.bonus = null;
    this.toLane();
    this.on('bonusOver');
  }
}

// A simple bot for the tests: flips when Mnot comes down onto a flipper, lets it drop once the sale is paid, steers
// for the coins in the tunnel.
export function autopilot(round) {
  if (round.state === 'lane') {
    if (!round.charging) round.press();
    else if (round.charge > 0.3 + 0.12 * ((round.sold * 7 + round.cans * 3) % 5)) round.release();
  }
  const { bonus } = round;
  if (bonus?.kind === 'tunnel') {
    const bar = bonus.bars.find(b => !b.passed), coin = bonus.coins.find(c => !c.taken && c.s > bonus.s + 1);
    const to = bar && (!coin || bar.s < coin.s + 8) ? bar.gap : coin?.a ?? 0, off = wrap(to - bonus.angle);
    round.flip(0, off < -0.08);
    round.flip(1, off > 0.08);
    return;
  }
  const field = bonus?.field ?? round.field;
  for (const side of [0, 1]) {
    round.flip(side, (round.state === 'play' || !!bonus) && field.flippers.some(f => (f.side > 0) === (side === 1) && field.balls.some(b => {
      const reach = (b.x - f.x) * -f.side;
      return !b.rail && b.layer === f.layer && reach > 0.35 && reach < f.length + 0.4 && b.y < f.y + 0.8 && b.y > f.y - 1.8 && b.vy < 2
        && !(round.open && f.y < 10);
    })));
  }
}

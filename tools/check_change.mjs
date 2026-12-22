// The checks for Exact Change's table, physics, rules and bonus levels, without a browser:
//   node --test tools/check_change.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { BALL, BONUS, COINS, DRAIN, EARLIER, LOCKS, MAIN, MEZZ, MID, RAILS, SIDE, TOP } from '../peak/change/table.js';
import { FEEL, Field, STEP } from '../peak/change/physics.js';
import { CAFFEINE, CANS, HATCH, Round, SALES, SWEET, UNLOCKED, autopilot } from '../peak/change/round.js';
import { Party } from '../peak/change/party.js';
import { Boss, Stockroom, TUBE, Tunnel } from '../peak/change/bonus.js';
import { Recorder } from '../peak/change/record.js';
import { playAll, playTo, validateReplay } from '../peak/change/replay.js';
import { routeFingerprint } from '../peak/change/routedata.js';

const run = (field, seconds, each = () => {}) => { for (let t = 0; t < seconds; t += STEP) { field.step(); if (each(t) === false) return; } };
const listen = () => { const seen = []; return [seen, (name, data) => seen.push([name, data])]; };
const count = (seen, name) => seen.filter(([n]) => n === name).length;
function playing(more = {}) {                      // a round with one ball, loose on the table
  const [seen, on] = listen(), round = new Round(on);
  round.state = 'play';
  round.field.balls = [];
  const ball = round.field.add(0, 14, more);
  return { round, ball, seen };
}

test('every price can be paid exactly with the coins on the table', () => {
  const cents = [...new Set(COINS.map(c => c.cents))];
  for (const { cents: price } of SALES) for (const p of [price, price + 200]) {
    const can = Array(p + 1).fill(false);
    can[0] = true;
    for (let i = 1; i <= p; i++) can[i] = cents.some(c => c <= i && can[i - c]);
    assert.ok(can[p], `${p} cents`);
  }
});

test('the rails are smooth, start and end where they should, and stay above the floor', () => {
  for (const rail of RAILS) {
    for (let i = 1; i < rail.tangents.length; i++) {
      const dot = rail.tangents[i].reduce((s, v, j) => s + v * rail.tangents[i - 1][j], 0);
      assert.ok(dot > 0.75, `${rail.id} has a kink at ${i}`);
      assert.ok(rail.samples[i][2] > -0.1, `${rail.id} goes through the floor`);
    }
    if (rail.id === 'launch') continue;            // it lets go high up, over the table
    const end = rail.samples.at(-1), floor = MAIN.layers[rail.to].h;
    assert.ok(end[2] >= floor && end[2] < floor + 2.5, `${rail.id} ends ${end[2]} up`);
  }
});

// whether a ball lies within a flipper's reach
const within = (ball, f) => { const reach = (ball.x - f.x) * -f.side; return !ball.rail && ball.layer === f.layer && reach > 0.25 && reach < f.length && Math.abs(ball.y - (f.y - reach * 0.5)) < 0.9; };

test('a good run-up takes every rail to its end; a slow one rolls back out', () => {
  for (const rail of RAILS.filter(r => r.mouth)) for (const [v, want] of [[20, 'off'], [5, 'back']]) {
    let got = null;
    const field = new Field(MAIN, k => { if (['off', 'back'].includes(k)) got ??= k; }), ball = field.add(0, 0);
    field.mount(ball, rail.id, v);
    run(field, 12, () => got === null);
    assert.equal(got, want, `${rail.id} at ${v}`);
    if (got === 'off') assert.equal(ball.layer, rail.to);
  }
});

test('a shot too slow for The Scenic Route comes back to a flipper, not down the outer lane', () => {
  let shots = 0, saved = 0;
  for (let v = 4; v <= 19; v++) for (const off of [-0.8, -0.4, 0, 0.4, 0.8]) for (const vx of [-2, 0, 2]) {
    let kicked = false, met = false;
    const field = new Field(MAIN, k => { kicked ||= k === 'kicker'; }), ball = field.add(-8.66 + off, 25.2, { vx, vy: v });
    run(field, 12, () => { met ||= field.flippers.some(f => within(ball, f)); return !met && !kicked && ball.y > 1.3; });
    assert.ok(!kicked && (met || ball.x > -8), `at ${v}, ${off} off: the outer lane`);
    shots++;
    saved += met;
  }
  assert.ok(saved > 0.9 * shots, `${saved} of ${shots} reach a flipper`);
  // and so does one the kicker threw up there
  const [seen, on] = listen(), field = new Field(MAIN, on), ball = field.add(-9.1, 4.6, { vy: -8 });
  let met = false;
  run(field, 12, () => { met ||= field.flippers.some(f => within(ball, f)); return !met && ball.y > 1.3; });
  assert.ok(count(seen, 'kicker') === 1 && met, 'the kicker throws Mnot up for nothing');
});

test('each main flipper can reach a rail and MNOT, from different spots', () => {
  for (const side of [0, 1]) {
    const found = new Set();
    for (let at = 0.8; at < 3.1; at += 0.04) {
      let first = null, up = false;
      const field = new Field(MAIN, (k, d) => { if (up && !first && ['on', 'target'].includes(k)) first = d.thing.id ?? d.thing.group; });
      const f = field.flippers[side], ball = field.add(f.x - f.side * 0.4, f.y + 1);
      run(field, 4, () => { if (!up && (ball.x - f.x) * -f.side > at) up = f.on = true; return !first && ball.y > 1; });
      if (first) found.add(first);
    }
    assert.ok(found.has('mnot') && found.size >= 3, `flipper ${side}: ${[...found]}`);
  }
});

test('every way up brings Mnot past a small flipper, and falling off brings it to a big one', () => {
  for (const [id, v] of [['loop', 12], ['loop', 18], ['loop', 25], ['skill', 14], ['skill', 20], ['lift', 6]]) {
    const field = new Field(MAIN), ball = field.add(0, 0), met = { mezz: false, main: false };
    field.mount(ball, id, v);
    ball.slip = [0, 0, 0];
    run(field, 15, () => {
      if (ball.layer === 'mezz' && !ball.rail) assert.ok(ball.h >= MEZZ.h - 1e-9, 'through the glass');
      for (const f of field.flippers) if (within(ball, f)) met[f.layer] = true;
      return !met.main && (ball.rail || ball.y > 2);
    });
    assert.ok(met.mezz, `${id} at ${v} misses the small flippers`);
    assert.ok(met.main, `${id} at ${v} ends in the drain`);
  }
});

test('the kickers save Mnot from an outer lane once, and a button arms them again', () => {
  const { round, ball, seen } = playing();
  for (const [side, x] of [[0, -9.1], [1, 7.6]]) {
    Object.assign(ball, { rail: null, x, y: 4.6, h: 0, vx: 0, vy: -8 });
    for (let i = 0; i < 60; i++) round.tick(STEP);
    assert.ok(!round.field.kickers[side].armed && ball.vy > 10);
    round.touched('target', { ball, thing: round.field.targets.find(t => t.group === 'kick' && t.side === side) });
    assert.ok(round.field.kickers[side].armed);
  }
  assert.equal(count(seen, 'kicker'), 2);
});

test('the sweet spot of the launch takes the shortcut upstairs, a full press does not', () => {
  for (const [charge, layer] of [[(SWEET[0] + SWEET[1]) / 2, 'mezz'], [1, 'main']]) {
    const [seen, on] = listen(), round = new Round(on);
    round.press();
    round.charge = charge;
    round.release();
    for (let t = 0; t < 6 && round.balls[0].rail; t += 0.01) round.step(0.01);
    assert.equal(round.balls[0].layer, layer);
    assert.equal(count(seen, 'sweet'), layer === 'mezz' ? 1 : 0);
  }
});

test('a coin that is too much is refused, the exact amount opens the way out', () => {
  const { round, ball, seen } = playing(), put = cents => { const c = round.coins.find(o => o.cents === cents && !o.rail); Object.assign(ball, { rail: null, layer: c.layer, x: c.x, y: c.y, h: MAIN.layers[c.layer].h }); c.away = 0; c.on.clear(); round.coin(c, ball); };
  put(100);
  assert.equal(round.due, 50);
  put(100);
  assert.equal(round.due, 50);
  assert.equal(count(seen, 'refused'), 1);
  put(20); put(20); put(10);
  assert.ok(round.open);
  assert.equal(round.hatch, HATCH);
  put(100);
  assert.equal(count(seen, 'tip'), 1);
});

test('unpaid costs a try, under warranty does not, and with more balls only the last one counts', () => {
  const { round, ball, seen } = playing();
  round.warranty = 5;
  Object.assign(ball, { x: MID, y: DRAIN - 0.1 });
  round.tick(STEP);
  assert.equal(count(seen, 'warranty'), 1);
  assert.equal(round.cans, CANS);
  round.warranty = 0;
  const other = round.field.add(MID, DRAIN - 0.1);
  round.tick(STEP);
  assert.equal(count(seen, 'lost'), 1);
  assert.ok(!round.balls.includes(other));
  Object.assign(ball, { rail: null, layer: 'main', x: MID, y: DRAIN - 0.1 });
  round.tick(STEP);
  assert.equal(round.cans, CANS - 1);
  assert.equal(round.state, 'tray');
});

test('a sale opens the bonus levels in turn, and the game goes on after each', () => {
  const round = new Round();
  for (const trip of [['tunnel'], ['post', 'stockroom', 'post'], ['post', 'boss', 'post'], ['tunnel']]) {
    round.state = 'play';
    Object.assign(round, { paid: round.price, hatch: 5 });
    round.field.balls = [round.field.add(MID, DRAIN - 0.1)];
    round.tick(STEP);
    assert.equal(round.outcome, 'sold');
    for (let t = 0; t < 5 && round.state !== 'bonus'; t += 0.01) round.step(0.01);
    for (const kind of trip) {
      assert.equal(round.bonus.post ? 'post' : round.bonus.kind, kind);
      round.bonus.done = true;
      round.step(0.01);
    }
    assert.equal(round.state, 'lane');
  }
});

test('MNOT is a multipack, the sevens are one jackpot a visit', () => {
  const { round, ball, seen } = playing();
  const all = group => { for (const t of round.field.targets.filter(o => o.group === group)) { t.down = true; round.touched('target', { ball, thing: t }); } };
  all('mnot');
  assert.equal(count(seen, 'multiball'), 1);
  for (let t = 0; t < 2; t += 0.01) round.step(0.01);
  assert.equal(count(seen, 'extra'), 2);
  all('jackpot');
  assert.equal(count(seen, 'jackpot'), 1);
  assert.ok(round.field.targets.filter(o => o.group === 'jackpot').every(o => o.down));
  round.touched('drop', { ball });
  assert.ok(round.field.targets.filter(o => o.group === 'jackpot').every(o => !o.down));
});

test('the PIN pays what is due, once, and keeps an open way out open', () => {
  const { round, ball, seen } = playing();
  const enter = () => { for (const t of round.field.targets.filter(o => o.group === 'pin')) { t.down = true; round.touched('target', { ball, thing: t }); } };
  enter();
  assert.ok(round.open && round.due === 0);
  assert.equal(count(seen, 'paid'), 1);
  assert.ok(round.field.targets.every(t => t.group !== 'pin' || !t.down));
  round.hatch = 3;
  enter();
  assert.equal(round.hatch, HATCH);
  assert.equal(count(seen, 'paid'), 1);
});

test('rolling over all six locks breaks the lock-in, and then they lock again', () => {
  const { round, ball, seen } = playing();
  round.field.kickers.forEach(k => { k.armed = false; });
  round.warranty = 0;
  for (const [i, l] of LOCKS.entries()) {
    Object.assign(ball, { x: l.x, y: l.y, h: 0, vx: 0, vy: 0, vh: 0, layer: 'main', rail: null });
    round.step(STEP * 3);
    assert.equal(count(seen, 'unlock'), i + 1, `lock ${l.letter}`);
    if (i === 0) { round.step(STEP * 3); assert.equal(count(seen, 'unlock'), 1, 'a lock that is open counts once'); }
  }
  assert.equal(count(seen, 'freed'), 1);
  assert.ok(round.locks.every(l => !l.open), 'they lock again');
  assert.ok(round.warranty > UNLOCKED - 1 && round.field.kickers.every(k => k.armed));
  // and one that is in the air does not count
  Object.assign(ball, { x: LOCKS[0].x, y: LOCKS[0].y, h: 3, vx: 0, vy: 0, vh: 0 });
  round.step(STEP);
  assert.equal(count(seen, 'unlock'), LOCKS.length);
});

test('the turning coin takes a slow Mnot along and lets a fast shot through', () => {
  const [disc] = MAIN.discs, still = { ...MAIN, gravity: 0 };
  const drift = v => { const field = new Field(still), ball = field.add(disc.x, disc.y - disc.r, { vy: v }); run(field, 9, () => ball.y < disc.y + disc.r); return Math.abs(ball.x - disc.x); };
  assert.ok(drift(4) > 1, 'slow');
  assert.ok(drift(25) < 0.4, 'fast');
});

test('rails in a row count up, bumpers fill the caffeine meter', () => {
  const { round, ball, seen } = playing(), coil = RAILS.find(r => r.id === 'coil');
  round.arrived(ball, coil);
  round.arrived(ball, coil);
  assert.equal(round.combo, 2);
  for (let i = 0; i < CAFFEINE.full; i++) round.touched('bumper', { ball, thing: MAIN.bumpers[0] });
  assert.equal(count(seen, 'rush'), 1);
  assert.ok(round.mult >= 4);
});

test('the third shake in a row is a tilt: the flippers let go for a while', () => {
  const { round, seen } = playing();
  round.flip(0, true);
  for (let i = 0; i < 3; i++) round.press();
  assert.equal(count(seen, 'tilt'), 1);
  assert.ok(round.field.flippers.every(f => !f.on));
});

test('the slingshots cannot keep Mnot for ever, and the lucky dip draws it in', () => {
  const field = new Field(MAIN);
  field.add(MID, 9.8, { vx: 11 });
  run(field, 20, () => field.volley < 40);
  assert.ok(field.volley < 40);
  const [seen, on] = listen(), other = new Field(MAIN, on);
  other.add(MID + 1.2, 40.4, { vx: -2 });
  run(other, 3, () => count(seen, 'slot') === 0);
  assert.equal(count(seen, 'slot'), 1);
});

test('the tunnel: steering collects coins, a bar breaks the row, and it always ends', () => {
  const [seen, on] = listen(), bonus = new Tunnel(on, 0);
  for (let t = 0; t < 120 && !bonus.done; t += 1 / 60) bonus.step(1 / 60, [false, false]);
  assert.ok(bonus.done && bonus.s >= TUBE.length);
  assert.ok(count(seen, 'bar') > 0, 'doing nothing runs into bars');
});

test('the belt under the platform brings Mnot back within two seconds, from the corners too', () => {
  for (const mash of [false, true]) for (const x of [-6, -5, -0.5, 0.4, 5, 6]) for (const vx of [-8, 0, 8]) {
    const field = new Field(BONUS), ball = field.add(x, Math.abs(x) > 4 ? 4.4 : 3.2, { vx, vy: -10 });
    let t = 0;
    for (; t < 2.5 && ball.y < 6.6; t += STEP) { if (mash) for (const side of [0, 1]) field.flip(side, t % 0.3 < 0.15); field.step(); }
    assert.ok(t < 2.1, `from ${x} at ${vx}${mash ? ', mashing' : ''}: still under the flippers`);
  }
});

test('the platform never loses Mnot, and the clock ends it', () => {
  for (const Level of [Stockroom, Boss]) {
    const bonus = new Level(() => {}, 0);
    let t = 0;
    for (; t < 80 && !bonus.done; t += 1 / 60) {
      bonus.step(1 / 60, [t % 0.6 < 0.15, t % 0.6 < 0.15]);
      const [b] = bonus.field.balls, wide = Math.max(...BONUS.segments.map(s => s.a[0]));
      assert.ok(Math.abs(b.x) < wide + 0.2 && b.y > 0 && b.y < 24, `${bonus.kind}: out at ${b.x}, ${b.y}`);
    }
    assert.ok(bonus.done, bonus.kind);
  }
});

test('the competition goes down after enough hits', () => {
  const [seen, on] = listen(), bonus = new Boss(on, 0), [ball] = bonus.field.balls;
  for (let i = 0; i < bonus.most; i++) { bonus.immune = 0; bonus.touched('bumper', { ball, thing: bonus.boss }); }
  assert.equal(count(seen, 'bossDown'), 1);
  assert.ok(bonus.points > 50000);
});

test('the finish party: everybody ends a move where the next begins, and nobody leaves the coin', () => {
  const party = new Party(0.45), [disc] = MAIN.discs, events = [];
  party.start(null);
  let last = null;
  for (let t = 0; t < 20; t += 1 / 240) {
    events.push(...party.update(1 / 240, null));
    const now = [0, 1, 2].map(i => party.dancer(i));
    now.forEach((d, i) => {
      assert.ok(d.h >= 0 && Math.hypot(d.x - disc.x, d.y - disc.y) < disc.r, `can ${i} at ${party.b}`);
      if (last) assert.ok(Math.hypot(d.x - last[i].x, d.y - last[i].y, d.h - last[i].h) < 0.2, `can ${i} jumps at beat ${party.b}`);
    });
    last = now;
  }
  assert.ok(events.includes('stomp') && events.includes('finale'));
});

test('whole games by the bot: they end, and no ball ever leaves the table', () => {
  let sold = 0;
  for (let game = 0; game < 3; game++) {
    const round = new Round(), dt = 1 / 100 + game * 1e-5;
    let t = 0;
    for (; t < 3000 && round.state !== 'over'; t += dt) {
      autopilot(round);
      round.step(dt);
      if (round.state !== 'play') continue;
      for (const b of round.balls) {
        assert.ok(Number.isFinite(b.x + b.y + b.h), 'a ball got lost');
        if (!b.rail) assert.ok(Math.abs(b.x) < SIDE - BALL + 0.3 && b.y < TOP.y, `out at ${b.x}, ${b.y}`);
      }
    }
    assert.equal(round.state, 'over');
    sold += round.sold;
  }
  assert.ok(sold > 0);
  assert.ok(FEEL.max * STEP < BALL / 2, 'no ball can jump through a wall in one step');
});

// ------------------------------------------------------------------ recorded rounds (the high scores)

test('a recorded round plays out again exactly, at any frame rate', () => {
  for (let seed of [3, 77]) {
    const random = () => (seed = seed * 16807 % 2147483647) / 2147483647;
    const round = new Round(), recorder = new Recorder(round);
    while (round.state !== 'over') {
      autopilot(round);
      if (random() < 0.004) round.press();
      round.step(0.004 + 0.03 * random());
      recorder.update();
    }
    const replay = validateReplay(JSON.parse(JSON.stringify(recorder.data('x'))), 'x'), again = playAll(replay);
    assert.deepEqual([again.state, again.score, again.sold, again.jackpots, again.ticks],
      ['over', round.score, round.sold, round.jackpots, replay.ticks]);
    // and by jumping about in it, as somebody watching does
    const seen = new Round();
    for (const part of [0.6, 0.2, 0.9, 1]) playTo(seen, replay, Math.floor(replay.ticks * part));
    assert.equal(seen.score, round.score);
  }
});

test('the rules count the same in every browser: no maths but + - * / and the square root', () => {
  for (const file of ['maths', 'table', 'physics', 'bonus', 'round', 'record', 'replay']) {
    const code = readFileSync(new URL(`../peak/change/${file}.js`, import.meta.url), 'utf8').replace(/\/\/.*$/gm, '');
    const found = code.match(/Math\.(a?sinh?|a?cosh?|a?tanh?|atan2|hypot|exp|expm1|log\w*|pow|cbrt|random)\b|\*\*|Date\.now|performance\.now/g);
    assert.equal(found, null, `${file}.js: ${found}`);
  }
});

test('the score server knows these rules (node tools/export_change.mjs)', async () => {
  const { fingerprint, earlier } = JSON.parse(readFileSync(new URL('../server/change.json', import.meta.url), 'utf8'));
  assert.equal(await routeFingerprint(async () => {}), fingerprint);
  assert.deepEqual(earlier, [...EARLIER.keys()]);
});

test('rounds on earlier rules still play as they did: their tables still make their fingerprint', async () => {
  for (const [fingerprint, tables] of EARLIER) {
    assert.equal(await routeFingerprint(async () => {}, tables), fingerprint);
    const round = new Round(undefined, undefined, tables), recorder = new Recorder(round);
    // not at an even 60 a second: the bot's timing is so exact then that it can go round one rail for ever
    while (round.state !== 'over') { autopilot(round); round.step(1 / 100); recorder.update(); }
    const again = playAll(validateReplay(recorder.data(fingerprint), 'today'));
    assert.deepEqual([again.tables, again.score, again.ticks], [tables, round.score, round.ticks]);
  }
});

// Exact Change: pinball in a vending machine the size of a house, with Mnot as the ball (README.md).
// The table is table.js, the balls physics.js, the rules round.js, the bonus levels bonus.js; the looks are machine.js,
// levels.js, fx.js and mood.js. This is the page: the stage, the cans, the cameras, the controls, the HUD and the loop,
// on the mini game kit (peak/kit/README.md).
// change.html?manual stops the loop: step it from the console (window.change.step). change.autopilot(true): a bot.
// ?bonus=0, 1 or 2 opens on a bonus level. ?ghost=ID races a round from the Hall of Fame, ?replay=ID watches one, ?hall
// opens the Hall. ?perf times how this computer draws it (perf.js).
import * as THREE from 'three';
import { buildScenery } from '../look/scenery.js';
import { time as shaderTime } from '../look/materials.js';
import { loadMnot } from '../mnot/mnot.js';
import { createStage } from '../kit/stage.js';
import { warmUp } from '../kit/warmup.js';
import { startLoop, expose } from '../kit/loop.js';
import { toaster, soundSwitch, pop } from '../kit/hud.js';
import { GamepadInput, BUTTON } from '../kit/gamepad.js';
import { PadMenu } from '../kit/padmenu.js';
import { ARENA, BALL, LANE, MAIN, MID, RAILS, SIDE } from './table.js';
import { CAFFEINE, CANS, HATCH, Round, autopilot } from './round.js';
import { MOUTH, TUBE } from './bonus.js';
import { buildMachine } from './machine.js';
import { buildArena, buildTunnel } from './levels.js';
import { buildFx } from './fx.js';
import { buildMood } from './mood.js';
import { V, euro, neonBeat, neonTime } from './neon.js';
import { BPM, Music } from './music.js';
import { sounds, cue } from './sound.js';
import { Title } from './title.js';
import { Can, MIDDLE } from './can.js';
import { Party } from './party.js';
import { Tape } from './tape.js';
import { VERDICTS, chapter, says } from './story.js';
import { hookAnalytics } from './analytics.js';
import { createScores, points as inPoints } from './scores.js';
import { routeFingerprint } from './routedata.js';
import { validateReplay } from './replay.js';
import { Ghost, Watcher } from './hall.js';
import { ReplayController } from '../replays/controller.js';
import { apiBase } from '../scores/scores.js';
import { pickLevel } from '../kit/levels.js';

const params = new URLSearchParams(location.search), perf = params.has('perf');
const manual = params.has('manual') || perf;       // the perf probe drives the round, as tests do
const LEVELS = [''], level = pickLevel(LEVELS);    // one machine so far (kit/levels.js)
const hasGhost = params.has('ghost'), hasReplay = params.has('replay');
const mode = hasGhost && hasReplay ? 'invalid' : hasReplay ? 'replay' : hasGhost ? 'ghost' : null;
const watching = !!mode && mode !== 'ghost', racing = mode === 'ghost';
const BEST = 'mnot.change.best.v2';
const RAINBOW = ['#ff4f8b', '#ffb52e', '#7dffd4', '#4aa8f0', '#c08bff'];
const { damp, lerp, clamp, smoothstep } = THREE.MathUtils;

const stage = createStage({ manual, fov: 50, fog: [130, 620], shadow: { half: 24, far: 120, back: 60, bias: -0.0005 } });
const { renderer, scene, camera, post, render, sun } = stage;
const scenery = buildScenery(scene, new THREE.Vector3());
const mood = buildMood({ scene, sun });
Object.assign(post.glow, { threshold: 1.0, strength: 0.62, radius: 0.7 });
await document.fonts?.load('700 40px Fredoka').catch(() => {});

// The machine faces the light, which stands at -z, and leans like a pinball machine does: `house` is its space.
const house = new THREE.Group();
house.rotation.set(0.1, Math.PI, 0, 'YXZ');
scene.add(house);
house.updateMatrixWorld();
const machine = buildMachine(), tunnel = buildTunnel(), arena = await buildArena();
// Mnot, the effects and the bonus worlds move together: `place` is the table itself, the stockroom far below it, or
// the platform on the machine's roof.
const place = new THREE.Group(), PLACES = { table: new THREE.Vector3(), tunnel: new THREE.Vector3(), stockroom: new THREE.Vector3(0, -160, 0), boss: V(0, 39.5, 23.4) };
house.add(machine.root, place);
place.add(tunnel.root, arena.root);
const fx = buildFx(place, camera, { light: post.light });
post.composer.insertPass(fx.pass, 2);             // after the bloom, before the grade
const world = v => v.applyMatrix4(place.matrixWorld);

// ------------------------------------------------------------------ the cans

const _x = new THREE.Vector3(), _y = new THREE.Vector3(), _z = new THREE.Vector3(), _v = new THREE.Vector3(), _q = new THREE.Quaternion(), _r = new THREE.Quaternion(), _m = new THREE.Matrix4();
const UP = new THREE.Vector3(0, 1, 0);
const cans = (await Promise.all([loadMnot(), loadMnot(), loadMnot()])).map((m, i) => new Can(m, ['#ff4f8b', '#22e0b8', '#ffb52e'][i], { parent: place, fx, rails: machine.rails }));
const canOf = ball => cans.find(c => c.id === ball?.id) ?? cans[0];
const mnot = cans[0].mnot;
const lead = () => round.bonus?.field?.balls[0] ?? round.field.balls[0];
function poseCans(dt) {
  if (party.on) { cans.forEach((c, i) => c.dance(party.dancer(i), dt)); return; }
  const { bonus } = round;
  if (bonus?.kind === 'tunnel') {
    // sliding on its back round the inside of the tube, feet first at the camera, so it never sees the bars coming
    const c = cans[0], up = _y.set(-Math.sin(bonus.angle), Math.cos(bonus.angle), 0), hop = bonus.hurt > 0 ? Math.sin(Math.min(1, (0.8 - bonus.hurt) / 0.8) * Math.PI) : 0;
    c.outer.visible = true;
    c.outer.rotation.z = 0;
    tunnel.spot(bonus.angle, TUBE.radius - 0.1 - MIDDLE * 0.62, 0, c.outer.position);
    c.outer.position.addScaledVector(up, 1.5 * hop);
    _x.crossVectors(up, _z.set(0, 0, 1)).normalize();
    c.turn.quaternion.setFromRotationMatrix(_m.makeBasis(_x, up, _z)).multiply(_q.setFromAxisAngle(UP, 0.35 * Math.sin(time * 1.7) + bonus.turn * 0.16 + (bonus.hurt > 0 ? bonus.hurt * 16 : 0)))
      .multiply(_r.setFromAxisAngle(_x.set(1, 0, 0), -0.3 + 0.08 * Math.sin(time * 9)));
    c.mnot.root.scale.setScalar(c.mnot.root.scale.x);
    c.animate('Idle', bonus.hurt > 0 ? 'flail' : bonus.row > 8 ? 'cheer' : 'slide', dt);
    c.extras(dt);
    c.trail.reset();
    for (const o of cans.slice(1)) o.hide();
    return;
  }
  const balls = bonus?.field.balls ?? round.field.balls, on = new Set(balls.map(b => b.id));
  for (const c of cans) if (c.id !== null && !on.has(c.id)) c.hide();
  const flying = round.rush > 0 || round.combo > 1;
  for (const b of balls) {
    let c = cans.find(o => o.id === b.id);
    if (!c) { c = cans.find(o => o.id === null); if (!c) continue; c.take(b.id); }
    let act = null, pose = null;
    if (title.visible) act = title.act();
    else if (b === round.faller && ['tray', 'over'].includes(round.state) && b.y < -1.5) {
      // sold: a dance; not paid: a cross foot. Then the floor goes, and for a moment Mnot hasn't noticed.
      act = round.trap ? 'Teeter' : round.outcome === 'sold' ? 'Dance' : round.wait > 1.9 ? 'LandHard' : 'TapFoot';
      if (round.trap) pose = round.wait < 0.55 ? 'cheer' : 'flail';
    } else if (bonus?.over && b.hold > 0) { act = 'Teeter'; pose = 'flail'; } else if (b.hold > 0) act = b.back ? 'Idle' : 'LookUp';
    c.update(b, dt, { act, pose, charge: b.wait ? round.charge : 0, rush: round.rush > 0, rainbow: flying });
  }
  for (const c of cans) if (c.id === null) c.outer.visible = false;
}

// ------------------------------------------------------------------ the round and what it sets off

const $ = id => document.getElementById(id);
const toast = toaster($('toast'), 1.7);
soundSwitch(sounds, $('sound'));
const music = new Music(), party = new Party(60 / BPM), tally = {};
let best = Number(localStorage.getItem(BEST)) || 0;
let time = 0, wobble = 0, bot = false, overFor = 0, jolt = 0, slow = 0, slowTo = 1, shownScore = 0, dusk = 0.45, fireworks = 0, flash = 0;
const at = b => b ? V(b.x, b.y, b.h + BALL) : new THREE.Vector3();
const wow = (big, small) => toast(big, small, 'wow');
const hit = (much, white = 0) => { jolt = Math.min(1.6, jolt + much); flash = Math.max(flash, white); };
const slowDown = (to, seconds) => { slowTo = to; slow = seconds; };
const splash = (ball, color, power) => { if (ball && ball.h < 1) (round.bonus ? arena : machine).ripple(ball.x, ball.y, color, power); };

const EVENTS = {
  wall({ ball, strength }) { if (strength > 0.35) fx.spark(at(ball), { count: 4, color: '#a9d8ff', speed: 5 * strength + 2, up: 2 }); },
  land({ ball, strength }) { canOf(ball).knock(0.5 * strength); fx.ring(at(ball).setY(ball.h + 0.12), { size: 2 + 3 * strength, color: '#58c7ff' }); fx.spark(at(ball), { count: 12, color: '#9fe0ff', speed: 8, up: 3 }); splash(ball, '#58c7ff', 1); hit(0.25 * strength); },
  flip({ ball, strength }) { fx.spark(at(ball), { count: 7, color: '#ff7db0', speed: 7, up: 4 }); splash(ball, '#ff3d6e', 0.6 * strength); },
  bumper({ ball, thing }) {
    const p = V(thing.x, thing.y, ball.h + 0.8);
    fx.ring(p, { color: thing.color, size: 3.4, life: 0.4 });
    fx.spark(at(ball), { count: 14, color: [thing.color, '#fff'], speed: 11, up: 4 });
    splash(ball, thing.color, 1.2);
    if (round.rush > 0 && !round.bonus) { const o = MAIN.bumpers[Math.floor(Math.random() * 4)]; if (o.x !== thing.x) fx.bolt(p, V(o.x, o.y, 1.2)); }
    canOf(ball).knock(0.42);
    hit(0.16);
    pad.rumble('bump');
  },
  sling({ ball }) { canOf(ball).knock(0.25); fx.spark(at(ball), { count: 12, color: '#ff3d6e', speed: 9 }); splash(ball, '#ff3d6e', 1); hit(0.1); },
  target({ ball, thing }) { fx.spark(at(ball), { count: 18, color: ['#ffb52e', '#fff'], speed: 9, up: 6 }); splash(ball, '#ffb52e', 1); spell(thing); },
  belt({ ball }) { fx.ring(at(ball), { color: '#22e0b8', size: 3 }); splash(ball, '#22e0b8', 1.4); },
  points({ points, ball, label }) { if (points >= 250) fx.pop(at(ball).add(_v.set(0, 1.4, 0)), label ? `${label} +${points}` : `+${points}`, { size: label ? 1.5 : 0.75, color: label ? '#ffd76a' : '#ffffff', life: label ? 1.5 : 0.8 }); },
  coin(c) { coinBurst(c, '#ffd76a'); canOf(c.ball).feel('cheer', 0.45); bump($('price')); fx.pop(at(c.ball).add(_v.set(0, 1.6, 0)), euro(c.cents), { color: '#7dffd4', size: 1 }); },
  tip(c) { coinBurst(c, RAINBOW); },
  unlock({ ball, lock }) { machine.floor.unlocked('LOCKIN'.indexOf(lock.letter)); fx.ring(V(lock.x, lock.y, 0.15), { size: 3.2, color: '#7dffc4' }); fx.spark(at(ball), { count: 16, color: ['#7dffc4', '#fff'], speed: 7, up: 6 }); toast.once('unlock', 'Unlocked', 'Six locks in the floor. Roll over them all.'); },
  freed({ ball }) { wow('Lock-in broken!', 'For 20 seconds the hole gives you back.'); machine.floor.blaze(); boom(at(ball), 0.8); machine.say('UNLOCKED', 'This was not in the contract.', '#7dffc4', 2.6); fireworks = Math.max(fireworks, 2); },
  disc({ ball, thing }) { fx.ring(at(ball).setY(0.15), { size: 3, color: '#ffb52e' }); splash(ball, '#ffb52e', 0.7); toast.once('disc', 'Legal tender', 'The big coin turns. It does not count.'); },
  extended() { wow('Approved!', `The way out stays open. ${HATCH} seconds.`); fx.lens(0.7); hit(0.4, 0.3); },
  spin({ thing }) { fx.spark(V((thing.x0 + thing.x1) / 2, thing.y, 1.4), { count: 3, color: ['#ffb52e', '#22e0b8'], speed: 5, up: 4 }); },
  kicker({ ball }) { fx.spark(at(ball), { count: 34, color: ['#22e0b8', '#fff'], speed: 8, up: 4, vel: new THREE.Vector3(0, 0, -12) }); fx.ring(at(ball), { color: '#22e0b8', size: 4 }); canOf(ball).knock(0.6); hit(0.4); toast.once('kicker', 'Kicked back', 'Hit the ! button on that side to arm it again.'); },
  refused: () => toast.once('refused', 'Too much', 'This machine gives no change. Grey coins do nothing.', 'oops'),
  launch({ sweet, ball }) { fx.spark(at(ball), { count: 40, color: ['#4aa8f0', '#fff'], speed: 9, up: 3, vel: new THREE.Vector3(0, 0, 6) }); fx.lens(sweet ? 1 : 0.5); hit(0.4); if (sweet) machine.say('SHORTCUT', 'Someone read the tips.', '#c08bff'); },
  sweet({ ball }) { fx.ring(at(ball), { size: 6, color: '#c08bff' }); fx.lens(0.6); },
  ride({ ball, thing }) { fx.ring(at(ball), { size: 5, color: thing.color }); fx.spark(at(ball), { count: 26, color: [thing.color, '#fff'], speed: 12 }); fx.lens(0.7); splash(ball, thing.color, 2); machine.say(thing.name.toUpperCase(), { coil: 'Please hold on to your lid.', loop: 'Gravity is a suggestion.', scenic: 'You are now leaving the machine.' }[thing.id], thing.color, 2.4); },
  aside({ ball }) { fx.ring(at(ball), { color: '#ffb52e', size: 3 }); fx.spark(at(ball), { count: 14, color: ['#ffb52e', '#fff'], speed: 6, up: 3, vel: new THREE.Vector3(7, 0, 0) }); canOf(ball).knock(0.4); toast.once('aside', 'Way in only', 'The turnstile shows you back to the table.'); },
  back({ thing }) { machine.say('ALMOST', `${thing.name} wants a run-up.`, '#ff8f7d', 1.4); },
  rail({ ball, rail, combo }) {
    fx.spark(at(ball), { count: 30, color: [rail.color, '#fff'], speed: 10 });
    if (combo > 1) { wow(`Combo ×${combo}`, combo > 3 ? 'The rails are getting warm.' : 'Rails in a row.'); fx.lens(0.6); fireworks = Math.max(fireworks, combo * 0.5); }
  },
  slot({ ball, kind }) {
    fx.ring(at(ball), { size: 4, color: '#c08bff' });
    const [big, small] = { sample: ['FREE SAMPLE', 'Limit one per can.'], caffeine: ['DOUBLE ESPRESSO', 'Now in the water supply.'], warranty: ['EXTENDED WARRANTY', '25 seconds. Terms apply.'], multi: ['BUY 1, GET 3', 'While stocks last.'] }[kind];
    machine.say(big, small, '#c08bff', 2.2);
    toast(big, small);
  },
  lift({ ball }) { fx.spark(at(ball), { count: 40, color: ['#c08bff', '#fff'], speed: 5, up: 16 }); fx.ring(at(ball), { size: 5, color: '#c08bff' }); hit(0.4); },
  jackpot({ ball }) { wow('Jackpot!', 'Three sevens. Upstairs is closed until you leave.'); boom(at(ball), 1); machine.say('JACKPOT', '7 7 7', '#ffd76a', 2.6); fireworks = 3; },
  multiball() { wow('Multipack!', 'Three cans, one try: only the last one counts.'); hit(0.8, 0.5); fx.lens(1); slowDown(0.35, 0.5); machine.say('MULTIPACK', 'M · N · O · T', '#7dffd4', 3); fireworks = 2; },
  extra({ ball }) { fx.spark(at(ball), { count: 26, color: '#4aa8f0', speed: 9 }); },
  trap(outcome) {
    music.muffle(1.6);
    const [big, small] = outcome === 'sold' ? RETURNS[(round.sold - 1) % RETURNS.length] : !round.cans ? ['Out of stock', 'One last trip. Bring friends.'] : ['Returned', 'Unpaid stock goes back on the shelf.'];
    toast(big, small, 'low');
    machine.say('RETURNS', 'Mind the floor.', '#c08bff', 2);
    hit(0.35);
  },
  suck({ mouth }) { fx.ring(V(mouth.x, mouth.y, 0.2), { size: 6, color: '#c08bff' }); fx.lens(0.5); },
  // no can of a multipack is the main one: whichever is left at the end is the one that counts
  lost({ ball }) {
    const left = round.balls.length + round.queue.length;
    fx.pop(at(ball).add(_v.set(0, 2, 0)), left > 1 ? `${left} left` : 'one left', { color: '#ff9d8d', size: 0.9 });
    if (left === 1) toast('Last can', 'The others were free. This one counts.', 'oops');
  },
  rush() { wow('Caffeine!', `Everything counts double. ${CAFFEINE.lasts} seconds.`); hit(0.7, 0.6); fx.lens(1.1); machine.say('CAFFEINE', '× 2 × 2 × 2 × 2', '#ffb52e', 2.5); },
  warranty({ ball }) { fx.ring(at(ball), { size: 5, color: '#7dffd4' }); toast('Under warranty', 'Back in you go.', 'checkpoint'); },
  paid({ pin }) {
    if (pin) { wow('Contactless!', 'PIN 1337. The hole is the way out.'); machine.say('APPROVED', 'Please change your PIN.', '#8fd0ff', 2.2); }
    else wow('Paid!', `The hole is the way out. ${HATCH} seconds, or stay for tips.`);
    hit(0.6, 0.5); fx.lens(0.9); slowDown(0.4, 0.45);
    for (const x of [-7, 7]) fx.spark(V(MID + x, 3, 1), { count: 50, color: RAINBOW, speed: 9, up: 18, life: 1.4 });
  },
  cancelled: () => toast('Cancelled', 'Took too long. Your change has been kept.', 'oops'),
  shake() { wobble = 1; hit(0.5); pad.rumble('hit'); toast.once('shake', 'Shake!', 'Three in a row is a tilt.'); },
  tilt() { music.muffle(2.4); wobble = 1; toast('Tilt', 'The flippers have gone to lunch.', 'oops'); },
  sold({ bonus, sale, ball, others }) {
    // paid, the first can of a multipack out is the sale; without a word the others just seem to vanish
    wow('Sold!', `${sale.name} · +${bonus}${others ? ` · the other ${others > 1 ? 'two go' : 'one goes'} back on the shelf` : ''}`);
    boom(at(ball), 1);
    slowDown(0.3, 0.6);
    fireworks = 4;
    dusk = Math.min(1, dusk + 0.2);
    pad.rumble('cheer');
  },
  tray(outcome) { fx.ring(at(round.faller), { size: 4, color: outcome === 'sold' ? '#7dffd4' : '#ff6a55' }); if (outcome === 'sold') fx.spark(at(round.faller), { count: 120, color: RAINBOW, speed: 11, up: 13, life: 1.8, size: 0.12, gravity: 9 }); hit(0.5); },
  unpaid() { toast('Not paid', round.cans ? `${round.cans} ${round.cans === 1 ? 'try' : 'tries'} left.` : 'That was the last one.', 'oops'); machine.say('NOT PAID', 'Exact change only.', '#ff8f7d', 1.9); hit(0.5); pad.rumble('hit'); },
  // each leg of the trip: into the dark of the tube, out of its light at the other end
  bonus(bonus) {
    arrive(bonus.kind);
    const tube = bonus.kind === 'tunnel';
    (tube ? tunnel : arena).show(bonus);
    veil(tube ? '#0b0a26' : '#fff6dd');
    if (!bonus.post) toast(bonus.name, bonus.hint, 'checkpoint');
    if (!tube) { const p = V(MOUTH.x, MOUTH.y, 0.3); fx.spark(p, { count: 60, color: ['#c08bff', '#fff'], speed: 6, up: 17 }); fx.ring(p, { size: 6, color: '#c08bff' }); }
  },
  levelOver: ({ points }) => { gained = points; },
  bonusOver() { arrive('table'); veil('#fff6dd'); const { hello, title: day, line } = chapter(round.sold); toast(day, `${line} +${gained.toLocaleString('en')}`, 'checkpoint'); machine.vendor.say(hello, 'happy', 3.4); fx.spark(V(LANE.mid, LANE.floor, 0.4), { count: 50, color: ['#c08bff', '#fff'], speed: 4, up: 14 }); fx.ring(V(LANE.mid, LANE.floor, 0.3), { size: 4, color: '#c08bff' }); },
  next() { cut = true; machine.vendor.say(chapter(round.sold).hello, 'smug', 3); veil('#0b0a26'); fx.ring(V(LANE.mid, LANE.floor, 0.3), { size: 4, color: '#c08bff' }); },
  tubeCoin({ row }) { fx.spark(cans[0].outer.position, { count: 6, color: RAINBOW[row % 5], speed: 6, up: 0, gravity: 0, life: 0.35 }); if (row % 10 === 0) fx.pop(_v.copy(cans[0].outer.position).multiplyScalar(0.3), `${row} in a row`, { size: 0.7, color: '#ffd76a' }); },
  through() { fx.lens(0.35); },
  bar() { hit(1, 0.25); fx.lens(1.2); fx.spark(cans[0].outer.position, { count: 40, color: ['#ff2f4f', '#fff'], speed: 10, gravity: 0 }); pad.rumble('hit'); },
  smash({ thing, points, ball }) { const p = V(thing.x, thing.y, 0.9); fx.spark(p, { count: 26, color: [thing.color, '#fff', '#dfe4ee'], speed: 12, up: 7, size: 0.13 }); fx.ring(p, { color: thing.color, size: 3 }); splash(ball, thing.color, 1.4); fx.pop(p.setY(2.6), `+${points}`, { size: 0.8 }); hit(0.2); },
  bossHit({ thing, points }) { const p = V(thing.x, thing.y, 3); fx.spark(p, { count: 60, color: ['#c9d3e6', '#ff3d6e', '#fff'], speed: 16, up: 8, size: 0.15 }); fx.ring(p, { size: 8, color: '#ff3d6e' }); fx.pop(p.setY(8.6), `+${points}`, { size: 1.4, color: '#ffd76a' }); fx.lens(0.8); hit(0.8); slowDown(0.08, 0.09); pad.rumble('hit'); },
  bossDown({ thing }) { wow('Discontinued', 'Diet Mnot has left the market.'); slowDown(0.2, 0.9); for (let i = 0; i < 4; i++) boom(V(thing.x + (Math.random() - 0.5) * 5, thing.y + (Math.random() - 0.5) * 4, 2 + 2 * i), 0.7); fireworks = 6; },
  cleared() { if (round.bonus.kind === 'stockroom') { wow('Sold in bulk!', 'The shelf is empty. +20000'); fireworks = 4; hit(1, 0.6); } },
  timeUp: () => toast('Closing time', 'Please leave the stockroom.'),
  perfect: () => wow('Every coin!', '+25000. Suspicious.'),
  over() {
    overFor = 0;
    const record = !watching && !bot && !perf && round.score > best;
    if (record) localStorage.setItem(BEST, String(best = round.score));
    $('finish').querySelector('.time').textContent = round.score.toLocaleString('en');
    $('finish').querySelector('.verdict').textContent = VERDICTS.findLast(([n]) => round.sold >= n)[1];
    const some = (n, one, many = `${one}s`) => `${n ?? 0} ${n === 1 ? one : many}`;
    $('sales').textContent = [`${round.sold} sold`, some(tally.rail, 'rail'), some(tally.jackpot, 'jackpot'), `${some(tally.refused, 'coin')} refused`].join(' · ');
    const ahead = round.score - (ghost?.score ?? 0);
    $('record').textContent = watching ? '' : ghost ? `${inPoints(Math.abs(ahead))} ${ahead < 0 ? 'short of' : 'ahead of'} ${replays.name}` : record ? 'A new best' : `Best ${inPoints(best)}`;
    $('hud').classList.add('partying');
    pop($('finish'));
    arrive('table');
    veil('#fff6dd');
    music.finish();
    party.start(music.beat * 60 / BPM);
    const p = V(DISC.x, DISC.y, 0.3);
    fx.spark(p, { count: 90, color: RAINBOW, speed: 8, up: 17, life: 1.4 }); fx.ring(p, { size: 8, color: '#c08bff' });
    sounds.play('wave');
  },
};
// on the display: which letters of a word are down. A finished word has news of its own.
function spell({ group }) {
  const row = round.field.targets.filter(t => t.group === group), down = row.filter(t => t.down).length;
  if (group === 'kick') machine.say('KICKER ARMED', 'One free save on that side.', '#22e0b8', 1.4);
  else if (down && down < row.length) machine.say(row.map(t => t.down ? t.letter : group === 'pin' ? '*' : '·').join(' '), { pin: 'CONTACTLESS: ENTER PIN' }[group] ?? '', { pin: '#8fd0ff' }[group] ?? '#ffb52e', 1.2);
}
function coinBurst(c, color) { fx.spark(at(c.ball), { count: 22, color, speed: 8, up: 5 }); fx.ring(at(c.ball), { color: '#ffd76a', size: 2.6 }); splash(c.ball, '#ffd76a', 1); }
function boom(p, power) { fx.spark(p, { count: 160, color: RAINBOW, speed: 22 * power, up: 10, size: 0.15, life: 1.3 }); for (const s of [4, 8, 13]) fx.ring(p, { size: s * power, color: RAINBOW[s % 5], life: 0.4 + s * 0.05 }); fx.lens(1.3); hit(1.1, 0.7); }
function bump(el) { el.classList.remove('bump'); void el.offsetWidth; el.classList.add('bump'); }
// what the party sets off, on the beat
const DISC = MAIN.discs[0], CLOSED = [['SOLD OUT', 'Dancing is free.'], ['NO REFUNDS', 'We checked.'], ['CLOSED', 'Please stop pressing.'], ['1 3 3 7', 'Do not tell anyone.']];
const PARTY = {
  beat(b) {
    machine.ripple(DISC.x, DISC.y, RAINBOW[b % 5], 1.1);
    if (b % 8 === 0) { const [big, small] = CLOSED[b / 8 % CLOSED.length]; machine.say(big, small, RAINBOW[b / 8 % 5], 3.2); }
  },
  stomp() { const p = V(DISC.x, DISC.y - 1.1, 0.12); fx.ring(p, { size: 9, color: '#ffd76a' }); fx.spark(p, { count: 60, color: ['#ffd76a', '#fff'], speed: 12, up: 5 }); hit(0.35); },
  finale() { for (const x of [-4, 4]) fx.spark(V(DISC.x + x, DISC.y, 0.5), { count: 80, color: RAINBOW, speed: 5, up: 15, life: 2.2, size: 0.12, gravity: 8 }); fireworks = Math.max(fireworks, 1.6); },
};
const RETURNS = [['Returned', 'Vendor would like a word with the customer.'], ['Returned', 'Reason given: it was looking at me.'], ['Returned', 'Reason given: arms and legs.'],
  ['Returned', 'The customer changed their mind. Vendor helped.'], ['Returned', 'Expected a drink. Got opinions.']];
let gained = 0, shade = 0;
// over the whole screen for a moment: the dark of the post, or the light at its end
function veil(color, much = 1) { $('veil').style.background = color; shade = Math.max(shade, much); }
function arrive(where) {
  fx.clear();
  for (const c of cans) c.hide();
  place.position.copy(PLACES[where]);
  house.updateMatrixWorld(true);
  cut = true;
}
let analytics = () => {};                          // its Plausible goals (analytics.js), once there's a title
let muted = false;                                 // on the way to another moment of a watched round
const round = new Round((name, data) => { tally[name] = (tally[name] ?? 0) + 1; if (muted) return; analytics(name); cue(name, data); EVENTS[name]?.(data); wire(name, data); const line = says(name, { round, ...(typeof data === 'object' ? data : {}) }); if (line && !round.bonus) machine.vendor.say(...line); });
// what was hit sends a signal down the floor's copper to the big coin
function wire(name, { thing, rail } = {}) {
  const { signal } = machine.floor, colors = ['#22e0b8', '#ff4f8b', '#ffb52e'];
  if (name === 'bumper') signal('bumper', 0, thing.color);
  else if (name === 'sling') signal('sling', thing.sling ?? 0, '#ff3d6e');
  else if (name === 'ride' && ['coil', 'loop', 'scenic'].includes(thing.id)) { const n = ['coil', 'loop', 'scenic'].indexOf(thing.id); signal('rail', n, colors[n]); }
  else if (name === 'target') { const row = round.field.targets.filter(t => t.group === thing.group); if (thing.group === 'mnot') signal('mnot', 0, '#ffb52e'); else if (thing.group === 'pin') signal('pin', row.indexOf(thing), '#8fd0ff'); else if (thing.group === 'kick') signal('kick', thing.side, '#22e0b8'); }
}
const scores = createScores({ round, route: () => routeFingerprint(), manual: manual || params.has('bonus'), again, level, watching });
function forget() { for (const name in tally) delete tally[name]; }
function again() {
  if (watching) return;
  pause(false);
  round.reset();
  scores.reset();
  forget();
  tidy();
}
// the page as it is at the start of a round
function tidy() {
  party.stop();
  $('hud').classList.remove('partying');
  fx.clear();
  for (const c of cans) c.hide();
  for (let i = 0; i < holding.length; i++) holding[i].clear();
  Object.assign($('finish'), { hidden: true });
  arrive('table');
  slow = shade = 0;
  dusk = 0.45;
  cut = true;
}

let hudKey = '';
function hud(dt) {
  shownScore = round.score < shownScore ? round.score : Math.min(round.score, shownScore + Math.ceil((round.score - shownScore) * Math.min(1, 9 * dt)));
  const total = shownScore + (round.bonus?.points ?? 0), { bonus } = round;
  $('score').textContent = total.toLocaleString('en');
  const left = Math.ceil(round.hatch), meter = round.rush > 0 ? round.rush / CAFFEINE.lasts : round.caffeine / CAFFEINE.full;
  $('caffeine').firstElementChild.style.width = `${Math.min(100, meter * 100)}%`;
  const rival = ghost && ghost.t > 0 ? ghost.score : null;
  const key = [round.cans, rival, best < total ? total : best, round.mult, round.rush > 0, round.due, left, bonus?.kind, bonus && Math.ceil(bonus.left * 40), bonus?.points, bonus?.hp, round.state].join();
  if (key === hudKey) return;
  hudKey = key;
  $('cans').textContent = '●'.repeat(round.cans) + '○'.repeat(CANS - round.cans);
  $('best-line').firstChild.data = racing && replays.ready ? `${replays.name} ` : 'best ';
  $('best').textContent = inPoints(racing && replays.ready ? rival ?? 0 : watching ? total : Math.max(best, total));
  $('mult').textContent = `×${round.mult}`;
  $('mult').classList.toggle('off', round.mult < 2 || !!bonus);
  $('caffeine').classList.toggle('rush', round.rush > 0);
  $('help').classList.toggle('known', round.state !== 'lane' || round.sold > 0 || round.cans < CANS);   // Vendor's mouth is right behind it
  $('side').style.visibility = bonus ? 'hidden' : '';
  const price = $('price'), [big, small] = [price.querySelector('b'), price.querySelector('span')];
  price.classList.toggle('open', round.open && !bonus);
  price.classList.toggle('hurry', round.open && !bonus && left <= 5);
  if (bonus) {
    big.textContent = `+${bonus.points.toLocaleString('en')}`;
    small.textContent = bonus.kind === 'boss' ? `${'■'.repeat(bonus.hp)}${'□'.repeat(bonus.most - bonus.hp)}` : bonus.kind === 'stockroom' ? `${bonus.cans} cans · ${Math.ceil(bonus.left * bonus.seconds)} s` : `${bonus.post ? `to ${bonus.post.toLowerCase()} · ` : ''}${Math.ceil(bonus.left * bonus.length)} m`;
  } else if (round.state === 'tray') { big.textContent = round.outcome === 'sold' ? 'Sold!' : 'Not paid'; small.textContent = round.outcome === 'sold' ? 'please collect your can' : 'exact change only'; }
  else if (round.open) { big.textContent = `PAID · ${left}`; small.textContent = 'drop out, or stay for tips'; } else { big.textContent = euro(round.due); small.textContent = round.paid ? `to pay, of ${euro(round.price)}` : 'exact change only'; }
}

// ------------------------------------------------------------------ the controls

const SIDES = { KeyA: 0, ArrowLeft: 0, ShiftLeft: 0, KeyD: 1, ArrowRight: 1, ShiftRight: 1 };
const PRESS = new Set(['Space', 'ArrowDown', 'KeyS']);
const holding = [new Set(), new Set()];            // what holds each flipper up: keys, fingers, the controller
function hold(side, what, on) {
  if (on === holding[side].has(what)) return;
  if (on) holding[side].add(what); else holding[side].delete(what);
  round.flip(side, holding[side].size > 0);
  if (on && round.held[side]) machine.floor.signal('flip', side, '#ff7db0', 1.4);
}
function letGo() {
  if (watching) return;
  for (const side of [0, 1]) { holding[side].clear(); round.flip(side, false); }
  fingers.clear();
  round.release();
}
// Whether Enter, Space, a tap or A starts a new round: not while the name card is on its way or up. The last shake of a
// round comes right after it too, and would throw its score away. R and Y are meant, so they always do.
const ended = () => round.state === 'over' && overFor > 0.7 && !scores.waiting && !scores.asking;
addEventListener('keydown', e => {
  if (title.visible || watching || e.ctrlKey || e.metaKey || e.altKey || e.target.closest?.('input, textarea')) return;
  if (scores.asking && !['KeyR', 'KeyM'].includes(e.code)) return;             // Enter and Space are the card's
  if (e.code in SIDES || PRESS.has(e.code)) e.preventDefault();
  // to Windows both Shifts are one key, so the second one comes in as a repeat of the first
  if (e.repeat && !(e.code in SIDES && !holding[SIDES[e.code]].has(e.code))) return;
  if (e.code === 'KeyM') $('sound').click();
  else if (e.code === 'KeyP') pause(!paused);
  else if (e.code === 'KeyR' || (ended() && ['Enter', 'Space'].includes(e.code))) again();
  else if (paused) { if (['Enter', 'Space'].includes(e.code)) pause(false); }
  else if (e.code in SIDES) hold(SIDES[e.code], e.code, true);
  else if (PRESS.has(e.code)) round.press();
});
// Not every release is reported. Windows, with both Shifts down, only tells of the last one let go of; macOS of no key at
// all while Cmd is down. Without this a flipper would stay up until its key was pressed again.
addEventListener('keyup', e => {
  if (e.key === 'Meta' || e.code.startsWith('Meta')) letGo();
  else if (e.code.startsWith('Shift') && !e.shiftKey) for (const side of [0, 1]) hold(side, side ? 'ShiftRight' : 'ShiftLeft', false);
  else if (e.code in SIDES) hold(SIDES[e.code], e.code, false);
  else if (PRESS.has(e.code) && !watching) round.release();
});
// away from the page the keys don't get here, so the table waits too
function away() { letGo(); if (!manual && !bot && round.state !== 'lane') pause(true); }
addEventListener('blur', away);
document.addEventListener('visibilitychange', () => { if (document.hidden) away(); });
renderer.domElement.addEventListener('contextmenu', e => e.preventDefault());   // on macOS its menu swallows the release
// a finger or the mouse: in the lane it presses the spiral, in play each half of the screen is a flipper
const fingers = new Map();
renderer.domElement.addEventListener('pointerdown', e => {
  if (title.visible || watching) return;
  if (round.state === 'over') { if (ended()) again(); return; }
  if (round.state === 'lane') { fingers.set(e.pointerId, 'press'); round.press(); return; }
  const side = e.clientX < innerWidth / 2 ? 0 : 1;
  fingers.set(e.pointerId, side);
  hold(side, e.pointerId, true);
});
for (const type of ['pointerup', 'pointercancel']) {
  addEventListener(type, e => {
    const what = fingers.get(e.pointerId);
    fingers.delete(e.pointerId);
    if (what === 'press') round.release();
    else if (what !== undefined) hold(what, e.pointerId, false);
  });
}
$('shake').addEventListener('pointerdown', () => { if (round.state === 'play') round.press(); });
$('finish').addEventListener('click', () => { if (ended()) again(); });

// The pause: the round stands still between two of its ticks, so its recording, its score and a ghost never notice
const tape = new Tape($('tape'), renderer.domElement);
let paused = false;
function pause(on) {
  if (on === paused || (on && (watching || title.visible || round.state === 'over'))) return;
  if (on) letGo();
  paused = on;
  document.body.classList.toggle('paused', on);
  $('pause').setAttribute('aria-pressed', on);
  cue(on ? 'pause' : 'play');
  music.wind(on ? 0 : 1, on ? 0.9 : 0.45);
  if (!on) { tape.play(); slowDown(0.35, 0.6); return; }
  const s = Math.floor(round.time);
  $('tape').querySelector('time').textContent = [s / 3600, s / 60 % 60, s % 60].map(n => String(Math.floor(n)).padStart(2, '0')).join(':');
  render();
  tape.stop();
}
$('pause').addEventListener('click', () => { $('pause').blur(); pause(!paused); });
$('tape').addEventListener('click', () => pause(false));

const pad = new GamepadInput();
const padMenu = new PadMenu(pad, { sounds,
  controls: [['lb', 'left flipper'], ['rb', 'right flipper'], ['a', 'hold to launch, press to shake'],
    ['x', 'pause'], ['y', 'start again'], ['view', 'sound on or off'], ['menu', 'this card']],
  help: [['lb', 'left'], ['rb', 'right'], ['a', 'launch, shake'], ['menu', 'more']] });
let padPress = false;
function readPad(dt) {
  pad.poll();
  const here = pad.connected && !padMenu.update(dt) && !title.visible && !watching, mine = here && !paused;
  if (here && (pad.fresh.has(BUTTON.x) || (paused && pad.fresh.has(BUTTON.a)))) { pause(!paused); return; }
  if (here && paused && pad.fresh.has(BUTTON.y)) { again(); return; }
  hold(0, 'pad', mine && (pad.down(BUTTON.lb) || pad.value(BUTTON.lt) > 0.2 || pad.down(BUTTON.left)));
  hold(1, 'pad', mine && (pad.down(BUTTON.rb) || pad.value(BUTTON.rt) > 0.2 || pad.down(BUTTON.right)));
  // only a new press counts: the one that closed the title is still down when the round begins
  const down = mine && pad.down(BUTTON.a);
  if (down && pad.fresh.has(BUTTON.a)) { padPress = true; if (ended()) again(); else round.press(); }
  if (!down && padPress) { padPress = false; round.release(); }
  if (!mine) return;
  if (pad.fresh.has(BUTTON.view)) $('sound').click();
  if (pad.fresh.has(BUTTON.y)) again();
}

// ------------------------------------------------------------------ the cameras

// Everything in the machine's space; `seat` eases after the shot that's wanted. cut: jump there at once.
const seat = { pos: new THREE.Vector3(0, 18, 12), look: new THREE.Vector3(0, 0, -12), fov: 50, roll: 0 }, want = { pos: new THREE.Vector3(), look: new THREE.Vector3() };
const follow = { look: new THREE.Vector3(), fov: 50 };
// A long rail's own line, smoothed over 16 m each way: a loop or a corkscrew all but disappears in it
const glides = new Map(RAILS.filter(r => r.length > 30).map(r => {
  const P = machine.rails.get(r.id).points, reach = Math.round(16 / r.length * P.length);
  return [r.id, P.map((_, i) => {
    const sum = new THREE.Vector3();
    let all = 0;
    for (let k = -reach; k <= reach; k += 2) { const w = 1 + Math.cos(Math.PI * k / reach); sum.addScaledVector(P[clamp(i + k, 0, P.length - 1)], w); all += w; }
    return sum.divideScalar(all);
  })];
}));
const glide = new THREE.Vector3();
let cut = true, chase = 0, loft = 0, focusY = 8, focusX = 0;
function placeCamera(dt) {
  const { bonus } = round, tall = Math.max(0, 1.25 - camera.aspect), b = lead();
  let fov = 54 + 9 * Math.min(1, tall), roll = 0, ease = 5;
  if (bonus?.kind === 'tunnel') {
    const a = bonus.angle;
    want.pos.set(Math.sin(a) * 1.3, -Math.cos(a) * 1.3 + 0.5, 8.6 + 3 * tall);
    want.look.set(Math.sin(a) * 0.9, -Math.cos(a) * 0.9, -20);
    fov = 66 + (bonus.speed - 24) * 0.55;
    roll = clamp(a, -2.6, 2.6) * 0.32;
    ease = 7;
  } else if (bonus) {
    want.pos.set((b?.x ?? 0) * 0.12, 13.5 + 7 * tall, 7.5 + 7 * tall);
    want.look.set((b?.x ?? 0) * 0.12, bonus.kind === 'boss' ? 1.6 : 0, -10.5);
  } else if (party.on) {
    // low in front of the coin, swaying past it; the dancers in the upper half, over the finish card
    const sway = 0.34 * Math.sin(time * 0.28), far = 7.4 + 10.5 * tall;
    want.pos.set(DISC.x + far * Math.sin(sway), 3 + 1.5 * tall + 0.4 * Math.sin(time * 0.2), -DISC.y + far * Math.cos(sway));
    want.look.set(DISC.x, -0.45 - 1.2 * tall, -DISC.y);
    fov = 50;
  } else {
    // behind the flippers, going up the table with the lowest ball in play (all of them count, the nearest most)
    const inPlay = round.field.balls.filter(o => !o.wait && !(o.rail && round.multiball));
    const y = inPlay.length ? Math.min(...inPlay.map(o => o.rail ? Math.max(o.y, 18) : o.y)) : 8, x = inPlay[0]?.x ?? MID;
    focusY = damp(focusY, clamp(y, 5, 40), 3.2, dt);
    focusX = damp(focusX, clamp(x, -11, 11), 3, dt);
    const k = smoothstep(focusY, 12, 41);
    want.pos.set(MID * 0.6 + focusX * 0.34, 15.6 + 2.4 * k + 8 * tall, 8.5 - 25.2 * k + 6 * tall);
    want.look.set(MID * 0.6 + focusX * 0.4, 0.4 + 3 * k, -6.7 - 25.6 * k - 3.5 * tall);
    // upstairs is a small table of its own: go and stand in front of it, as long as nothing is in play below
    loft = damp(loft, round.state === 'play' && inPlay.length && inPlay.every(o => !o.rail && o.layer === 'mezz') ? 1 : 0, 3, dt);
    want.pos.lerp(_v.set(MID + focusX * 0.15, 17.5 + 3 * tall, -21.5 + 4 * tall), loft);
    want.look.lerp(_v.set(MID + focusX * 0.15, 5, -38.4), loft);
    if (round.state === 'lane') { want.pos.x += 1.2 + 6 * tall; want.look.x += 1 + 6 * tall; }   // a phone is too narrow for the whole width
    if (['tray', 'over'].includes(round.state)) {
      want.pos.set(MID, 4.6 + 2 * tall, 14 + 5 * tall); want.look.set(MID, -1.2, -1); ease = 4;
      if (round.trap) { want.pos.set(MID, 5.5, 6.5); want.look.set(MID, -7, 2.3); ease = round.wait < 0.5 ? 9 : 5; }   // after it, down the hole
    }
    // along with a can on a long rail: closer by, but still looking up the table, and never turning with the rail. It
    // follows the rail's smoothed line, so Mnot goes round inside the picture instead of the picture round Mnot.
    const rail = !round.multiball && b?.rail && !b.wait && machine.rails.get(b.rail.id), share = rail ? b.s / b.rail.length : 0;
    const line = rail && glides.get(b.rail.id), on = line && share > 0.06 && share < 0.86;
    chase = damp(chase, on ? 1 : 0, 2.4, dt);
    if (on) glide.copy(line[Math.round(share * (line.length - 1))]);
    if (chase > 0.01) {
      const near = 0.8 * smoothstep(chase, 0, 1);
      want.pos.lerp(_v.set(lerp(glide.x, MID, 0.12), glide.y + 9.5 + 3 * tall, glide.z + 13 + 5 * tall), near);
      want.look.lerp(on ? _v.lerpVectors(glide, rail.at(share).p, 0.3) : _v.copy(glide), near);
      ease = lerp(5, 3.4, near);
    }
  }
  const k = cut ? 1 : 1 - Math.exp(-ease * dt);
  seat.pos.lerp(want.pos, k);
  seat.look.lerp(want.look, k);
  seat.fov += (fov - seat.fov) * k;
  seat.roll += (roll - seat.roll) * k;
  cut = false;
  camera.position.copy(world(_v.copy(seat.pos)));
  camera.up.set(0, 1, 0);
  world(follow.look.copy(seat.look));
  follow.fov = seat.fov;
  camera.lookAt(follow.look);
  if (!title.visible) title.lens(seat.fov);
  const j = 0.32 * jolt * jolt;
  if (j > 0.001 && !title.visible) { camera.position.x += j * Math.sin(time * 71); camera.position.y += j * Math.sin(time * 83 + 1); }
  camera.rotateZ(seat.roll + 0.05 * j * Math.sin(time * 63));
}

const title = new Title({ camera, dom: renderer.domElement, follow, world, spot: V(LANE.mid, LANE.floor, 0) });
title.act = () => { const t = title.time % 11; return t > 2.5 && t < 4.3 ? 'PushGlasses' : t > 7 && t < 9.4 ? 'Wave' : 'Idle'; };
title.on('start', () => { machine.vendor.say(chapter(0).hello, 'smug', 4); toast('Exact change', 'Hold Space, or the screen. Let go in the purple.'); });

analytics = hookAnalytics({ title, manual: manual || watching });

// ------------------------------------------------------------------ watching a round, racing one

let replays = null, watch = null, ghost = null;
if (mode) {
  replays = new ReplayController({ mode, id: mode === 'invalid' ? '' : params.get(mode), scene, title,
    api: apiBase(location, 'change', level), fingerprint: routeFingerprint(), validate: validateReplay, createActor: actor, snap: () => {},
    done: () => round.state === 'over', isRunActive: () => scores.recorder.recording,
    words: { ready: 'Launch when you’re ready.', racing: 'Racing the ghost.', finished: () => 'Sold out.', result: inPoints,
      leave: 'Leave this round? Your current round will be lost.' } });
  if (racing) {                                    // no race before the ghost has loaded and been checked
    const start = title.start.bind(title);
    title.start = (how = 'key') => { if (replays.ready) start(how); else replays.status.textContent = 'Wait for the ghost to load before starting.'; };
  }
}
async function actor({ replay, ghost: race }) {
  if (race) return ghost = new Ghost({ replay, Round, mnot: await loadMnot(), parent: place, rails: machine.rails });
  return watch = new Watcher({ replay, round, root: mnot.root, mute(on) { muted = on; if (on) forget(); }, jumped() {
    tidy();
    dusk = Math.min(1, 0.45 + 0.2 * round.sold);
    toast.left = 0;
    shownScore = round.score;
    if (round.bonus) { arrive(round.bonus.kind); (round.bonus.kind === 'tunnel' ? tunnel : arena).show(round.bonus); }
    if (round.state === 'over') EVENTS.over();
  } });
}

// ------------------------------------------------------------------ the loop

// How far the picture has gone into the dark (falling into the post) or into the light at the tube's end, 0..1
function leaving() {
  const { bonus } = round, near = seconds => smoothstep(0.38 - seconds, 0, 0.34);
  if (bonus?.kind === 'tunnel') { const k = near((bonus.length - bonus.s) / bonus.speed); if (k > 0) veil('#fff6dd', k); return k; }
  const k = bonus?.over ? near(bonus.over) : round.trap ? near(round.wait) : 0;
  if (k > 0) veil('#0b0a26', k);
  return k;
}

const LIT = ['#ff4f8b', '#22e0b8', '#ffb52e', '#4aa8f0'];
function step(real) {
  if (!(real > 0)) return;
  tape.update(real);
  if (paused) { readPad(real); return; }
  time += real;
  overFor += real;
  shaderTime.value = time;
  slow = Math.max(0, slow - real);
  if (watching) replays.update(real);
  // a watched round goes as fast as its controls say, and stands still with them
  const dt = !watching ? real * (slow > 0 ? slowTo : 1) : watch && (round.state !== 'over' || watch.t < watch.duration) ? watch.step() : real;
  readPad(real);
  const onTitle = title.update(real), b = music.update(real);
  if (bot) autopilot(round);
  if (!onTitle && !watching) { round.step(dt); scores.update(); }
  if (racing) replays.update(real, { gameTime: scores.recorder.seconds, titleVisible: onTitle });
  shade = Math.max(shade * Math.exp(-5 * real), leaving());
  neonTime.value += dt;
  neonBeat.value = mood.beat.value = Math.exp(-5 * (((b % 1) + 1) % 1));
  const { bonus } = round, boss = bonus?.kind === 'boss';   // on the roof, with the machine lit up below
  music.level = party.on ? 3 : onTitle || round.state === 'lane' ? round.state === 'lane' && round.sold ? 1 : 0
    : boss || round.rush > 0 || round.multiball ? 3 : bonus || round.open || round.combo > 1 ? 2 : 1;
  machine.root.visible = !bonus || boss;
  tunnel.root.visible = bonus?.kind === 'tunnel';
  arena.root.visible = !!bonus && !tunnel.root.visible;
  mood.sky.visible = !bonus || boss;
  if (party.on) { for (const name of party.update(real, b * 60 / BPM)) PARTY[name](party.beat); party.perform(round.field); }
  if (machine.root.visible) machine.update(round, dt, party.on);
  if (bonus) (tunnel.root.visible ? tunnel : arena).update(bonus, dt);
  poseCans(dt);
  ghost?.update(dt, !bonus && !party.on && !onTitle);
  if (bonus?.boss && bonus.anger > 0.5 && Math.random() < 12 * dt) fx.spark(V(bonus.boss.x, bonus.boss.y, 7), { count: 3, color: ['#ff6a55', '#ffb52e'], speed: 3, up: 6, gravity: -2 });
  // the machine leaks light when it's excited
  if (!bonus && (round.rush > 0 || round.open) && Math.random() < 26 * dt) fx.spark(V((Math.random() < 0.5 ? -1 : 1) * (SIDE + 0.2), Math.random() * 35, 1.6), { count: 1, color: LIT[Math.floor(Math.random() * 4)], speed: 1, up: 9, life: 1.2, gravity: 6 });
  if (fireworks > 0 && (!bonus || boss)) {
    fireworks -= dt;
    if (Math.random() < 3.6 * dt) { const p = V((Math.random() - 0.5) * 90, 70 + Math.random() * 30, 14 + Math.random() * 26); fx.firework(p); }
  }
  mood.set(damp(Math.max(0, mood.value), bonus ? 1 : dusk, 1.2, real), bonus ? 0.9 : 0);
  wobble = Math.max(0, wobble - 2.5 * real);
  house.rotation.z = 0.02 * wobble * Math.sin(time * 48);
  house.updateMatrixWorld();
  jolt *= Math.exp(-5.5 * real);
  flash *= Math.exp(-7 * real);
  $('flash').style.opacity = flash > 0.02 ? (flash * 0.4).toFixed(2) : 0;
  $('veil').style.opacity = shade > 0.02 ? Math.min(1, shade).toFixed(2) : 0;
  placeCamera(real);
  title.place(real);
  fx.update(dt, real);
  stage.aimSun(world(_v.set(0, 0, bonus ? -ARENA.back / 2 : clamp(-focusY - 4, -34, -10))).clone());
  scenery.update(camera, time);
  mood.update(camera);
  toast.update(real);
  hud(real);
  $('again-line').style.visibility = ended() ? '' : 'hidden';
}

if (params.has('bonus')) { const n = Number(params.get('bonus')); round.sold = n + 1; round.openBonus(n); }
if (!manual && !watching && !params.has('bonus')) title.show();
mood.set(dusk);
step(1 / 60);
warmUp(scene, render);
fx.pass.enabled = true;
render();
fx.pass.enabled = false;
render();
startLoop({ manual, post, step, render: () => { if (!paused) render(); } });
replays?.load();
if (!mode && !manual && params.has('hall')) scores.board?.openHall();        // back from a replay (controller.js)
expose('change', { THREE, renderer, scene, camera, post, stage, round, cans, mnot, machine, arena, tunnel, fx, mood, music, sounds, title, again, pause, get paused() { return paused; }, pad, padMenu, RAILS, scores, level,
  get replays() { return replays; }, get watch() { return watch; }, get ghost() { return ghost; },
  autopilot(on = true) { bot = on; if (on) scores.off('the bot is playing'); else letGo(); } }, { step, render });
if (perf) import('./perf.js').then(m => m.probe(window.change));

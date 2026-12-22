// Exact Change's side of the perf probe (peak/kit/perf.js), for change.html?perf: main.js loads it instead of starting
// the game. As in the other games, the probe puts the round at a handful of spots and watches each a few seconds: Mnot
// on the spiral with the whole table lit, a multipack loose on the table, the post (the tube round the machine), the
// boss on the roof and the finish party. Here are those spots, what's in the scene and the thank-you card's words;
// under the card the party goes on.
import { probe as measure } from '../kit/perf.js';

export function probe(change) {
  const spots = [['the spiral', start], ['a multipack', multipack], ['the post', post], ['the roof', roof], ['the party', party]]
    .map(([label, go]) => ({ label, go: () => go(change) }));
  return measure(change, { name: 'Exact Change', what: 'the vending machine', board: 'change', spots,
    things: () => things(change), frame: dt => change.step(dt, dt), settle: () => start(change),
    card: {
      pictures: 'a soda can lost in a vending machine', way: 'round', wobble: 'Mnot on the spiral, waiting to be bought',
      play: 'Play Exact Change',
      jokes: [
        'The machine was plugged in, timed and unplugged again. It kept the change.',
        'Every neon tube was lit, every frame. The mountain has asked about the electricity bill.',
        'Mnot was dispensed five times to time this. All five were returned.',
        'Your computer has been approved. Please take your receipt. There is no receipt.',
      ],
      dance: () => dance(change), more: () => {},
    } });
}

// A fresh round, Mnot on the spiral
function start(change) {
  change.again();
  change.step(1);
}

// Three cans loose on the table; the flippers do their best, and nothing can be lost while it's watched
function multipack(change) {
  start(change);
  const { round } = change;
  Object.assign(round, { state: 'play', warranty: 60 });
  round.field.balls = [];
  for (const [x, vx] of [[-3, 6], [0, -4], [3, 5]]) round.field.add(x, 26, { vx, vy: 14 });
  change.autopilot(true);
  change.step(1, 1 / 60);
}

function post(change) {
  start(change);
  change.round.openBonus(0);
  change.step(1.5);
}

function roof(change) {
  start(change);
  const { round } = change;
  round.openBonus(2);                              // it's a ride away: the post first
  round.closeBonus();
  change.step(1.5);
}

function party(change) {
  start(change);
  const { round } = change;
  Object.assign(round, { state: 'over', cans: 0 });
  round.on('over');
  change.step(2);
}

// What's in the scene, by thing: Mnot, the machine, the bonus level, the rest of the scene's children by name
function things({ scene, cans, machine, tunnel, arena }) {
  const all = new Map(), add = (label, o) => { if (o.visible) (all.get(label) ?? all.set(label, []).get(label)).push(o); };
  for (const c of cans) add('Mnot', c.outer);
  add('the machine', machine.root);
  add('the post', tunnel.root);
  add('the bonus level', arena.root);
  for (const o of scene.children) {
    if (o.isLight || o === machine.root.parent || !(o.isMesh || o.isPoints || o.isLine || o.children.length)) continue;
    add(o.name || `a ${o.type}`, o);
  }
  return all;
}

// The party, for as long as the tab is open
function dance(change) {
  party(change);
  let last = 0;
  const frame = t => {
    const dt = last ? Math.min((t - last) / 1000, 0.05) : 0;
    last = t;
    if (dt > 0) change.step(dt, dt);
    requestAnimationFrame(frame);
  };
  requestAnimationFrame(frame);
}

// Table Flip's side of the perf probe (peak/kit/perf.js), for flip.html?perf: main.js loads it instead of starting
// the game. As in the other games, the probe puts the round at a handful of spots and watches each a few seconds, on
// the test bot's own round (autopilot.js), the same every run: the terrace set out in full, the terrace mid-round with
// tables and their clutter flying, the gate open with Mnot on the stairs, the rooftop full, and the end, where Mnot
// dances among the wreckage. Here are those spots, what's in the scene and the thank-you card's words; under the card,
// Mnot dances on, with confetti every few seconds.
import { probe as measure } from '../kit/perf.js';
import { confetti } from '../kit/party.js';

export function probe(flip) {
  const spots = [['the terrace', start], ['mid-round', () => played(flip, 9)], ['the stairs', () => stairs(flip)],
    ['the rooftop', () => roof(flip)], ['the end', () => end(flip)]].map(([label, go]) => ({ label, go: () => go(flip) }));
  return measure(flip, { name: 'Table Flip', what: 'the two terraces', board: 'flip', spots,
    things: () => things(flip), frame: dt => flip.step(dt, dt), settle: () => start(flip),
    card: {
      pictures: 'a soda can flipping conference tables', way: 'round', wobble: 'Mnot charging a flip',
      play: 'Play Table Flip',
      jokes: [
        'Mnot flipped the same 42 tables five times to time this. Facilities have been informed.',
        'Every mug, laptop and pizza in the hall was drawn, every frame, mid-air. Most of them landed.',
        'The meeting could have been an email. The numbers could not.',
        'Mnot cleared the terrace thirty times in a row, to be sure. Not obsessive: statistics.',
      ],
      dance: () => dance(flip), more: () => confetti(flip.bits, flip.game.pos, { count: 50 }),
    } });
}

// A fresh round, Mnot at the door.
function start(flip) {
  flip.autopilot(false);
  flip.restart();
  flip.step(1 / 60, 1 / 60);
}

// The bot's round, played until the clock says t (or a test says stop), then Mnot held still.
function played(flip, t, until = () => false) {
  start(flip);
  flip.autopilot(true);
  for (let i = 0; i < 60 * 120 && flip.game.time < t && !until(); i++) flip.step(1 / 30, 1 / 30);
  flip.autopilot(false);
}

function stairs(flip) {
  played(flip, Infinity, () => flip.game.unlocked);
  flip.game.pos.set(0, 1.2, -15);
  flip.step(1, 1 / 30);
}

function roof(flip) {
  played(flip, Infinity, () => flip.game.upstairs);
}

function end(flip) {
  played(flip, Infinity, () => flip.game.done);
  flip.step(2, 1 / 30);
}

// What's in the scene, by thing: Mnot, the tables, the rest of the scene's children by name.
function things({ scene, mnot, game }) {
  const all = new Map(), names = new Map([[mnot.root, 'Mnot'], ...game.tables.map(t => [t.mesh, 'the tables'])]);
  for (const o of scene.children) {
    if (!o.visible || o.isLight || !(o.isMesh || o.isPoints || o.isLine || o.children.length)) continue;
    const label = names.get(o) ?? (o.name || `a ${o.type}`);
    (all.get(label) ?? all.set(label, []).get(label)).push(o);
  }
  return all;
}

// Mnot dancing at the end for as long as the tab is open, with a burst of confetti every few seconds.
function dance(flip) {
  end(flip);
  confetti(flip.bits, flip.game.pos);
  let last = 0, next = 3;
  const frame = t => {
    const dt = last ? Math.min((t - last) / 1000, 0.05) : 0;
    last = t;
    if (dt > 0) {
      flip.step(dt, dt);
      if ((next -= dt) <= 0) {
        confetti(flip.bits, flip.game.pos, { count: 50 });
        next = 3 + 2 * Math.random();
      }
    }
    requestAnimationFrame(frame);
  };
  requestAnimationFrame(frame);
}

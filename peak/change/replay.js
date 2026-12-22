// Plays a recorded round (record.js) again, to the last bit: for the score server (server/change_check.mjs), for
// watching one and for a ghost (hall.js). No three.js, no browser: it runs in node too.
import { STEP } from './physics.js';
import { Round } from './round.js';
import { LONGEST, MOST, startOf } from './record.js';
import { EARLIER, TABLES } from './table.js';

const isInt = Number.isSafeInteger;
function invalid(message) { throw new Error(`Invalid replay: ${message}`); }

// Throws for anything that isn't a round this page can play: another version, other rules, a button that isn't one.
export function validateReplay(replay, fingerprint) {
  if (!replay || typeof replay !== 'object' || Array.isArray(replay)) invalid('expected an object');
  if (replay.v !== 1) invalid(`unsupported version ${String(replay.v)} (expected v=1)`);
  if (typeof fingerprint !== 'string' || (replay.route !== fingerprint && !EARLIER.has(replay.route))) invalid('the rules have changed since this round');
  const { ticks, inputs } = replay;
  if (!isInt(ticks) || ticks < 1 || ticks > 2 * LONGEST) invalid('ticks out of range');
  if (!Array.isArray(inputs) || inputs.length < 1 || inputs.length > MOST + 1) invalid('inputs must be an array');
  let last = 0;
  for (const row of inputs) {
    if (!Array.isArray(row) || row.length !== 2 || !row.every(isInt)) invalid('an input is a tick and a button');
    const [tick, button] = row;
    if (tick < last || tick > ticks || button < 0 || button > 5) invalid('an input out of order or range');
    last = tick;
  }
  if (startOf(inputs) > ticks) invalid('nobody pressed the spiral');
  return replay;
}

// The buttons of a recorded round, pressed on `round` when their tick comes.
export function script(replay, round) {
  let next = 0;
  return (tick) => {
    for (; next < replay.inputs.length && replay.inputs[next][0] <= tick; next++) {
      const button = replay.inputs[next][1];
      if (button < 4) round.flip(button >> 1, button % 2 === 1);
      else if (button === 4) round.press();
      else round.release();
    }
  };
}

// The round up to a tick, from where it is; from the start when it's past it already.
export function playTo(round, replay, tick) {
  if (!round.script || tick < round.ticks) { round.tables = EARLIER.get(replay.route) ?? TABLES; round.reset(); round.script = script(replay, round); }
  while (round.ticks < tick && round.state !== 'over') round.tick(STEP);
}

// The whole of it: how it ended.
export function playAll(replay) {
  const round = new Round();
  playTo(round, replay, replay.ticks);
  return round;
}

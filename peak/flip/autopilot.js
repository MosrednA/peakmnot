// A test bot that plays a whole round through the same rules a player does (round.js): to the nearest standing
// table, grab it, flip it a moment after the gold opens, and up the stairs once the gate is open. main.js runs it
// (flip.autopilot(true)), and the checks run it headless (tools/check_flip.mjs, tools/flip_run.mjs).
import { roofZ } from './hall.js';

// Once a step, before the round's: move is the way it walks (filled in).
export function autopilot(game, move) {
  move.set(0, 0, 0);
  if (game.done) return;
  if (game.unlocked && !game.upstairs) {
    move.set(-game.pos.x, 0, roofZ - game.pos.z);
  } else if (game.held) {
    if (game.charge >= 0.66) game.release();
  } else if (game.target()) game.grab();
  else {
    let best = Infinity;
    for (const t of game.active) {
      const d = t.mesh.position.distanceToSquared(game.pos);
      if (!t.flight && d < best) { best = d; move.subVectors(t.mesh.position, game.pos).setY(0); }
    }
  }
}

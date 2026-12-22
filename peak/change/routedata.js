// The rules' fingerprint, for the score server (server/change.json) and the replays. A recorded round is only its
// buttons, so it plays out the same only with exactly the same rules: the fingerprint is a hash of the table's numbers
// and of a trial round the bot plays, a while on the table and a while in every bonus level. Any change to the rules
// comes out in it. So would a browser that counts differently: its rounds would then stay off the board, not be
// turned down. To refresh server/change.json after a change:
//   node tools/export_change.mjs
import { COINS, LOCKS, TABLES } from './table.js';
import { FEEL } from './physics.js';
import { Boss, Stockroom, TUBE, Tunnel } from './bonus.js';
import { CAFFEINE, CANS, HATCH, Round, SALES, SWEET, autopilot } from './round.js';

const LEVELS = [Tunnel, Stockroom, Boss];
const PART = 400;                                  // ticks at a time, so the picture keeps moving meanwhile

async function trial(round, ticks, pause) {
  const marks = [];
  for (let t = 0; t < ticks; t += 10) {
    autopilot(round);
    for (let i = 0; i < 10; i++) round.tick(1 / 600);
    if (t % PART) continue;
    const field = round.bonus?.field ?? round.field;
    marks.push([round.score, round.bonus?.points ?? 0, round.bonus?.s ?? 0, field.balls.map(b => [b.x, b.y, b.h])]);
    await pause();
  }
  return marks;
}

async function sha256(text) {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
  return [...new Uint8Array(digest)].map(b => b.toString(16).padStart(2, '0')).join('');
}

// pause(): a promise, awaited every so often; tables: these rules' own, or earlier ones
export async function routeFingerprint(pause = () => new Promise(done => setTimeout(done, 12)), tables = TABLES) {
  const make = () => new Round(undefined, undefined, tables), rounds = [await trial(make(), 36000, pause)];
  for (const i of LEVELS.keys()) {
    const round = make();
    round.sold = i + 1;
    round.openBonus(i);
    while (round.bonus.post) { round.bonus.done = true; round.closeBonus(); }
    rounds.push(await trial(round, 7200, pause));
  }
  return sha256(JSON.stringify({ v: 1, MAIN: tables.main, BONUS: tables.bonus, COINS, LOCKS, FEEL, TUBE, CAFFEINE, CANS, HATCH, SALES, SWEET, rounds }));
}

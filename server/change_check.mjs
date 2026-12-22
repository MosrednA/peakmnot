// Plays a recorded round of Exact Change again with the game's own rules and says how it ended, for server/change.py:
// the replay as JSON on stdin, { state, time, clock, falls, dents, ticks } as JSON on stdout.
import { clockOf, startOf } from '../peak/change/record.js';
import { playAll, validateReplay } from '../peak/change/replay.js';

let text = '';
for await (const part of process.stdin.setEncoding('utf8')) text += part;
const replay = JSON.parse(text);
validateReplay(replay, replay.route);
const { state, score, sold, jackpots, ticks } = playAll(replay);
process.stdout.write(JSON.stringify({ state, time: score, clock: clockOf(ticks - startOf(replay.inputs)), falls: sold, dents: jackpots, ticks }));

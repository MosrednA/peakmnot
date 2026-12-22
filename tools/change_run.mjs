// A whole round of Exact Change by the bot, recorded as the page records one, for the server's tests:
//   node tools/change_run.mjs [seed] [earlier]     (earlier: on the first of the earlier rules) prints { claim, splits, replay, route } as JSON
import { readFileSync } from 'node:fs';
import { Round, autopilot } from '../peak/change/round.js';
import { Recorder } from '../peak/change/record.js';
import { EARLIER, MAIN } from '../peak/change/table.js';

let seed = Number(process.argv[2] ?? 1);
const random = () => (seed = seed * 16807 % 2147483647) / 2147483647;
const route = JSON.parse(readFileSync(new URL('../server/change.json', import.meta.url), 'utf8'));
const [rules, table] = process.argv[3] === 'earlier' ? [...EARLIER][0] : [route.fingerprint, MAIN];
const round = new Round(undefined, undefined, table), recorder = new Recorder(round);
while (round.state !== 'over') {
  autopilot(round);
  if (random() < 0.004) round.press();             // a shake now and then
  round.step(0.004 + 0.03 * random());             // frames of all lengths
  recorder.update();
}
console.log(JSON.stringify({ route, claim: recorder.result(), splits: [], replay: recorder.data(rules) }));

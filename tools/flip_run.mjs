// Plays a round of Table Flip headless with its test bot (peak/flip/autopilot.js) and prints the recorded run
// (peak/flip/record.js) as the page would send it, with the claim: for the score server's tests and fixtures
// (server/test_flip.py, server/fixtures/flip/). Frames of 1/fps s, or of random lengths up to 1/20 s with --jitter.
// With --wander, Mnot first walks about at random for ten seconds, into the standing tables, before the bot plays.
//
//   node tools/flip_run.mjs [--fps 60] [--jitter seed] [--wander seed] > run.json
import { Scene, Vector3 } from 'three';
import { hall } from '../peak/flip/hall.js';
import { Round } from '../peak/flip/round.js';
import { Recorder } from '../peak/flip/record.js';
import { autopilot } from '../peak/flip/autopilot.js';
import { routeFingerprint } from '../peak/flip/routedata.js';

const arg = (name, value) => {
  const i = process.argv.indexOf(name);
  return i < 0 ? value : Number(process.argv[i + 1]);
};
const fps = arg('--fps', 60), jitter = arg('--jitter', 0), wander = arg('--wander', 0);
let seed = jitter || wander;
const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;

const scene = new Scene();
const game = new Round(hall(scene), () => {}, hall(scene, true));
const recorder = new Recorder(game);
game.log = (...a) => recorder.log(...a);
game.onTick = () => recorder.tick();
const move = new Vector3();
for (let frame = 0; !game.done && frame < 60 * 600; frame++) {
  if (wander && frame < 600) {
    if (frame % 40 === 0) move.set(random() * 2 - 1, 0, random() * 2 - 1).normalize();
  } else autopilot(game, move);
  game.step(jitter ? 0.004 + random() * 0.046 : 1 / fps, move);
}
const replay = recorder.data(await routeFingerprint(game));
const claim = { time: replay.samples.at(-1)[0], falls: game.flips, dents: game.chains };
const unlock = replay.events.find(e => e[1] === 'unlock');
console.log(JSON.stringify({ claim, splits: unlock ? [[1, unlock[0]]] : [], replay }));

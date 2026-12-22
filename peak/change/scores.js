// High scores for Exact Change, on the climb's run and board (peak/scores/scores.js, server/README.md). At the first
// press of the spiral the server hands out a run; after the last can the recorded buttons (record.js) go up, the
// server plays them again with the game's own rules (server/change.py) and says where the round ranks, and the player
// may put a name on it, the same player and name as in the other games. The card and the Hall of Fame are the climb's
// (leaderboard.js), in the machine's words: here the number is points, and more is better.
// ?manual (tests and bots) records but never talks to the server, unless ?scores is there too; nor does watching.
import { apiBase, createBoard, createQueue, createRun, playerName } from '../scores/scores.js';
import { Recorder } from './record.js';

const CARD_DELAY = 3600;                           // ms after the last can: the machine's own card has been read
export const points = n => n.toLocaleString('en');

export const WORDS = {
  title: 'Sold out', fall: 'sale', dent: 'jackpot', again: 'Play again', value: points, higher: true,
  checking: 'Counting your change…', carrying: 'Printing your receipt…', fetching: 'Fetching the best-selling cans…',
  pending: 'The machine counts it while you play on.',
  made: n => `${n} ${n === 1 ? 'can' : 'cans'} in the machine`, nobody: 'Nobody has sold out yet. Be the first can!',
  offline: 'The board is out of order just now. Your score still counts, in cash.',
  replays: true,                                   // the Hall of Fame's Race ghost and Watch run (hall.js)
  leave: 'Leave this round? Your current round will be lost.',
};
const RUN = { game: 'Exact Change', run: 'round', checkpoint: 'sale' };

// round: main.js's; route(): a promise of the rules' fingerprint (routedata.js); again(): the card's last button;
// level: the board's (kit/levels.js).
export function createScores({ round, route, manual = false, again, level = '', watching = false }) {
  const recorder = new Recorder(round);
  const asked = !manual || new URLSearchParams(location.search).has('scores');
  if (watching || !asked || !globalThis.crypto?.subtle) {
    return { recorder, board: null, status: 'off', waiting: false, asking: false, update() { recorder.update(); }, reset() { recorder.reset(); }, off() {} };
  }
  const base = apiBase(location, 'change', level), enqueue = createQueue(), fingerprint = route();
  let session = null, timer = 0, was = 'idle';
  // the card, when it's up: a run that goes off before the server has answered says so there
  const onOff = (run) => { if (run === session && board.view === 'result' && !run.verdict) board.offline(); };
  const board = createBoard({ base, run: () => session, words: WORDS, again, isRunActive: () => recorder.recording });

  function finish() {
    const run = session, result = recorder.result(), replay = recorder.data('');
    timer = setTimeout(() => {
      timer = 0;
      if (run !== session) return;
      board.showResult(result, playerName());
      if (run.status === 'off') board.offline();
      else if (run.verdict) board.verdict(run.verdict);
    }, CARD_DELAY);
    run.finish(result, async () => ({ ...replay, route: await fingerprint })).then((verdict) => {
      if (verdict && run === session && board.view === 'result') board.verdict(verdict);
    });
  }

  return {
    recorder,
    board,
    get status() { return session?.status ?? 'idle'; },
    // whether the card is still on its way: a new round now would leave this one without a name
    get waiting() { return timer > 0; },
    // whether the card is up, with its name field: a tap next to it is no new round
    get asking() { return board.view === 'result' && board.panel.classList.contains('open'); },
    // once a frame, after the round's step
    update() {
      recorder.update();
      const now = recorder.state;
      if (now === was) return;
      was = now;
      if (now === 'recording') session = createRun({ base, enqueue, route: fingerprint, clock: () => recorder.seconds, words: RUN, onOff });
      if (now === 'done') finish();
      if (now === 'full') session?.off('this round took too long for the board');
    },
    // a new round: the run on the server, if any, is left to expire
    reset() {
      clearTimeout(timer);
      timer = 0;
      recorder.reset();
      was = 'idle';
      session = null;
      if (this.asking) board.close();
    },
    off(why) { session?.off(why); },
  };
}

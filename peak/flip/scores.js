// High scores for Table Flip, on the climb's run and board (peak/scores/scores.js, server/README.md): when the clock
// starts, the server hands out a run; the gate opening is reported as it opens (the run's one split); when the last
// table goes over, the recorded round (record.js) goes up, the server checks it against the hall (server/flip.py)
// and says where it ranks, and the player may put a name on it, the same player and name as in the other games. The
// card and the Hall of Fame are the climb's (leaderboard.js), in the conference's words: the board ranks the time,
// then the tables Mnot flipped itself (fewer: the rest went over in chain reactions); the chains are shown.
// ?manual (tests and bots) records but never talks to the server, unless ?scores is there too; nor does watching a
// round (?replay=, playback.js). level: the board's (kit/levels.js).
import { apiBase, createBoard, createQueue, createRun, playerName } from '../scores/scores.js';
import { Recorder } from './record.js';

const CARD_DELAY = 2400;              // ms after the last table: the meeting's own card has been read, the dance begun
const ms = s => Math.round(s * 1000);

export const WORDS = {
  title: 'Meeting adjourned!', fall: 'flip', dent: 'chain', again: 'Flip again',
  checking: 'Checking the minutes…', carrying: 'Filing your round with facilities…',
  fetching: 'Fetching the fastest rounds…', made: n => `${n} ${n === 1 ? 'round' : 'rounds'} flipped`,
  nobody: 'No round flipped yet. Be the first to clear the hall!',
  offline: 'The board is out of reach just now. Your round still counts, at the conference.',
  replays: true,                    // the Hall of Fame's Race ghost and Watch run (playback.js)
  leave: 'Leave this round? Your current round will be lost.',
};

// What a recorded round adds up to: the clock when the last table went over, the flips and the chain reactions.
export function tally(recorder) {
  const { samples, events } = recorder;
  return { time: samples[samples.length - 1][0], falls: events.filter(e => e[1] === 'throw').length,
    dents: events.filter(e => e[1] === 'chain').length };
}

const RUN = { game: 'Table Flip', run: 'round', checkpoint: 'gate' };

// game: main.js's round; route: a promise of the route's fingerprint (routedata.js), asked for when a run starts;
// again(): the card's last button.
export function createScores({ game, route, manual = false, again, level = '', watching = false }) {
  const recorder = new Recorder(game);
  const asked = !manual || new URLSearchParams(location.search).has('scores');
  const live = !watching && asked && !!globalThis.crypto?.subtle;
  const off = { recorder, board: null, live: false, status: 'off', update() {}, reset() { recorder.reset(); } };
  if (!live) return off;
  const base = apiBase(location, 'flip', level);
  const enqueue = createQueue();
  let session = null, cardTimer = 0, fingerprint = null;
  // the card, when it's up: a run that goes off before the server has answered says so there
  const onOff = (run) => { if (run === session && board.view === 'result' && !run.verdict) board.offline(); };
  const board = createBoard({ base, run: () => session, words: WORDS, again, isRunActive: () => recorder.recording });

  // When the last table goes over (the tick of it, once the recorder has its last sample): send the round, show the
  // card.
  function finish() {
    const run = session, result = tally(recorder);
    if (!run) return;
    cardTimer = setTimeout(() => {
      if (run !== session) return;
      board.showResult(result, playerName());
      if (run.status === 'off') board.offline();
      else if (run.verdict) board.verdict(run.verdict);
    }, CARD_DELAY);
    run.finish(result, async () => recorder.data(await fingerprint)).then((verdict) => {
      if (verdict && run === session && board.view === 'result') board.verdict(verdict);
    });
  }

  let was = recorder.state, gate = false;
  return {
    recorder,
    board,
    live: true,
    get status() { return session?.status ?? 'idle'; },
    // once a frame, after the round's step: the clock started (a run), the gate opened, the end or too long
    update() {
      const now = recorder.state;
      if (now === 'recording' && !gate && game.unlocked) {
        gate = true;
        const open = recorder.events.find(e => e[1] === 'unlock');
        if (session && open) session.split(1, open[0]);
      }
      if (now === was) return;
      if (now === 'recording') {
        fingerprint ??= route();
        session = createRun({ base, enqueue, route: fingerprint, clock: () => game.time, words: RUN, onOff });
      }
      if (now === 'done') finish();
      if (now === 'full') session?.off('this round took too long for the board');
      was = now;
    },
    // a new round: the run on the server, if any, is left to expire
    reset() {
      clearTimeout(cardTimer);
      recorder.reset();
      was = recorder.state;
      gate = false;
      session = null;
      if (board.view === 'result') board.close();
    },
  };
}

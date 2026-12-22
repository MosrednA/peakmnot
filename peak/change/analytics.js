// Cookieless Plausible goals for real rounds, on the public site only (the kit's goals(), peak/kit/analytics.js): the
// title starts the game; the first sale, the first jackpot and the first round sold out count once a page. Every goal
// starts with "Exact Change: ", so the game's goals stay together in the dashboard (peak/README.md, "Analytics"). No
// names, player ids or scores. Local development, ?manual bots and a watched round stay out of the stats; a blocked
// tracker never interrupts a round.
import { goals } from '../kit/analytics.js';

const MOMENTS = { sold: 'Sale', jackpot: 'Jackpot', over: 'Finish' };          // the round's events (round.js)

/**
 * @param {{ title: { on: (name: 'start', fn: () => void) => void }, manual: boolean }} sources
 *   manual: a ?manual page or a watched round, which send nothing
 * @returns {(event: string) => void} what main.js calls with every event of the round
 */
export function hookAnalytics({ title, manual }) {
  const track = goals('Exact Change', { manual }), sent = new Set();
  if (!track) return () => {};
  const once = goal => { if (!sent.has(goal)) { sent.add(goal); track(goal); } };
  title.on('start', () => once('Start'));
  return event => { if (sent.has('Start') && Object.hasOwn(MOMENTS, event)) once(MOMENTS[event]); };
}

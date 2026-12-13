// Cookieless Plausible goals for real rounds, on the public site only (the kit's goals(), peak/kit/analytics.js): the
// title starts the game, the gate opening and the finish count once a page. Every goal starts with "Table Flip: ", so
// the game's goals stay together in the dashboard (peak/README.md, "Analytics"). No names, player ids, times or
// scores. Local development, ?manual bots and a watched round stay out of the stats; a blocked tracker never
// interrupts a round.
import { goals } from '../kit/analytics.js';

/**
 * @param {{ title: { on: (name: 'start', fn: () => void) => void }, manual: boolean }} sources
 *   manual: a ?manual page or a watched round, which send nothing
 * @returns {{ gate: () => void, finish: () => void }} what main.js calls when it happens: gate() as the terrace's last
 *   table goes over and the gate opens, finish() as the rooftop's last one does
 */
export function hookAnalytics({ title, manual }) {
  const track = goals('Table Flip', { manual });
  const none = () => {};
  if (!track) return { gate: none, finish: none };
  let started = false, gated = false, finished = false;

  title.on('start', () => {
    if (started) return;
    started = true;
    track('Start');
  });
  return {
    gate() {
      if (!started || gated) return;
      gated = true;
      track('Gate');
    },
    finish() {
      if (!started || finished) return;
      finished = true;
      track('Finish');
    },
  };
}

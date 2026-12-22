// node --test tools/check_change_analytics.mjs: Exact Change's goals (peak/change/analytics.js) and the tracker in its
// page's head. No network calls or live statistics.
import { strict as assert } from 'node:assert';
import { EventEmitter } from 'node:events';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { hookAnalytics } from '../peak/change/analytics.js';

function game({ host = 'peakmnot.mosredna.eu', manual = false, tracker } = {}) {
  const events = [], title = new EventEmitter();
  globalThis.location = { hostname: host };
  globalThis.window = { plausible: tracker ?? (name => events.push(name)) };
  return { title, tell: hookAnalytics({ title, manual }), events };
}

test('every goal counts once a page, and only after a start', () => {
  const { title, tell, events } = game();
  for (const event of ['sold', 'jackpot', 'over']) tell(event);
  assert.deepEqual(events, []);
  title.emit('start');
  title.emit('start');
  for (const event of ['bumper', 'coin', 'jackpot', 'sold', 'sold', 'over', 'jackpot', 'over', 'toString']) tell(event);
  assert.deepEqual(events, ['Exact Change: Start', 'Exact Change: Jackpot', 'Exact Change: Sale', 'Exact Change: Finish']);
});

test('localhost, staging and manual bots do not listen or send', () => {
  for (const options of [{ host: 'localhost' }, { host: '127.0.0.1' }, { host: 'staging.example' }, { manual: true }]) {
    const { title, tell, events } = game(options);
    assert.equal(title.listenerCount('start'), 0);
    tell('over');
    assert.deepEqual(events, []);
  }
});

test('a missing or throwing tracker cannot break the game', () => {
  let run = game();
  delete window.plausible;
  assert.doesNotThrow(() => { run.title.emit('start'); run.tell('over'); });
  run = game({ tracker: () => { throw new Error('blocked'); } });
  assert.doesNotThrow(() => { run.title.emit('start'); run.tell('over'); });
});

test('the page counts pageviews on the public site only, and not in ?manual', () => {
  const head = readFileSync(new URL('../change.html', import.meta.url), 'utf8').split('</head>')[0];
  assert.ok(head.includes('<script async src="https://stats.mosredna.eu/js/pa-2BZDJF6nKHv_ruimg75Ar.js"></script>'));
  const init = head.match(/plausible\.init\(\{ autoCapturePageviews: (.+) \}\);/)?.[1];
  assert.equal(init, "location.hostname === 'peakmnot.mosredna.eu' && !new URLSearchParams(location.search).has('manual')");
});

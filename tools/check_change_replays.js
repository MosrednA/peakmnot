// Run with Playwright's browser_run_code_unsafe(filename), while the dev server is running (5280, no score server).
// Exact Change's Hall of Fame: a whole round the bot plays in the page itself (a recorded round only plays on the rules
// it was made with) is served as the board's only run, then watched (to the end, and by jumps in time, back and
// forth) and raced: the same score each time, nothing sent, and a ghost that's on the table while both are.
async (page) => {
  const errors = [], posts = [], checks = [];
  const check = (name, pass, evidence) => checks.push({ name, pass, evidence });
  page.on('pageerror', e => errors.push(e.message));
  await page.route('https://stats.mosredna.eu/**', route => route.abort());
  let run = null;
  await page.route('**/api/change/**', route => {
    const { method, url } = { method: route.request().method(), url: route.request().url() };
    if (method !== 'GET') posts.push(`${method} ${url}`);
    const entry = run && { rank: 1, name: 'Bot Can', time: run.time, falls: run.falls, dents: run.dents };
    const json = url.includes('/replay/') ? { id: 'botbotbotbotbotb', name: 'Bot Can', ...run }
      : { entries: [{ ...entry, me: false, replayId: 'botbotbotbotbotb' }], total: 1 };
    return route.fulfill({ status: 200, json, headers: { 'Access-Control-Allow-Origin': '*' } });
  });
  const open = async (query) => {
    await page.goto(`http://127.0.0.1:5280/change.html?manual${query}`, { waitUntil: 'domcontentloaded' });
    await page.waitForFunction(() => !!window.change, null, { polling: 100, timeout: 60000 });
    await page.evaluate(() => { change.post.render = () => {}; });
  };
  const ready = () => page.waitForFunction(() => change.replays.ready || change.replays.error, null, { polling: 100, timeout: 30000 });

  await open('');
  run = await page.evaluate(async () => {
    const load = file => import(`/peak/change/${file}.js`);
    const [{ Round, autopilot }, { Recorder }, { routeFingerprint }] = await Promise.all(['round', 'record', 'routedata'].map(load));
    const round = new Round(), recorder = new Recorder(round);
    // frames of all lengths: at an even 60 a second the bot's timing is so exact that it can go round one rail for ever
    let seed = 11;
    const random = () => (seed = seed * 16807 % 2147483647) / 2147483647;
    while (round.state !== 'over') { autopilot(round); round.step(0.004 + 0.03 * random()); recorder.update(); }
    const { time, falls, dents } = recorder.result();
    return { time, falls, dents, replay: recorder.data(await routeFingerprint()) };
  });
  const best = await page.evaluate(() => localStorage.getItem('mnot.change.best.v2'));

  await open('&replay=botbotbotbotbotb');
  await ready();
  let r = await page.evaluate(() => {
    const { replays, round, watch } = change, seen = [];
    change.step(3);
    const playing = round.ticks;
    for (const share of [0.7, 0.2, 0.9, 0.5]) {
      replays.seek(watch.duration * share);
      change.step(1 / 60);
      seen.push(Math.abs(round.ticks - watch.start - watch.duration * share * 600) < 60);
    }
    replays.seek(watch.duration - 1);
    change.step(5);
    return { error: String(replays.error ?? ''), playing, seen, state: round.state, score: round.score,
      card: document.querySelector('#finish .time').textContent, chip: document.querySelector('.replay-chip').textContent };
  });
  const points = run.time.toLocaleString('en');
  check('a watched round plays, jumps anywhere and ends on the recorded score', !r.error && r.playing > 1200
    && r.seen.every(Boolean) && r.state === 'over' && r.score === run.time && r.card === points && r.chip.includes(points), r);
  check('watching leaves the best score alone', await page.evaluate(() => localStorage.getItem('mnot.change.best.v2')) === best);

  await open('&ghost=botbotbotbotbotb');
  await ready();
  r = await page.evaluate(() => {
    const { round, ghost } = change, before = ghost.can.outer.visible;
    change.step(0.5);
    const waits = ghost.t;
    round.press();
    change.step(0.5);
    round.release();
    let shown = 0;
    for (let i = 0; i < 40; i++) { change.step(0.1); shown += ghost.can.outer.visible; }
    const at = { t: ghost.t, mine: change.scores.recorder.seconds, ticks: ghost.round.ticks - ghost.start };
    ghost.seek(1e6);
    return { before, waits, shown, at, end: ghost.score, hud: document.getElementById('best-line').textContent };
  });
  check('a ghost waits for the first press, then plays at the player\'s clock', !r.before && r.waits === 0 && r.shown > 20
    && Math.abs(r.at.t - r.at.mine) < 0.05 && Math.abs(r.at.ticks / 600 - r.at.t) < 0.01, r);
  check('the ghost ends on the recorded score, its name in the HUD', r.end === run.time && r.hud.includes('Bot Can'), r);

  await open('');
  check('nothing was sent', posts.length === 0, posts);
  check('no errors on any page', errors.length === 0, errors);
  const failed = checks.filter(c => !c.pass);
  if (failed.length) throw new Error(JSON.stringify(failed, null, 1));
  return `${checks.length} Exact Change replay checks passed`;
}

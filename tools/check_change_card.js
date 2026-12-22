// Run with Playwright's browser_run_code_unsafe(filename), while the dev server is running (5280, no score server).
// Exact Change's name card: after the last can, whatever a player is still pressing (Space is the shake too) must not
// start a new round before the card has asked for a name, or the score is gone. R is meant, so it always starts one.
async (page) => {
  const errors = [], checks = [];
  const check = (name, pass, evidence) => checks.push({ name, pass, evidence });
  page.on('pageerror', e => errors.push(e.message));
  await page.route('https://stats.mosredna.eu/**', route => route.abort());
  // a score server that takes everything
  await page.route('**/api/change/**', route => {
    const url = route.request().url(), headers = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': '*' };
    const json = url.endsWith('/run') ? { run: 'botbotbotbotbotb', nonce: 'one' }
      : url.endsWith('/finish') ? { rank: 1, total: 1, best: null, nonce: 'two' }
        : url.endsWith('/claim') ? { player: 'bot', name: 'Bot', rank: 1, improved: true, best: { time: 9, falls: 0, dents: 0 }, pending: true, nonce: 'three',
          board: { entries: [{ rank: 1, name: 'Bot', time: 9, falls: 0, dents: 0, me: true, replayId: null, pending: true }], me: null, total: 1 } }
          : { entries: [], total: 0 };
    return route.fulfill({ status: 200, json, headers });
  });
  await page.goto('http://127.0.0.1:5280/change.html?manual&scores', { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => !!window.change, null, { polling: 100, timeout: 60000 });
  await page.evaluate(() => { change.post.render = () => {}; });

  // a round down to its last can, over a second ago
  const over = () => page.evaluate(() => {
    const { round } = change, ball = round.field.balls[0];
    change.again();
    round.press();
    change.step(0.4);
    round.release();
    change.step(0.2);
    Object.assign(round, { cans: 1, warranty: 0 });
    Object.assign(ball, { rail: null, wait: false, hold: 0, layer: 'main', x: 0, y: 1, h: 0, vx: 0, vy: -8 });
    for (let i = 0; i < 200 && round.state !== 'over'; i++) change.step(0.1);
    change.step(1);
    return round.state;
  });
  const now = () => page.evaluate(() => {
    change.step(1 / 60);
    return { state: change.round.state, card: change.scores.asking, again: document.getElementById('again-line').style.visibility };
  });
  const card = () => page.waitForFunction(() => change.scores.asking && !document.querySelector('.sc-form').hidden, null, { polling: 50, timeout: 8000 });

  for (const [name, act] of [['Space', () => page.keyboard.press('Space')], ['Enter', () => page.keyboard.press('Enter')],
    ['a tap on the table', () => page.mouse.click(60, 300)], ['a tap on the finish card', () => page.evaluate(() => document.getElementById('finish').click())]]) {
    const start = await over();
    await act();
    const early = await now();
    const came = await card().then(() => true, () => false);
    check(`${name} right after the round leaves the name card alone`, start === 'over' && early.state === 'over'
      && early.again === 'hidden' && came, { start, early, came });
  }
  await page.keyboard.press('Escape');
  const closed = await now();
  await page.keyboard.press('Space');
  const next = await now();
  check('with the card closed, Space starts a new round', closed.state === 'over' && !closed.card && closed.again === ''
    && next.state === 'lane', { closed, next });

  await over();
  await card();
  await page.fill('#sc-name', 'Bot');
  await page.keyboard.press('Enter');
  await page.waitForFunction(() => document.querySelector('.sc-status').textContent.startsWith("You're in"), null, { polling: 50, timeout: 8000 });
  const named = await page.evaluate(() => ({ status: document.querySelector('.sc-status').textContent, row: document.querySelector('.sc-list li').textContent }));
  await page.click('.sc-again');
  const on = await now();
  check('with a name on it the next round can start at once, while the server still counts', named.status === "You're in as Bot: #1! The machine counts it while you play on."
    && named.row.includes('Being counted') && on.state === 'lane' && !on.card, { named, on });

  await over();
  await page.keyboard.press('KeyR');
  const again = await now();
  check('R starts a new round at once', again.state === 'lane', again);

  check('no errors on the page', errors.length === 0, errors);
  const failed = checks.filter(c => !c.pass);
  if (failed.length) throw new Error(JSON.stringify(failed, null, 1));
  return `${checks.length} Exact Change name card checks passed`;
}

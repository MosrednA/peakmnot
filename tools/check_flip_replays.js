// Run with Playwright's browser_run_code_unsafe(filename), with the dev server on 5280.
// Table Flip's Hall of Fame replays (peak/flip/playback.js): a round the test bot played for the server's tests
// (server/fixtures/flip/run.json.gz), watched (Mnot on the recording, every table tipped as it was, jumps in time,
// pause and speed, the finish) and raced as a ghost. The board and the replay API are routed to it, so no score
// server is needed.
async (first) => {
  const base = 'http://127.0.0.1:5280', ctx = first.context();
  const checks = [], errors = [], posts = [], dialogs = [], boards = [];
  const check = (name, pass, evidence) => checks.push({ name, pass: !!pass, evidence });
  // Each page in a tab of its own: headless Chromium can hang leaving a page that has played a round.
  let page = first;
  const open = async (url) => {
    if (page !== first) page.close().catch(() => {});      // not awaited: closing can hang the same way
    page = await ctx.newPage();
    page.setDefaultTimeout(15000);
    page.on('pageerror', e => errors.push(String(e)));
    page.on('request', r => {
      const url = new URL(r.url());
      if (url.pathname.startsWith('/api/flip/board')) boards.push(url.pathname);
      if (r.method() === 'POST' && url.pathname.startsWith('/api/')) posts.push(url.pathname);
    });
    page.on('dialog', d => { dialogs.push(d.message()); d.dismiss(); });
    await page.goto(url);
  };
  await ctx.route('https://stats.mosredna.eu/**', route => route.abort());
  await ctx.route('**/api/flip/run**', route => route.abort());

  // The round to play: the test bot's, recorded for the server's tests (server/fixtures/flip/run.json.gz).
  await open(`${base}/flip.html?manual`);
  await page.waitForFunction(() => !!window.flip?.game, null, { timeout: 60000, polling: 50 });
  const { replay, same } = await page.evaluate(async () => {
    const { routeFingerprint } = await import('/peak/flip/routedata.js');
    const res = await fetch('/server/fixtures/flip/run.json.gz');
    const fixture = JSON.parse(await new Response(res.body.pipeThrough(new DecompressionStream('gzip'))).text());
    return { replay: fixture.replay, same: fixture.replay.route === await routeFingerprint(window.flip.game) };
  });
  check('The tests\' recorded round is on this round\'s rules (else export the route and the fixtures again)', same,
    { route: replay.route });
  const end = replay.samples.at(-1)[0] / 1000;
  const tips = replay.events.filter(e => e[1] === 'tip').map(e => e[0] / 1000);
  check('The bot clears all 42 tables, recorded', tips.length === 42 && replay.launches.length > 40
    && replay.samples.length > 300, { samples: replay.samples.length, end, tips: tips.length });

  let delay = 0;
  await ctx.route('**/api/flip/replay/**', async route => {
    if (delay) await new Promise(resolve => setTimeout(resolve, delay));
    const id = new URL(route.request().url()).pathname.split('/').pop();
    const body = { replay, name: 'Demo Can', time: Math.round(end * 1000) };
    if (id === 'gone-gone-gone') return route.fulfill({ status: 404, contentType: 'application/json', body: '{}' });
    if (id === 'not-this-round') body.replay = { ...replay, route: 'f'.repeat(64) };
    return route.fulfill({ contentType: 'application/json', body: JSON.stringify(body) });
  });
  await ctx.route('**/api/flip/board**', route => route.fulfill({ contentType: 'application/json',
    body: JSON.stringify({ total: 2, entries: [
      { rank: 1, name: 'Demo Can', time: Math.round(end * 1000), falls: 29, dents: 14, me: false,
        replayId: 'demo-can-01' },
      { rank: 2, name: 'Daily Standup', time: 151000, falls: 42, dents: 0, me: false, replayId: null, house: true,
        quip: 'Flipped every table, then gave a status update on each.' }] }) }));
  const waitReplay = () => page.waitForFunction(() => {
    const r = window.flip?.replays;
    return r && (r.ready || r.error);
  }, null, { timeout: 30000, polling: 50 });

  // The Hall of Fame: both buttons on a run, none on a house record; Watch run opens it.
  await open(`${base}/flip.html?hall=1`);
  await page.waitForFunction(() => [...document.querySelectorAll('.sc-panel.open .sc-list .sc-name')]
    .some(e => e.textContent.trim() === 'Demo Can'), null, { timeout: 30000, polling: 50 });
  const hall = await page.evaluate(() => [...document.querySelectorAll('.sc-panel.open .sc-list li')].map(li => ({
    name: li.querySelector('.sc-name')?.textContent.trim(),
    note: li.querySelector('.sc-replay-note')?.textContent ?? '',
    actions: [...li.querySelectorAll('[data-replay-action]')].map(b => [b.dataset.replayAction, b.dataset.replayId]),
  })));
  check('The Hall offers Race ghost and Watch run on a run, nothing on a house record',
    hall[0]?.actions.map(a => a.join(':')).join(',') === 'ghost:demo-can-01,replay:demo-can-01'
    && hall[1]?.actions.length === 0 && /no replay/.test(hall[1]?.note), hall);
  check('The Hall reads Table Flip\'s own board', boards.length > 0
    && boards.every(path => path === '/api/flip/board'), boards);
  await page.click('[data-replay-action="replay"]');
  await page.waitForFunction(() => new URL(location.href).searchParams.get('replay') === 'demo-can-01', null,
    { timeout: 15000, polling: 50 });
  await waitReplay();
  await page.waitForTimeout(1200);
  const live = await page.evaluate(() => {
    const d = window.flip, r = d.replays;
    return { ready: r.ready, error: r.error, time: r.time, playing: r.playing, title: d.title.visible,
      chip: document.querySelector('.replay-chip')?.textContent };
  });
  check('Watch run plays by itself, without the title', live.ready && live.playing && live.time > 0.3
    && !live.title && /^Replay: Demo Can/.test(live.chip), live);
  await page.click('.replay-button >> text=Back to Hall');
  await page.waitForFunction(() => new URL(location.href).searchParams.get('hall') === '1'
    && !new URL(location.href).searchParams.has('replay') && !!document.querySelector('.sc-panel.open .sc-list li'),
  null, { timeout: 30000, polling: 50 });
  check('Back to Hall opens the Hall of Fame again', true, page.url());

  // Watching, step by step: Mnot where the recording is, on its clock, and the tables going over as they did.
  await open(`${base}/flip.html?manual&replay=demo-can-01`);
  await waitReplay();
  const watched = await page.evaluate((tips) => {
    const d = window.flip, r = d.replays, rec = d.watch.recording, st = { pos: new d.THREE.Vector3() };
    r.seek(0);
    let off = 0, clock = 0, behind = 0, frames = 0;
    while (r.time < r.duration && frames++ < 10000) {
      d.step(0.25, 1 / 60);
      if (r.time >= r.duration) break;
      rec.state(d.game.time, st);
      off = Math.max(off, Math.hypot(d.game.pos.x - st.pos.x, d.game.pos.z - st.pos.z));
      clock = Math.max(clock, Math.abs(d.game.time - r.time));
      behind = Math.max(behind, Math.abs(d.game.count - tips.filter(t => t <= d.game.time).length));
    }
    return { ready: r.ready, error: r.error, duration: r.duration, api: r.api, off, clock, behind,
      count: d.game.count, done: d.game.done };
  }, tips);
  check('Watch run loads the replay from Table Flip\'s board', watched.ready && !watched.error
    && Math.abs(watched.duration - end) < 1e-9 && /\/api\/flip$/.test(watched.api), watched);
  // (within a few centimetres: the round walks Mnot a tick ahead, and the samples are a tenth of a second apart)
  check('The watched Mnot follows the recording, on its clock', watched.off < 0.2 && watched.clock < 0.01,
    { off: watched.off, clock: watched.clock });
  check('The tables go over as they did, all 42', watched.behind <= 1 && watched.count === 42 && watched.done,
    { behind: watched.behind, count: watched.count });
  check('Watching posts nothing', posts.length === 0, [...posts]);

  // The finish: the card up (without playing again), Mnot dancing.
  const finished = await page.evaluate(() => {
    const d = window.flip, r = d.replays;
    d.step(4, 1 / 60);
    const card = document.querySelector('#finish');
    return { card: !card.hidden, title: card.querySelector('h1')?.textContent,
      again: getComputedStyle(card.querySelector('#again')).display, status: r.status.textContent,
      dance: d.mnot.animator.current, playing: r.playing };
  });
  check('Past the end: the card and the dance', finished.card && finished.title === 'Meeting adjourned!'
    && finished.again === 'none' && /finished/i.test(finished.status) && finished.dance === 'Dance'
    && !finished.playing, finished);

  // Jumps in time: the tables as they were then, the card down again; and the same played on from there.
  const seeks = await page.evaluate((tips) => {
    const d = window.flip, r = d.replays;
    const now = () => ({ t: r.time, count: d.game.count, want: tips.filter(t => t <= d.game.time).length,
      gate: d.game.unlocked, card: !document.querySelector('#finish').hidden, done: d.game.done });
    const out = [];
    r.seek(tips[30] + 0.3);
    d.step(1 / 60, 1 / 60);
    out.push(now());
    r.seek(tips[3] + 0.3);
    d.step(1 / 60, 1 / 60);
    out.push(now());
    if (!r.playing) r.togglePlay();
    while (r.time < tips[12] + 0.3) d.step(0.25, 1 / 60);
    out.push(now());
    return out;
  }, tips);
  check('A jump in time puts the tables as they were', seeks.every(s => Math.abs(s.count - s.want) <= 1
    && !s.card && !s.done) && seeks[0].count > 25 && seeks[1].count < 8, seeks);

  // Pause holds everything still; 2x plays twice as fast; the keys don't restart.
  const controls = await page.evaluate(() => {
    const d = window.flip, r = d.replays;
    if (r.playing) r.togglePlay();
    const t0 = r.time, p0 = d.game.pos.clone();
    d.step(1, 1 / 60);
    const paused = { dt: r.time - t0, moved: d.game.pos.distanceTo(p0) };
    r.setSpeed(2);
    r.togglePlay();
    const t1 = r.time;
    d.step(1, 1 / 60);
    const fast = r.time - t1, count = d.game.count;
    window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyR', key: 'r' }));
    d.step(0.1, 1 / 60);
    return { paused, fast, clock: d.game.time, time: r.time, restarted: d.game.count < count };
  });
  check('Pause, 2x and the keys', controls.paused.dt === 0 && controls.paused.moved === 0
    && Math.abs(controls.fast - 2) < 0.05 && Math.abs(controls.clock - controls.time) < 0.01
    && !controls.restarted, controls);

  // Links that can't play say so.
  for (const [id, text] of [['not-this-round', /fingerprint/i], ['gone-gone-gone', /no longer available/i]]) {
    await open(`${base}/flip.html?manual&replay=${id}`);
    await waitReplay();
    const failed = await page.evaluate(() => ({ ready: window.flip.replays.ready,
      error: window.flip.replays.error, status: window.flip.replays.status.textContent }));
    check(`A ${id} link fails cleanly`, !failed.ready && text.test(`${failed.error} ${failed.status}`), failed);
  }

  // Racing the ghost: no start before it's in, then a see-through Mnot on the recording, at the player's clock.
  delay = 2500;
  await open(`${base}/flip.html?ghost=demo-can-01`);
  await page.waitForFunction(() => window.flip?.title?.visible && !!window.flip.replays, null,
    { timeout: 60000, polling: 50 });
  await page.keyboard.press('Space');
  await page.waitForTimeout(200);
  const early = await page.evaluate(() => ({ title: window.flip.title.visible,
    ready: window.flip.replays.ready, status: window.flip.replays.status.textContent }));
  check('No race before the ghost has loaded', early.title && !early.ready && /wait/i.test(early.status), early);
  delay = 0;
  await waitReplay();
  const ghostLook = await page.evaluate(() => {
    const d = window.flip, g = d.ghost, mine = new Set(), see = [];
    d.mnot.root.traverse(o => { if (o.isMesh) [o.material].flat().forEach(m => mine.add(m)); });
    g.root.traverse(o => { if (o.isMesh) [o.material].flat().forEach(m => see.push(m)); });
    return { ready: d.replays.ready, inScene: g.root.parent === d.scene, meshes: see.length,
      seeThrough: see.every(m => m.transparent && m.opacity <= 0.36 && !mine.has(m)) };
  });
  check('The ghost is a see-through Mnot of its own', ghostLook.ready && ghostLook.inScene && ghostLook.meshes > 5
    && ghostLook.seeThrough, ghostLook);
  await page.keyboard.press('Space');
  await page.waitForFunction(() => !window.flip.title.visible && !window.flip.title.glide, null,
    { timeout: 15000, polling: 50 });
  const race = await page.evaluate(() => {
    const d = window.flip, g = d.ghost, st = { pos: new d.THREE.Vector3() };
    d.autopilot(true);
    d.step(8, 1 / 60);
    g.recording.state(d.replays.time, st);
    return { title: d.title.visible, time: d.game.time, ghostTime: d.replays.time,
      off: Math.hypot(g.root.position.x - st.pos.x, g.root.position.z - st.pos.z),
      moved: g.root.position.distanceTo(new d.THREE.Vector3(...[0, 0, 5.16])) };
  });
  check('The ghost runs the recording at the player\'s clock', !race.title && race.time > 4
    && Math.abs(race.ghostTime - race.time) < 0.05 && race.off < 1e-6 && race.moved > 1, race);
  const toggles = [];
  for (let i = 0; i < 2; i++) {
    await page.click('.replay-button >> text=/(Hide|Show) ghost/');
    toggles.push(await page.evaluate(() => window.flip.ghost.root.visible));
  }
  check('Hide ghost and Show ghost', toggles.join() === 'false,true', toggles);
  await page.click('.replay-button >> text=Hall of Fame');
  await page.waitForTimeout(200);
  check('Leaving a race asks first', dialogs.at(-1) === 'Leave this round? Your current round will be lost.'
    && new URL(page.url()).searchParams.get('ghost') === 'demo-can-01', { dialogs, url: page.url() });
  check('No page errors', errors.length === 0, errors);
  return { passed: checks.filter(c => c.pass).length, total: checks.length, checks };
}

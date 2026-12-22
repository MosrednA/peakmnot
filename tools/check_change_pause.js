// Run with Playwright's browser_run_code_unsafe(filename), while the dev server is running (5280, no score server).
// Exact Change's pause: the round stands still to the tick and nothing it's given counts, every way in and out works, the
// page pauses it when it's left, and the music is on the beat again after the tape has stopped and started.
async (page) => {
  const errors = [], checks = [];
  const check = (name, pass, evidence) => checks.push({ name, pass, evidence });
  page.on('pageerror', e => errors.push(e.message));
  await page.route('https://stats.mosredna.eu/**', route => route.abort());
  await page.setViewportSize({ width: 1100, height: 760 });
  await page.goto('http://127.0.0.1:5280/change.html', { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => !!window.change?.title.visible, null, { polling: 100, timeout: 60000 });
  const at = () => page.evaluate(() => ({ paused: change.paused, ticks: change.round.ticks, held: change.round.held.some(Boolean), state: change.round.state,
    tape: !document.getElementById('tape').hidden }));
  const still = async () => { const a = await at(); await page.waitForTimeout(250); const b = await at(); return { a, b, still: a.paused && b.paused && a.tape && a.ticks === b.ticks }; };
  const moves = async () => { const a = await at(); await page.waitForTimeout(500); const b = await at(); return { a, b, moves: !a.paused && !b.paused && !b.tape && b.ticks > a.ticks }; };
  const launch = async () => { await page.keyboard.down('Space'); await page.waitForTimeout(400); await page.keyboard.up('Space');
    await page.waitForFunction(() => change.round.state === 'play', null, { polling: 50, timeout: 5000 }); };

  await page.evaluate(() => change.pause(true));
  check('no pause on the title', !(await at()).paused);
  await page.keyboard.press('Enter');
  await page.waitForFunction(() => !change.title.visible, null, { polling: 50, timeout: 10000 });
  await page.evaluate(() => dispatchEvent(new Event('blur')));
  check('leaving the page in the lane pauses nothing', !(await at()).paused);
  await launch();

  await page.keyboard.down('KeyA');
  await page.keyboard.press('KeyP');
  let s = await still();
  check('P: the round stands still, and the flipper is let go of', s.still && !s.a.held, s);
  await page.keyboard.up('KeyA');
  await page.keyboard.press('KeyD');
  s = await at();
  check('a flipper key does nothing meanwhile', s.paused && !s.held, s);
  await page.keyboard.press('KeyP');
  s = await moves();
  check('P again: on', s.moves, s);

  for (const [name, into, out] of [
    ['the button, and Space', () => page.click('#pause'), () => page.keyboard.press('Space')],
    ['the button twice', () => page.click('#pause'), () => page.click('#pause')],
    ['away from the page, and a tap', () => page.evaluate(() => dispatchEvent(new Event('blur'))), () => page.mouse.click(300, 620)],
  ]) {
    await into();
    const a = await still();
    await out();
    const b = await moves();
    check(name, a.still && b.moves && !b.a.held, { a, b });
  }
  await page.keyboard.press('KeyP');
  await page.keyboard.press('KeyR');
  await page.waitForTimeout(100);
  s = await at();
  check('R while paused: a new round, not paused', !s.paused && s.state === 'lane', s);

  // a tape whose samples say where it is, paused three times, twice halfway through winding
  const sync = await page.evaluate(async () => {
    const Music = change.music.constructor, rate = 48000, c = new OfflineAudioContext(1, rate * 14, rate), music = new Music();
    const buffer = c.createBuffer(1, rate * 16, rate), data = buffer.getChannelData(0), source = c.createBufferSource();
    for (let i = 0; i < data.length; i++) data[i] = i / rate / 20;
    source.buffer = buffer;
    source.connect(c.destination);
    source.start(0.5);
    Object.assign(music, { c, stems: {}, tape: [source], start: 0.5, band: c.createGain(), glass: c.createBiquadFilter() });
    for (const [t, to, seconds] of [[2, 0, 0.9], [4, 1, 0.45], [4.2, 0, 0.9], [4.5, 1, 0.45], [7, 0, 0.9], [7.4, 1, 0.45], [9, 1, 0]]) {
      c.suspend(t).then(() => { music.wind(to, seconds); c.resume(); });
    }
    const out = (await c.startRendering()).getChannelData(0);
    return { tape: out[12 * rate] * 20, clock: 12 - music.start };
  });
  check('the clock and the tape agree after three pauses', Math.abs(sync.tape - sync.clock) < 0.005, sync);
  check('no errors on the page', errors.length === 0, errors);
  const failed = checks.filter(c => !c.pass);
  if (failed.length) throw new Error(JSON.stringify(failed, null, 1));
  return `${checks.length} Exact Change pause checks passed`;
}

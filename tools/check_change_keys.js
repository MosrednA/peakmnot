// Run with Playwright's browser_run_code_unsafe(filename), while the dev server is running (5280, no score server).
// Exact Change's flippers both go up, whichever keys are used, and come down again when the browser never says that a key or a button was let go of:
// - Windows, both Shifts down: the second press comes in as a repeat, and the first one let go of is never reported;
// - macOS: a key let go of while Cmd is down is never reported;
// - macOS: a right click's menu opens on the press and swallows the release.
async (page) => {
  const errors = [], checks = [];
  const check = (name, pass, evidence) => checks.push({ name, pass, evidence });
  page.on('pageerror', e => errors.push(e.message));
  await page.route('https://stats.mosredna.eu/**', route => route.abort());
  await page.goto('http://127.0.0.1:5280/change.html?manual', { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => !!window.change, null, { polling: 100, timeout: 60000 });
  await page.evaluate(() => { change.round.press(); change.step(0.4); change.round.release(); change.step(0.2); });
  const key = (type, code, more = {}) => page.evaluate(([type, code, more]) => {
    dispatchEvent(Object.assign(new KeyboardEvent(type, { code, bubbles: true, cancelable: true, ...more })));
    return [...change.round.held];
  }, [type, code, more]);

  // KeyboardEvents by hand: the system's own gaps can't be typed
  await page.evaluate(() => { const at = window.dispatchEvent.bind(window); window.dispatchEvent = e => (e instanceof KeyboardEvent ? document.body.dispatchEvent(e) : at(e)); });
  for (const [first, last] of [['ShiftLeft', 'ShiftRight'], ['ShiftRight', 'ShiftLeft']]) {
    await key('keydown', 'ShiftLeft', { shiftKey: true });
    const both = await key('keydown', 'ShiftRight', { shiftKey: true, repeat: true }), after = await key('keyup', last);
    check(`Windows: both Shifts up together, ${first} let go of first`, both.every(Boolean) && !after.some(Boolean), { both, after });
    await key('keyup', first);
  }
  await key('keydown', 'ShiftLeft', { shiftKey: true });
  await key('keydown', 'ShiftRight', { shiftKey: true });
  const one = await key('keyup', 'ShiftLeft', { shiftKey: true }), none = await key('keyup', 'ShiftRight');
  check('elsewhere: a Shift that is still down keeps its flipper up', !one[0] && one[1] && !none.some(Boolean), { one, none });

  await key('keydown', 'KeyA');
  await key('keydown', 'MetaLeft', { metaKey: true });
  const cmd = await key('keyup', 'MetaLeft');
  check('macOS: a key let go of while Cmd was down', !cmd.some(Boolean), cmd);
  await key('keyup', 'KeyA');

  const menu = await page.evaluate(() => {
    const canvas = change.renderer.domElement;
    return canvas.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true, button: 2 }));
  });
  check('a right click on the table opens no menu', menu === false, menu);

  for (const [code, side] of [['ArrowLeft', 0], ['KeyA', 0], ['ShiftLeft', 0], ['ArrowRight', 1], ['KeyD', 1], ['ShiftRight', 1]]) {
    await page.keyboard.down(code);
    const down = await page.evaluate(() => [...change.round.held]);
    await page.keyboard.up(code);
    const up = await page.evaluate(() => [...change.round.held]);
    check(`${code} holds its own flipper, and lets it go`, down[side] && !down[1 - side] && !up.some(Boolean), { down, up });
  }
  for (const [left, right] of [['ArrowLeft', 'ArrowRight'], ['KeyA', 'KeyD'], ['ShiftLeft', 'ShiftRight']]) for (const [first, second] of [[left, right], [right, left]]) {
    await page.keyboard.down(first);
    await page.keyboard.down(second);
    const both = await page.evaluate(() => [...change.round.held]);
    await page.keyboard.up(first);
    await page.keyboard.up(second);
    const none = await page.evaluate(() => [...change.round.held]);
    check(`${first} and ${second} together`, both.every(Boolean) && !none.some(Boolean), { both, none });
  }
  check('no errors on the page', errors.length === 0, errors);
  const failed = checks.filter(c => !c.pass);
  if (failed.length) throw new Error(JSON.stringify(failed, null, 1));
  return `${checks.length} Exact Change key checks passed`;
}

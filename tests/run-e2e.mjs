// End-to-end tests: for EVERY game, a full round with 1 player and with 4 players, entered through the
// real menu + lobby with real key presses, then back to the menu. Plus Back-button / pause behaviour.
// Fails on any console error, page error, stuck screen or crash.
import { serve, launch, openApp, waitScreen, sleep, shot } from './lib.mjs';

const args = process.argv.slice(2);
const only = args.find((a) => !a.startsWith('--'));
const SPEED = 6; // rounds are fast-forwarded (same game logic, more update steps per frame)
const JOIN_KEYS = ['Space', 'KeyA', 'KeyL', 'Enter'];

const srv = await serve();
const browser = await launch();
const failures = [];
let passed = 0;

async function check(name, fn) {
  const t0 = Date.now();
  try {
    await fn();
    passed++;
    console.log(`  ok   ${name} (${((Date.now() - t0) / 1000).toFixed(1)}s)`);
  } catch (e) {
    failures.push(`${name}: ${e.message}`);
    console.log(`  FAIL ${name}: ${e.message}`);
  }
}

const games = await (async () => {
  const { page } = await openApp(browser, srv.url);
  const list = await page.evaluate(() => window.__bh.GAMES.map((g) => ({ id: g.id, title: g.title, duration: g.duration })));
  await page.close();
  return list;
})();
console.log(`${games.length} games: ${games.map((g) => g.id).join(', ')}`);

// ---------------------------------------------------------------- every game, 1 and 4 players
for (const [gi, g] of games.entries()) {
  if (only && only !== g.id) continue;
  for (const n of [1, 4]) {
    await check(`${g.id} – full round, ${n} player${n > 1 ? 's' : ''}`, async () => {
      const { page, errors } = await openApp(browser, srv.url);
      try {
        // menu → click the game card (real pointer input)
        await page.click(`#cards .card[data-i="${gi}"]`);
        await waitScreen(page, 'lobby');
        // players join with real keys
        for (let k = 0; k < n; k++) { await page.keyboard.press(JOIN_KEYS[k]); await sleep(120); }
        const joined = await page.evaluate(() => window.__bh.players.length);
        if (joined !== n) throw new Error(`expected ${n} players in lobby, got ${joined}`);
        await waitScreen(page, 'game', 15000);
        await page.evaluate((s) => { window.__bh.setAuto(true); window.__bhSpeed = s; }, SPEED);
        await sleep(2500);
        await shot(page, `${g.id}-${n}p-game`);
        // the round must end by itself and show results
        await waitScreen(page, 'results', (g.duration / SPEED) * 1000 * 2.2 + 25000);
        const stars = await page.evaluate(() => document.querySelectorAll('#big-stars .st').length);
        if (stars !== 3) throw new Error('results screen has no stars');
        await sleep(1700);
        await shot(page, `${g.id}-${n}p-results`);
        // Back on results → menu
        await page.keyboard.press('Escape');
        await waitScreen(page, 'menu');
        if (errors.length) throw new Error(errors.slice(0, 3).join(' | '));
      } finally { await page.close(); }
    });
  }
}

// ---------------------------------------------------------------- back button / pause
if (!only || only === "back") {
  await check('back: in game → pause with "המשך" focused; back again resumes', async () => {
    const { page, errors } = await openApp(browser, srv.url);
    try {
      await page.keyboard.press('Enter'); // OK on the focused card → lobby
      await waitScreen(page, 'lobby');
      await page.keyboard.press('Enter'); // remote OK joins
      await waitScreen(page, 'game');
      await sleep(4000);
      await page.keyboard.press('Escape');
      await sleep(300);
      let st = await page.evaluate(() => ({ s: window.__bh.screen, p: window.__bh.paused, f: window.__bh.focus }));
      if (st.s !== 'game' || !st.p || !st.f.startsWith('resume')) throw new Error('pause state wrong: ' + JSON.stringify(st));
      const t1 = await page.evaluate(() => window.__bh.cur.t);
      await sleep(800);
      const t2 = await page.evaluate(() => window.__bh.cur.t);
      if (t2 !== t1) throw new Error('game time advanced while paused');
      await page.keyboard.press('Escape');
      await sleep(300);
      st = await page.evaluate(() => ({ s: window.__bh.screen, p: window.__bh.paused }));
      if (st.s !== 'game' || st.p) throw new Error('second back did not resume');
      // pause → OK on "המשך" (default) resumes
      await page.keyboard.press('Escape'); await sleep(250);
      await page.keyboard.press('Enter'); await sleep(250);
      st = await page.evaluate(() => ({ s: window.__bh.screen, p: window.__bh.paused }));
      if (st.s !== 'game' || st.p) throw new Error('OK on default did not resume');
      // pause → right arrow… → "חזרה לתפריט" → menu
      await page.keyboard.press('Escape'); await sleep(250);
      await page.keyboard.press('ArrowLeft'); await sleep(150);
      const f = await page.evaluate(() => window.__bh.focus);
      if (!f.startsWith('quit')) throw new Error('arrow did not reach "חזרה לתפריט": ' + f);
      await page.keyboard.press('Enter');
      await waitScreen(page, 'menu');
      if (errors.length) throw new Error(errors.slice(0, 3).join(' | '));
    } finally { await page.close(); }
  });

  await check('back: menu does nothing, lobby/settings/results → menu, gamepad Circle = back', async () => {
    const { page, errors } = await openApp(browser, srv.url);
    try {
      await page.keyboard.press('Escape'); await sleep(400);
      if (await page.evaluate(() => window.__bh.screen) !== 'menu') throw new Error('back in menu left the menu');
      await page.keyboard.press('Enter');
      await waitScreen(page, 'lobby');
      await page.keyboard.press('Escape');
      await waitScreen(page, 'menu');
      // settings via the tools row (down arrows from the cards)
      for (let k = 0; k < 4; k++) { await page.keyboard.press('ArrowDown'); await sleep(120); }
      const f = await page.evaluate(() => window.__bh.focus);
      if (!f.startsWith('settings') && !f.startsWith('download')) throw new Error('could not reach tools row: ' + f);
      await page.evaluate(() => window.__bh.go('settings'));
      await waitScreen(page, 'settings');
      // gamepad Circle (button 1) = back
      await page.evaluate(() => window.__setPad(0, { 1: true }));
      await sleep(200);
      await page.evaluate(() => window.__setPad(0, {}));
      await waitScreen(page, 'menu');
      // gamepad Cross in menu opens the focused game, Circle backs out
      await sleep(600);
      await page.evaluate(() => window.__setPad(0, { 0: true })); await sleep(150); await page.evaluate(() => window.__setPad(0, {}));
      await waitScreen(page, 'lobby');
      await sleep(500);
      await page.evaluate(() => window.__setPad(0, { 0: true })); await sleep(150); await page.evaluate(() => window.__setPad(0, {}));
      const pl = await page.evaluate(() => window.__bh.players.map((p) => p.src));
      if (!pl.includes('pad0')) throw new Error('gamepad did not join in lobby: ' + pl);
      await waitScreen(page, 'game');
      await sleep(3800);
      await page.evaluate(() => window.__setPad(0, { 1: true })); await sleep(150); await page.evaluate(() => window.__setPad(0, {}));
      await sleep(300);
      if (!(await page.evaluate(() => window.__bh.paused))) throw new Error('Circle in game did not pause');
      // simulate Android sending a native back right after the gamepad Circle (must be de-duplicated)
      await page.evaluate(() => document.dispatchEvent(new Event('backbutton')));
      await sleep(200);
      if (!(await page.evaluate(() => window.__bh.paused))) throw new Error('duplicate back un-paused the game');
      await sleep(400);
      await page.evaluate(() => document.dispatchEvent(new Event('backbutton')));
      await sleep(200);
      if (await page.evaluate(() => window.__bh.paused)) throw new Error('android backbutton event did not resume');
      if (errors.length) throw new Error(errors.slice(0, 3).join(' | '));
    } finally { await page.close(); }
  });

  await check('download page loads and links to every platform', async () => {
    const page = await browser.newPage();
    const errs = [];
    page.on('pageerror', (e) => errs.push(e.message));
    await page.goto(srv.url + 'download/');
    const hrefs = await page.$$eval('a', (as) => as.map((a) => a.getAttribute('href')));
    for (const f of ['beit-hamischakim.apk', 'beit-hamischakim-setup.exe', 'beit-hamischakim-linux-x64.AppImage', 'beit-hamischakim-linux-arm64.AppImage', 'beit-hamischakim-mac.dmg']) {
      if (!hrefs.some((h) => h && h.endsWith('/releases/latest/download/' + f))) throw new Error('missing link to ' + f);
    }
    if (!hrefs.includes('../')) throw new Error('missing "play in browser" link');
    if (errs.length) throw new Error(errs.join(' | '));
    await page.close();
  });
}

await browser.close();
srv.close();
console.log(`\n${passed} passed, ${failures.length} failed`);
if (failures.length) { console.log(failures.map((f) => ' - ' + f).join('\n')); process.exit(1); }

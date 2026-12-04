// Browser monkey test: random presses from every input type — keyboard player keys, arrows, Enter/OK,
// Escape/Back, fake gamepads (DualSense/Xbox standard mapping), fake phones, mouse clicks.
//   node tests/monkey.mjs                → 3 minutes per game + 10 minutes on the whole app
//   node tests/monkey.mjs --ci           → short version for CI (25s per game + 90s app)
//   node tests/monkey.mjs --game balloons --secs 60
// Fails on: console/page errors, a crashed page, a frozen render loop, or an app that can't get back to
// the menu with the Back button (stuck screen).
import { serve, launch, openApp, sleep, shot } from './lib.mjs';

const argv = process.argv.slice(2);
const opt = (k, d) => { const i = argv.indexOf('--' + k); return i >= 0 ? argv[i + 1] : d; };
const CI = argv.includes('--ci');
const PER_GAME = Number(opt('secs', CI ? 25 : 180));
const APP_SECS = Number(opt('app', CI ? 90 : 600));
const ONLY = opt('game', null);
const SKIP_GAMES = argv.includes('--app-only');
const SKIP_APP = argv.includes('--games-only');

const srv = await serve();
const browser = await launch();
const failures = [];
const rnd = (n) => Math.floor(Math.random() * n);
const pick = (a) => a[rnd(a.length)];

const KEYS = ['Space', 'KeyA', 'KeyL', 'Enter', 'ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Escape', 'Backspace', 'KeyP'];
const PLAYER_KEYS = ['Space', 'KeyA', 'KeyL', 'Enter'];

async function randomAction(page, mode) {
  const r = Math.random();
  try {
    if (r < 0.34) {
      // keyboard (in a game mostly the player keys; sometimes Back)
      const k = mode === 'game' && Math.random() < 0.85 ? pick(PLAYER_KEYS) : pick(KEYS);
      if (Math.random() < 0.3) { await page.keyboard.down(k); await sleep(50 + rnd(500)); await page.keyboard.up(k); }
      else await page.keyboard.press(k);
    } else if (r < 0.62) {
      // gamepad i: random button (Circle/B = back is rarer), sometimes a stick/D-pad direction
      const i = rnd(4);
      const btn = Math.random() < 0.08 ? 1 : Math.random() < 0.05 ? 9 : pick([0, 0, 0, 2, 3, 5, 7, 12, 13, 14, 15]);
      const axes = Math.random() < 0.1 ? [pick([-1, 0, 1]), pick([-1, 0, 1]), 0, 0] : [0, 0, 0, 0];
      await page.evaluate(([i, btn, axes]) => window.__setPad(i, { [btn]: true }, axes), [i, btn, axes]);
      await sleep(30 + rnd(250));
      await page.evaluate((i) => window.__setPad(i, {}, [0, 0, 0, 0]), i);
    } else if (r < 0.82) {
      // phones: join / tap / hold / leave / rejoin
      const cid = 'monkey-phone-' + rnd(3);
      const a = Math.random();
      if (a < 0.08) await page.evaluate((cid) => window.__bh.phone.hello(cid, { chef: Math.floor(Math.random() * 4), name: '' }), cid);
      else if (a < 0.1) await page.evaluate((cid) => window.__bh.phone.leave(cid), cid);
      else {
        await page.evaluate((cid) => window.__bh.phone.down(cid), cid);
        await sleep(Math.random() < 0.2 ? 900 : 40 + rnd(200));
        await page.evaluate((cid) => window.__bh.phone.up(cid), cid);
      }
    } else if (r < 0.95) {
      // mouse / touch: anywhere, or on something clickable
      if (Math.random() < 0.5) {
        const pts = await page.$$eval('[data-act]', (els) => els.filter((e) => e.offsetParent).map((e) => { const b = e.getBoundingClientRect(); return [b.x + b.width / 2, b.y + b.height / 2]; }));
        const p = pts.length ? pick(pts) : [rnd(1920), rnd(1080)];
        if (mode === 'game' && Math.random() < 0.7) await page.mouse.click(rnd(1920), 200 + rnd(800));
        else await page.mouse.click(p[0], p[1]);
      } else await page.mouse.click(rnd(1920), rnd(1080));
    } else {
      await sleep(300 + rnd(1200)); // idle moment
    }
  } catch (e) {
    if (/Target closed|crash/i.test(e.message)) throw e;
  }
}

// Stuck-screen probe: the render loop must be running and Back must lead to the menu within ~10s.
async function probe(page, label) {
  const f1 = await page.evaluate(() => window.__bh.frames);
  await sleep(500);
  const f2 = await page.evaluate(() => window.__bh.frames);
  if (!(f2 > f1)) throw new Error(`${label}: render loop frozen`);
  for (let k = 0; k < 14; k++) {
    const st = await page.evaluate(() => ({ s: window.__bh.screen, p: window.__bh.paused, m: window.__bh.modal, busy: window.__bh.busy }));
    if (st.s === 'menu' && !st.m && !st.busy) return;
    if (st.s === 'game' && st.p) { await page.keyboard.press('ArrowLeft'); await sleep(120); await page.keyboard.press('Enter'); }
    else await page.keyboard.press('Escape');
    await sleep(700);
  }
  const st = await page.evaluate(() => ({ s: window.__bh.screen, p: window.__bh.paused, f: window.__bh.focus }));
  throw new Error(`${label}: could not get back to the menu (stuck on ${JSON.stringify(st)})`);
}

async function runMonkey(label, secs, gameIndex) {
  const { page, errors } = await openApp(browser, srv.url);
  const t0 = Date.now();
  let lastProbe = Date.now(), actions = 0;
  try {
    while (Date.now() - t0 < secs * 1000) {
      const s = await page.evaluate(() => window.__bh.screen);
      if (gameIndex != null && s === 'menu') {
        // keep the monkey inside its game
        await page.evaluate((i) => window.__bh.openLobby(i), gameIndex);
        await sleep(600);
      }
      await randomAction(page, s);
      actions++;
      if (errors.length) break;
      if (Date.now() - lastProbe > 30000) { await probe(page, label); lastProbe = Date.now(); }
    }
    await probe(page, label);
    if (errors.length) throw new Error(errors.slice(0, 3).join(' | '));
    console.log(`  ok   ${label}: ${actions} random actions in ${secs}s`);
  } catch (e) {
    await shot(page, 'monkey-fail-' + label.replace(/\W+/g, '_')).catch(() => {});
    failures.push(`${label}: ${e.message}`);
    console.log(`  FAIL ${label}: ${e.message}`);
  } finally { await page.close().catch(() => {}); }
}

const { page: p0 } = await openApp(browser, srv.url);
const games = await p0.evaluate(() => window.__bh.GAMES.map((g) => g.id));
await p0.close();

if (!SKIP_GAMES) {
  for (const [i, id] of games.entries()) {
    if (ONLY && ONLY !== id) continue;
    await runMonkey(`game ${id}`, PER_GAME, i);
  }
}
if (!SKIP_APP && !ONLY) await runMonkey('whole app', APP_SECS, null);

await browser.close();
srv.close();
console.log(`\nmonkey: ${failures.length ? failures.length + ' failed' : 'all passed'}`);
if (failures.length) { console.log(failures.map((f) => ' - ' + f).join('\n')); process.exit(1); }

// Shared helpers for the Playwright tests: serve dist/, open the app, collect console errors.
import { chromium } from 'playwright';
import { createServer } from 'node:http';
import { readFile, stat, mkdir } from 'node:fs/promises';
import { join, extname, resolve } from 'node:path';

const ROOT = resolve(new URL('..', import.meta.url).pathname, 'dist');
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png', '.woff2': 'font/woff2', '.woff': 'font/woff', '.json': 'application/json', '.webmanifest': 'application/manifest+json' };

export async function serve() {
  const server = createServer(async (req, res) => {
    try {
      let p = decodeURIComponent(new URL(req.url, 'http://x').pathname);
      let f = join(ROOT, p);
      if (!f.startsWith(ROOT)) { res.writeHead(403); return res.end(); }
      let s = await stat(f).catch(() => null);
      if (s && s.isDirectory()) { f = join(f, 'index.html'); s = await stat(f).catch(() => null); }
      if (!s) { res.writeHead(404); return res.end('not found'); }
      res.writeHead(200, { 'Content-Type': TYPES[extname(f)] || 'application/octet-stream', 'Cache-Control': 'no-store' });
      res.end(await readFile(f));
    } catch (e) { res.writeHead(500); res.end(String(e)); }
  });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const { port } = server.address();
  return { url: `http://127.0.0.1:${port}/`, close: () => server.close() };
}

// Messages that are not app bugs (the phone-controller relay server may be unreachable from CI).
const IGNORE = [/PeerJS/i, /peerjs/i, /Failed to load resource/i, /ERR_INTERNET_DISCONNECTED/i, /net::ERR_/i, /api\.github\.com/i, /WebSocket connection/i, /Lost connection to server/i, /Could not connect to peer/i];

export async function launch() {
  return chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required', '--use-fake-ui-for-media-stream'] });
}

export async function openApp(browser, base, query = '') {
  const page = await browser.newPage({ viewport: { width: 1920, height: 1080 } });
  const errors = [];
  page.on('console', (m) => { if (m.type() === 'error' && !IGNORE.some((r) => r.test(m.text()))) errors.push('console: ' + m.text()); });
  page.on('pageerror', (e) => errors.push('pageerror: ' + (e.stack || e.message)));
  page.on('crash', () => errors.push('CRASH: page crashed'));
  // A fake gamepad API we can drive from the test (navigator.getGamepads is polled by the app)
  await page.addInitScript(() => {
    const pads = [null, null, null, null];
    window.__fakePads = pads;
    window.__setPad = (i, buttons = {}, axes = [0, 0, 0, 0]) => {
      const b = Array.from({ length: 17 }, (_, k) => ({ pressed: !!buttons[k], value: buttons[k] ? 1 : 0, touched: !!buttons[k] }));
      pads[i] = { id: 'Fake DualSense ' + i, index: i, connected: true, mapping: 'standard', buttons: b, axes, timestamp: performance.now() };
    };
    navigator.getGamepads = () => pads.slice();
  });
  await page.goto(base + query);
  await page.waitForFunction(() => window.__bh && window.__bh.screen === 'menu', null, { timeout: 20000 });
  return { page, errors };
}

export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
export async function waitScreen(page, s, timeout = 15000) {
  await page.waitForFunction((s) => window.__bh.screen === s && !window.__bh.busy, s, { timeout });
}
export async function shot(page, name) {
  await mkdir('test-results', { recursive: true });
  await page.screenshot({ path: `test-results/${name}.png` });
}

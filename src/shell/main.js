// בית המשחקים — the shell.
// Screens: menu → lobby (animated how-to + join) → game (+ pause) → results.  Secondary: settings.
// Back: game → pause ("המשך" focused) · lobby/results/settings → menu · menu → nothing (never closes).
import '../common/common.css';
import '../mitbach/host/hud.css';
import './shell.css';
import QRCode from 'qrcode';
import { Capacitor } from '@capacitor/core';
import { App as CapApp } from '@capacitor/app';
import { CHEFS } from '../mitbach/game/data.js';
import { chefFaceSVG } from '../common/chefs.js';
import { IC, srcIcon, srcKey } from '../common/icons.js';
import { initAudio, sfx, tone, noise, setSound, setMusic, startMusic, playSong, duckMusic, muted } from '../common/audio.js';
import { controllerURL, isNativeShell } from '../common/net.js';
import { initUpdater, APP_VERSION, checkNow } from '../common/updater.js';
import { HostNet } from './net-host.js';
import { createInput } from './input.js';
import { loadSprites } from '../mitbach/host/sprites.js';
import { GAMES } from '../games/registry.js';

const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const now = () => performance.now();
const params = new URLSearchParams(location.search);

// ---------------------------------------------------------------- Android back button FIRST.
// Registered before anything else can fail, so "Back" can never close the app.
let backHandler = () => {};
if (Capacitor.isNativePlatform()) {
  try { CapApp.addListener('backButton', () => backHandler('android')); } catch (e) { console.warn('backButton', e); }
}

// ---------------------------------------------------------------- settings
const SET_KEY = 'bh-settings-v1';
const settings = Object.assign({ easy: true, music: true, sound: true }, safeJSON(localStorage.getItem(SET_KEY)));
function saveSettings() { try { localStorage.setItem(SET_KEY, JSON.stringify(settings)); } catch {} }
function safeJSON(s) { try { return JSON.parse(s) || {}; } catch { return {}; } }
const best = safeJSON(localStorage.getItem('bh-best-v1'));
function saveBest() { try { localStorage.setItem('bh-best-v1', JSON.stringify(best)); } catch {} }

// ---------------------------------------------------------------- stage scaling
const stage = $('#stage');
const mini = $('#mini');
const mctx = mini.getContext('2d');
const demoCv = $('#demo');
const dctx = demoCv.getContext('2d');
let pix = 1;
function fit() {
  const s = Math.min(innerWidth / 1920, innerHeight / 1080);
  stage.style.transform = `translate(-50%, -50%) scale(${s})`;
  pix = Math.max(0.5, Math.min(1, s * Math.min(devicePixelRatio || 1, 2)));
  mini.width = Math.round(1920 * pix); mini.height = Math.round(1080 * pix);
  demoCv.width = Math.round(1920 * 0.5); demoCv.height = Math.round(1080 * 0.5);
}
addEventListener('resize', fit);

// ---------------------------------------------------------------- state
let players = []; // { chef, name, src, cid, connected, down, holdStart, holdFired, ui, ready }
let screen = ''; // menu | lobby | game | results | settings ('' until boot)
let sel = Number(localStorage.getItem('bh-sel') || 0) % GAMES.length;
let cur = null; // running game
let demo = null; // lobby demo
let lobby = null; // { countAt, game }
let lastResult = null;
let paused = false;
let modal = null;
let focusEl = null;
let screenAt = 0;
let busy = false; // during wipe transitions
const HOLD = 0.75;
const locked = () => busy || now() - screenAt < (screen === 'results' ? 1400 : 450);

function freeChef(pref) {
  const used = new Set(players.map((p) => p.chef));
  if (pref != null && pref >= 0 && pref < 4 && !used.has(pref)) return pref;
  for (let i = 0; i < 4; i++) if (!used.has(i)) return i;
  return -1;
}
function addPlayer(src, chef, name, cid) {
  if (players.length >= 4) return null;
  const c = freeChef(chef);
  if (c < 0) return null;
  const nm = (name || '').trim().slice(0, 12);
  const p = { chef: c, name: nm || CHEFS[c].name, customName: !!(nm && nm !== CHEFS[chef]?.name), src, cid, connected: true, down: false, holdStart: 0, holdFired: false, ui: '', ready: false, joinedAt: now() };
  players.push(p);
  sfx.join();
  toast(`${p.name} הצטרף!`, p.chef);
  refreshPlayers();
  return p;
}
function removePlayer(p) {
  players = players.filter((x) => x !== p);
  if (p.cid) net.send(p.cid, { t: 'kicked' });
  refreshPlayers();
}
const playerBySrc = (src) => players.find((p) => p.src === src);
function refreshPlayers() { renderSlots(); if (screen === 'lobby') renderLobbySlots(); net.broadcast(infoMsg()); }
function infoMsg() { return { t: 'info', taken: players.map((p) => p.chef), screen }; }

// ---------------------------------------------------------------- phones
const net = new HostNet({
  onCode(code) {
    $('#room-code').textContent = code;
    QRCode.toString(controllerURL(code), { type: 'svg', margin: 0, errorCorrectionLevel: 'M', color: { dark: '#1b1240', light: '#ffffff' } }).then((svg) => ($('#qr').innerHTML = svg)).catch(() => {});
  },
  onStatus(s) {
    const n = $('#net-status');
    n.classList.toggle('online', s === 'online');
    n.querySelector('span').textContent = s === 'online' ? 'קוד החדר' : 'מתחבר...';
  },
  onPeek(conn) { net.sendConn(conn, infoMsg()); },
  onHello(cid, msg) {
    let p = players.find((x) => x.cid === cid);
    if (p) {
      p.connected = true;
      if (msg.name) p.name = String(msg.name).slice(0, 12);
    } else {
      p = addPlayer('phone:' + cid, msg.chef, msg.name, cid);
      if (!p) { net.send(cid, { t: 'full' }); return; }
    }
    net.send(cid, { t: 'welcome', chef: p.chef, name: p.name });
    p.ui = '';
    refreshPlayers();
  },
  onDown(cid) { onDown('phone:' + cid); },
  onUp(cid) { onUp('phone:' + cid); },
  onChef(cid, chef) {
    const p = players.find((x) => x.cid === cid);
    if (!p || screen === 'game') return;
    if (freeChef(chef) === chef) {
      if (!p.customName) p.name = CHEFS[chef].name;
      p.chef = chef;
      net.send(cid, { t: 'welcome', chef: p.chef, name: p.name });
      sfx.pop();
      refreshPlayers();
    }
  },
  onName(cid, name) {
    const p = players.find((x) => x.cid === cid);
    if (p && name) { p.name = String(name).slice(0, 12); p.customName = true; refreshPlayers(); }
  },
  onQuit(cid) { const p = players.find((x) => x.cid === cid); if (p && screen !== 'game') removePlayer(p); },
  onLeave(cid) {
    const p = players.find((x) => x.cid === cid);
    if (!p) return;
    p.connected = false; p.down = false;
    refreshPlayers();
    setTimeout(() => { if (!p.connected && screen !== 'game' && players.includes(p)) removePlayer(p); }, 30000);
  },
});

function uiFor(p) {
  if (screen === 'game' && cur) {
    const gi = cur.gamePlayers.indexOf(p);
    if (gi < 0) return { label: 'מחכים לסיבוב הבא', icon: 'wave', active: false, hint: '' };
    if (paused) return { label: 'הפסקה', icon: 'wave', active: false, hint: cur.game.title };
    if (cur.t < 0) return { label: 'מוכנים?', icon: 'wave', active: false, hint: cur.game.title };
    const u = (cur.inst.phone && safe(() => cur.inst.phone(gi))) || {};
    return { label: u.label || 'לחיצה!', icon: u.icon || 'hands', active: u.active !== false, hint: cur.game.title };
  }
  if (screen === 'lobby' && lobby) return { label: p.ready ? 'מוכנים!' : 'מוכנים?', icon: p.ready ? 'check' : 'hands', active: true, hint: lobby.game.title };
  if (modal || paused) return { label: focusLabel(), icon: 'next', active: true, hint: 'לחיצה – הבא · ארוכה – בחירה' };
  if (screen === 'results') return { label: focusLabel(), icon: 'next', active: true, hint: 'לחיצה – הבא · ארוכה – בחירה' };
  if (screen === 'settings') return { label: focusLabel(), icon: 'next', active: true, hint: 'לחיצה – הבא · ארוכה – בחירה' };
  return { label: GAMES[sel].title, icon: 'play', active: true, hint: 'לחיצה – המשחק הבא · ארוכה – מתחילים' };
}
function focusLabel() { return focusEl ? (focusEl.dataset.label || focusEl.textContent.trim()).slice(0, 18) : ''; }
function syncPhones() {
  for (const p of players) {
    if (!p.cid) continue;
    const u = uiFor(p);
    u.screen = screen;
    const key = JSON.stringify(u);
    if (key !== p.ui) { p.ui = key; net.send(p.cid, { t: 'ui', ...u }); }
  }
}
const safe = (fn, dflt) => { try { return fn(); } catch (e) { console.error(e); return dflt; } };

// ---------------------------------------------------------------- focus (TV remote / gamepad / keyboard)
function focusables() {
  const root = modal ? $('#modal') : paused ? $('#pause') : $('#scr-' + screen);
  if (!root) return [];
  return $$('[data-nav]', root).filter((el) => el.offsetParent !== null && !el.disabled);
}
function setFocus(el, silent) {
  if (focusEl === el) return;
  $$('.focus').forEach((n) => n.classList.remove('focus'));
  focusEl = el || null;
  if (focusEl) {
    focusEl.classList.add('focus');
    if (!silent) sfx.click();
    if (focusEl.classList.contains('card')) { sel = Number(focusEl.dataset.i); localStorage.setItem('bh-sel', String(sel)); }
  }
}
function moveFocus(dir) {
  const items = focusables();
  if (!items.length) return;
  if (!focusEl || !items.includes(focusEl)) { setFocus(items[0]); return; }
  const r0 = focusEl.getBoundingClientRect();
  const c0 = { x: r0.left + r0.width / 2, y: r0.top + r0.height / 2 };
  let bestEl = null, bestScore = Infinity;
  for (const el of items) {
    if (el === focusEl) continue;
    const r = el.getBoundingClientRect();
    const c = { x: r.left + r.width / 2, y: r.top + r.height / 2 };
    const dx = c.x - c0.x, dy = c.y - c0.y;
    let main, cross;
    if (dir === 'left') { main = -dx; cross = Math.abs(dy); }
    else if (dir === 'right') { main = dx; cross = Math.abs(dy); }
    else if (dir === 'up') { main = -dy; cross = Math.abs(dx); }
    else { main = dy; cross = Math.abs(dx); }
    if (main <= 4) continue;
    const score = main + cross * 2.2;
    if (score < bestScore) { bestScore = score; bestEl = el; }
  }
  if (bestEl) setFocus(bestEl);
  else if (focusEl) { focusEl.classList.remove('nudge'); void focusEl.offsetWidth; focusEl.classList.add('nudge'); }
}
function cycleFocus(d = 1) {
  const items = focusables();
  if (!items.length) return;
  const i = items.indexOf(focusEl);
  setFocus(items[(i + d + items.length) % items.length]);
}
function activate(el) {
  if (!el) return;
  el.classList.remove('pressed'); void el.offsetWidth; el.classList.add('pressed');
  doAct(el.dataset.act, el);
}

// ---------------------------------------------------------------- actions
function doAct(act, el) {
  if (!act) return;
  if (act !== 'pause') sfx.pop();
  switch (act) {
    case 'game': openLobby(Number(el.dataset.i)); break;
    case 'start': if (screen === 'lobby') startFromLobby(true); break;
    case 'menu': transition(null, () => go('menu')); break;
    case 'again': openLobby(sel, true); break;
    case 'next': openLobby((sel + 1) % GAMES.length); break;
    case 'settings': transition(null, () => go('settings')); break;
    case 'download': openURL('./download/'); break;
    case 'pause': if (screen === 'game' && !paused) pauseGame(); break;
    case 'resume': resumeGame(); break;
    case 'quit': quitGame(); break;
    case 'kick': { const p = players[Number(el.dataset.i)]; if (p) removePlayer(p); break; }
    case 'set': toggleSetting(el.dataset.key, el.dataset.val); break;
    case 'update': checkNow(true); toast('בודקים אם יש גרסה חדשה...'); break;
    case 'fullscreen': toggleFullscreen(); break;
    case 'exit': if (window.bhNative && window.bhNative.quit) window.bhNative.quit(); break;
    case 'modal': if (modal && modal.onPick) { const f = modal.onPick; f(el.dataset.val); } break;
    default: break;
  }
}
function openURL(url) {
  if (window.bhNative && window.bhNative.openURL) window.bhNative.openURL(new URL(url, 'https://israelb014.github.io/beit-hamischakim/').href);
  else window.open(url, '_blank', 'noopener');
}
function toggleFullscreen() {
  if (window.bhNative && window.bhNative.toggleFullscreen) return window.bhNative.toggleFullscreen();
  if (!document.fullscreenElement) document.documentElement.requestFullscreen?.().catch(() => {});
  else document.exitFullscreen?.();
}

// ---------------------------------------------------------------- input routing
const MENUISH = () => modal || paused || screen === 'menu' || screen === 'results' || screen === 'settings';
function onOk(src) {
  if (src.startsWith('phone:')) return;
  if (MENUISH()) { if (!locked() || modal || paused) activate(focusEl); }
}
function onNav(dir) {
  initAudio();
  if (screen === 'game' && !paused && !modal) return;
  if (screen === 'lobby' && !modal) {
    if (dir === 'left' || dir === 'right') { moveFocus(dir); return; }
    return;
  }
  moveFocus(dir);
}
function onBack(origin) {
  initAudio();
  if (modal) { closeModal(); return; }
  if (screen === 'game') {
    if (busy) return;
    if (paused) resumeGame(); else pauseGame();
    return;
  }
  if (origin === 'pause') return; // Start/Options outside a game: nothing
  if (screen === 'lobby' || screen === 'results' || screen === 'settings') { if (!busy) transition(null, () => go('menu')); }
  // menu: nothing — the app never closes itself
}

function onDown(src) {
  initAudio(); startMusic(null);
  let p = playerBySrc(src);
  const isPhone = src.startsWith('phone:');
  if (p && p.down && screen !== 'game') return;
  if (p) { p.down = true; p.holdStart = now(); p.holdFired = false; }
  if (modal || paused) { if (!isPhone) return; return; }
  if (screen === 'lobby') {
    if (busy) return;
    if (!p) {
      if (isPhone) return;
      p = addPlayer(src);
      if (!p) return;
      p.down = true; p.holdStart = now(); p.holdFired = false;
    }
    lobbyReady(p);
    return;
  }
  if (screen === 'game' && cur && cur.t >= 0) {
    const gi = cur.gamePlayers.indexOf(p);
    if (gi >= 0 && !cur.auto) safe(() => cur.inst.press(gi));
    return;
  }
  if (!isPhone && src !== 'key1' && !src.startsWith('pad') && MENUISH() && !locked()) activate(focusEl); // Space / A / L in menus
}
function onUp(src) {
  const p = playerBySrc(src);
  if (!p || !p.down) return;
  p.down = false;
  if (screen === 'game' && cur && cur.t >= 0 && !paused) {
    const gi = cur.gamePlayers.indexOf(p);
    if (gi >= 0 && cur.inst.release && !cur.auto) safe(() => cur.inst.release(gi));
  }
  if (p.holdFired || !src.startsWith('phone:')) return;
  // phone short tap in menus = next item
  if (screen === 'menu' && !modal) { const cards = $$('#cards .card'); setFocus(cards[(sel + 1) % cards.length]); }
  else if (MENUISH()) cycleFocus(1);
}
function updateHolds() {
  const t = now();
  for (const p of players) {
    if (!p.down || p.holdFired) continue;
    const held = (t - p.holdStart) / 1000;
    if (p.src.startsWith('phone:') && held >= HOLD && MENUISH() && !locked()) { p.holdFired = true; activate(focusEl); }
    // in the lobby, holding your button for 2s leaves the game
    if (screen === 'lobby' && held >= 2 && !p.cid) { p.holdFired = true; removePlayer(p); sfx.miss(); }
  }
}

const input = createInput({
  nav: onNav,
  ok: onOk,
  back: onBack,
  down: onDown,
  up: onUp,
  any: () => { initAudio(); },
  blur: () => { for (const p of players) if (p.down && !p.src.startsWith('phone:')) { onUp(p.src); } if (screen === 'game' && cur && !paused && cur.t > 0) pauseGame(); },
});
// the Capacitor backButton listener (registered at the very top) goes through the same de-duplication
backHandler = (origin) => input.back(origin);

// mouse / touch
stage.addEventListener('click', (e) => {
  initAudio();
  const el = e.target.closest('[data-act]');
  if (!el) return;
  if (busy) return;
  if (el.dataset.nav !== undefined) setFocus(el, true);
  activate(el);
});
stage.addEventListener('pointerover', (e) => {
  if (e.pointerType !== 'mouse') return;
  const el = e.target.closest('[data-nav]');
  if (el && focusables().includes(el)) setFocus(el, true);
});
// Tapping the game area = player 1's button (so a touch screen alone can play)
for (const c of [mini, $('#game')]) {
  c.addEventListener('pointerdown', (e) => { e.preventDefault(); if (screen === 'game' && cur && !paused) { const p = cur.gamePlayers[0]; if (p) { onDown(p.src); } } });
  c.addEventListener('pointerup', () => { if (screen === 'game' && cur) { const p = cur.gamePlayers[0]; if (p) onUp(p.src); } });
  c.addEventListener('pointercancel', () => { if (screen === 'game' && cur) { const p = cur.gamePlayers[0]; if (p) onUp(p.src); } });
}
document.addEventListener('visibilitychange', () => { if (document.hidden && screen === 'game' && cur && !paused) pauseGame(); });

// ---------------------------------------------------------------- screens
function go(s) {
  const prev = screen;
  screen = s;
  screenAt = prev ? now() : -1e9; // no input lock for the very first screen at boot
  paused = false;
  $('#pause').classList.add('hidden');
  $$('.screen').forEach((n) => n.classList.add('hidden'));
  ['#hud', '#ghud', '#countdown', '#mini', '#game'].forEach((q) => $(q).classList.add('hidden'));
  stage.classList.toggle('in-game', s === 'game');
  const el = $('#scr-' + s);
  if (el) { el.classList.remove('hidden'); el.classList.remove('enter'); void el.offsetWidth; el.classList.add('enter'); }
  if (s !== 'lobby') { demo = null; lobby = null; }
  if (s === 'menu') {
    renderCards(); renderSlots(); renderTools(); playSong('menu');
    setFocus($(`#cards .card[data-i="${sel}"]`) || focusables()[0], true);
  }
  if (s === 'settings') { renderSettings(); setFocus(focusables()[0], true); }
  players.forEach((p) => { p.down = false; });
  net.broadcast(infoMsg());
  return prev;
}

// Iris wipe between screens (inputs are locked while it runs)
function transition(color, fn) {
  if (busy) return;
  busy = true;
  const w = $('#wipe');
  w.style.setProperty('--wc', color || '#2a1a66');
  w.className = 'in';
  setTimeout(() => {
    try { fn(); } catch (e) { console.error(e); }
    w.className = 'out';
    setTimeout(() => { w.className = ''; busy = false; screenAt = now() - 200; }, 380);
  }, 330);
}

function toast(msg, chef) {
  const t = $('#toast');
  t.innerHTML = (chef != null ? `<span class="t-face">${chefFaceSVG(chef)}</span>` : '') + `<span>${esc(msg)}</span>`;
  t.classList.remove('hidden');
  t.style.animation = 'none'; void t.offsetWidth; t.style.animation = '';
  clearTimeout(toast.h); toast.h = setTimeout(() => t.classList.add('hidden'), 2400);
}

function renderSlots() {
  let h = '';
  for (let i = 0; i < 4; i++) {
    const p = players[i];
    h += p
      ? `<div class="mslot on ${p.connected ? '' : 'off'}" style="--c:${CHEFS[p.chef].color}"><div class="ring">${chefFaceSVG(p.chef)}</div><div class="nm">${esc(p.name)}</div><span class="src">${srcIcon(p.src)}</span><button class="kick" data-act="kick" data-i="${i}" aria-label="הסרה">${IC.close}</button></div>`
      : `<div class="mslot empty"><div class="ring">${IC.user}</div><div class="nm">פנוי</div></div>`;
  }
  $('#slots').innerHTML = h;
}
const starRow = (n, total = 3) => Array.from({ length: total }, (_, k) => `<i class="${k < n ? 'on' : ''}">${IC.star}</i>`).join('');
function renderCards() {
  $('#cards').innerHTML = GAMES.map((g, i) => `<button class="card" data-act="game" data-nav data-i="${i}" data-label="${esc(g.title)}" style="--c:${g.color}">
    <span class="card-art">${g.icon}</span><span class="card-title">${esc(g.title)}</span><span class="card-stars">${starRow(best[g.id] || 0)}</span></button>`).join('');
}
function renderTools() {
  const web = !isNativeShell();
  $('#tools').innerHTML = `<button class="tool" data-act="settings" data-nav data-label="הגדרות">${IC.gear}<span>הגדרות</span></button>` +
    (web ? `<a class="tool dl" href="./download/" target="_blank" rel="noopener" data-act="download" data-nav data-label="הורדת האפליקציה">${IC.download}<span>הורדת האפליקציה</span></a>` : '');
}
$('#menu-hint').innerHTML = `<span>${IC.remote}<b>חצים</b> ו־<b>OK</b> בוחרים</span><span>${IC.gamepad}<b>כפתור</b> מצטרף</span><span>${IC.keyboard}<kbd>רווח</kbd><kbd>A</kbd><kbd>L</kbd><kbd>Enter</kbd></span><span>${IC.phone}סורקים את הקוד</span>`;
// the download link is a real <a>; keep it from also triggering doAct
$('#tools').addEventListener('click', (e) => { const a = e.target.closest('a.tool'); if (a) e.stopPropagation(); });

// ---------------------------------------------------------------- settings screen
function renderSettings() {
  $('#set-title').innerHTML = `${IC.gear}<span>הגדרות</span>`;
  const seg = (key, opts) => `<div class="seg">${opts.map(([val, label, icon]) => `<button class="seg-b ${String(settings[key]) === val ? 'on' : ''}" data-act="set" data-key="${key}" data-val="${val}" data-nav data-label="${label}">${icon || ''}<span>${label}</span></button>`).join('')}</div>`;
  const rows = [
    [IC.easy, 'רמת קושי', seg('easy', [['true', 'קל', IC.easy], ['false', 'רגיל', IC.bolt]])],
    [IC.music, 'מוזיקה', seg('music', [['true', 'פועלת'], ['false', 'כבויה']])],
    [IC.sound, 'צלילים', seg('sound', [['true', 'פועלים'], ['false', 'כבויים']])],
  ];
  let actions = `<button class="pill-btn small" data-act="update" data-nav data-label="בדיקת עדכונים">${IC.update}<span>בדיקת עדכונים</span></button>`;
  if (!Capacitor.isNativePlatform()) actions += `<button class="pill-btn small" data-act="fullscreen" data-nav data-label="מסך מלא">${IC.expand}<span>מסך מלא</span></button>`;
  if (window.bhNative && window.bhNative.quit) actions += `<button class="pill-btn small ghost" data-act="exit" data-nav data-label="יציאה">${IC.exit}<span>יציאה מהמשחק</span></button>`;
  $('#set-list').innerHTML = rows.map(([ic, label, ctl]) => `<div class="set-row"><div class="set-label">${ic}<span>${label}</span></div>${ctl}</div>`).join('') + `<div class="set-actions">${actions}</div>`;
  $('#set-foot').innerHTML = `<button class="pill-btn ghost" data-act="menu" data-nav data-label="חזרה לתפריט">${IC.back}<span>חזרה לתפריט</span></button><span class="ver">גרסה ${APP_VERSION}</span>`;
}
function toggleSetting(key, val) {
  const v = val === 'true';
  settings[key] = v;
  saveSettings();
  if (key === 'music') setMusic(v);
  if (key === 'sound') setSound(v);
  const k = focusEl && focusEl.dataset.key, kv = focusEl && focusEl.dataset.val;
  renderSettings();
  setFocus($(`#set-list [data-key="${k}"][data-val="${kv}"]`) || focusables()[0], true);
}

// ---------------------------------------------------------------- lobby (how-to demo + join)
function openLobby(i, quick) {
  if (busy) return;
  sel = i; localStorage.setItem('bh-sel', String(i));
  const g = GAMES[i];
  transition(g.color, () => {
    go('lobby');
    lobby = { game: g, countAt: 0, startedAt: now() };
    players.forEach((p) => { p.ready = false; });
    $('#lb-title').textContent = g.title;
    $('#lb-icon').innerHTML = g.icon;
    $('#scr-lobby').style.setProperty('--c', g.color);
    $('#lb-how').innerHTML = `<span class="how-btn">${IC.button}</span><span>${esc(g.how || g.desc)}</span>`;
    $('#demo-badge').innerHTML = `${IC.play}<span>ככה משחקים</span>`;
    $('#btn-start').innerHTML = `${IC.play}<span>מתחילים!</span>`;
    $('#btn-start').dataset.label = 'מתחילים!';
    $('#btn-lb-back').innerHTML = `${IC.back}<span>תפריט</span>`;
    $('#btn-lb-back').dataset.label = 'תפריט';
    renderLobbySlots();
    makeDemo(g);
    setFocus($('#btn-start'), true);
    playSong(g.music || 'game');
    if (quick && players.length) players.forEach((p) => lobbyReady(p, true));
  });
}
function lobbyReady(p, silent) {
  if (!lobby) return;
  if (!p.ready) { p.ready = true; if (!silent) sfx.ready2(); }
  else if (!silent) sfx.pop();
  const t = now();
  if (!lobby.countAt) lobby.countAt = t + 3600;
  else lobby.countAt = Math.max(lobby.countAt, t + 2200);
  if (players.length && players.every((x) => x.ready)) lobby.countAt = Math.min(lobby.countAt, Math.max(t + 1600, lobby.countAt - 1500));
  renderLobbySlots();
}
function renderLobbySlots() {
  if (!lobby) return;
  let h = '';
  for (let i = 0; i < 4; i++) {
    const p = players[i];
    if (p) {
      h += `<div class="lslot on ${p.ready ? 'ready' : ''}" style="--c:${CHEFS[p.chef].color}"><div class="ring">${chefFaceSVG(p.chef)}<span class="ok">${IC.check}</span></div><div class="nm">${esc(p.name)}</div><div class="dev">${srcIcon(p.src)}${srcKey(p.src) ? `<kbd>${srcKey(p.src)}</kbd>` : ''}</div></div>`;
    } else {
      h += `<div class="lslot empty"><div class="ring"><span class="press">${IC.button}</span></div><div class="nm">לוחצים ומצטרפים</div><div class="dev">${IC.gamepad}${IC.keyboard}${IC.phone}</div></div>`;
    }
  }
  $('#lb-slots').innerHTML = h;
}
function updateLobby() {
  if (!lobby) return;
  const st = $('#lb-status');
  if (lobby.countAt) {
    const left = Math.max(0, (lobby.countAt - now()) / 1000);
    const total = 3.6;
    const frac = Math.min(1, left / total);
    const txt = Math.ceil(left);
    const key = 'c' + txt;
    if (st.dataset.k !== key) {
      st.dataset.k = key;
      st.innerHTML = `<div class="cd-ring"><svg viewBox="0 0 120 120"><circle cx="60" cy="60" r="50" class="rb"/><circle cx="60" cy="60" r="50" class="rf"/></svg><b>${txt}</b></div><span>מתחילים! עוד מישהו? לוחצים עכשיו</span>`;
      if (txt > 0 && txt <= 3) sfx.count();
    }
    const rf = st.querySelector('.rf');
    if (rf) rf.style.strokeDashoffset = String(314.16 * (1 - frac));
    if (left <= 0) startFromLobby(false);
  } else if (st.dataset.k !== 'wait') {
    st.dataset.k = 'wait';
    st.innerHTML = `<div class="wait-btn">${IC.button}</div><span>${players.length ? 'לוחצים על הכפתור כשמוכנים' : 'כל שחקן לוחץ על הכפתור שלו'}</span>`;
  }
}
function startFromLobby(viaButton) {
  if (!lobby || busy) return;
  if (!players.length) addPlayer('key1');
  if (!players.length) return;
  const g = lobby.game;
  lobby.countAt = 0;
  transition(g.color, () => startGame(sel));
}

// ---------------------------------------------------------------- demo (bots play a muted mini round)
function makeDemo(g) {
  const fake = [0, 1].map((k) => ({ chef: (players[k] ? players[k].chef : k === 0 ? 1 : 2), name: '', color: '', light: '', dark: '' }));
  fake.forEach((f) => { const c = CHEFS[f.chef]; f.color = c.color; f.light = c.light; f.dark = c.dark; f.name = c.name; });
  const api = { players: fake, W: 1920, H: 1080, sfx, tone, noise, easy: true, demo: true };
  let inst = null;
  try { inst = muted(() => g.create(api)); } catch (e) { console.error(e); }
  demo = { g, inst, t: 0, held: [false, false], flash: [0, 0], n: fake.length, chefs: fake.map((f) => f.chef) };
  $('#demo-presses').innerHTML = fake.map((f, k) => `<div class="dp" data-k="${k}" style="--c:${f.color}"><span class="dp-face">${chefFaceSVG(f.chef)}</span><span class="dp-btn">${IC.button}</span></div>`).join('');
}
function tickDemo(dt) {
  if (!demo || !demo.inst) return;
  const d = demo;
  d.t += dt;
  muted(() => {
    for (let k = 0; k < d.n; k++) {
      const want = !!safe(() => (d.inst.bot ? d.inst.bot(k, d.t, dt) : Math.random() < dt * 2), false);
      if (want && !d.held[k]) { safe(() => d.inst.press(k)); d.flash[k] = 1; }
      if (!want && d.held[k]) safe(() => d.inst.release && d.inst.release(k));
      d.held[k] = want;
    }
    safe(() => d.inst.update(dt, d.t));
    dctx.setTransform(0.5, 0, 0, 0.5, 0, 0);
    safe(() => d.inst.draw(dctx, d.t, dt));
  });
  const btns = $$('#demo-presses .dp');
  for (let k = 0; k < d.n; k++) {
    d.flash[k] = Math.max(0, d.flash[k] - dt * 4);
    const on = d.held[k] || d.flash[k] > 0.5;
    if (btns[k] && btns[k].classList.contains('on') !== on) btns[k].classList.toggle('on', on);
  }
  if (d.t > Math.min(32, (d.g.duration || 60) - 1) || d.inst.finished) makeDemo(d.g);
}

// ---------------------------------------------------------------- rounds
const COUNT = 3.2;
async function startGame(i) {
  sel = i; localStorage.setItem('bh-sel', String(i));
  const game = GAMES[i];
  if (!players.length) addPlayer('key1');
  const gamePlayers = [...players];
  if (game.prepare) { try { await game.prepare(); } catch (e) { console.error(e); } }
  const api = { players: gamePlayers.map((p) => ({ chef: p.chef, name: p.name, color: CHEFS[p.chef].color, light: CHEFS[p.chef].light, dark: CHEFS[p.chef].dark })), W: 1920, H: 1080, sfx, tone, noise, easy: settings.easy, demo: false };
  let inst;
  try { inst = game.create(api); } catch (err) { console.error(err); toast('אופס, המשחק לא נטען'); go('menu'); return; }
  cur = { game, inst, t: -COUNT, gamePlayers, shown: null, auto: !!window.__bhAuto, held: gamePlayers.map(() => false), scoreKey: '', ending: 0 };
  go('game');
  $('#mini').classList.remove('hidden'); $('#ghud').classList.remove('hidden'); buildHud();
  if (game.hudExtra) $('#hud').classList.remove('hidden');
  $('#countdown').classList.remove('hidden');
  playSong(game.music || 'game');
  duckMusic(false);
  setFocus(null, true);
}
function buildHud() {
  const c = cur;
  $('#gh-title').textContent = c.game.title;
  $('#gh-pause').innerHTML = IC.pause;
  c.team = typeof c.inst.team === 'function';
  $('#gh-players').innerHTML = c.gamePlayers.map((p) => `<div class="ghp ${c.team ? 'face-only' : ''}" style="--c:${CHEFS[p.chef].color}"><span class="f">${chefFaceSVG(p.chef)}</span>${c.team ? '' : '<b>0</b>'}</div>`).join('') +
    (c.team ? `<div class="gh-team"><b id="gh-team-n">0</b><span id="gh-team-stars"></span></div>` : '');
  c.teamKey = '';
}
function updateHud() {
  const c = cur;
  const left = Math.max(0, c.game.duration - Math.max(0, c.t));
  const frac = left / c.game.duration;
  const ring = $('#gh-ring');
  ring.style.strokeDashoffset = String(314.16 * (1 - frac));
  const secs = Math.ceil(left);
  const tEl = $('#gh-time');
  if (tEl.textContent !== String(secs)) { tEl.textContent = String(secs); $('#gh-timer').classList.toggle('low', left <= 10); }
  if (c.team) {
    const tm = safe(() => c.inst.team(), null);
    if (tm) {
      const k = tm.score + '/' + tm.goals.join(',');
      if (k !== c.teamKey) {
        c.teamKey = k;
        $('#gh-team-n').textContent = String(tm.score);
        $('#gh-team-stars').innerHTML = tm.goals.map((g) => `<i class="${tm.score >= g ? 'on' : ''}">${IC.star}</i>`).join('');
        const box = $('#gh-team-n').parentElement; box.classList.remove('bump'); void box.offsetWidth; box.classList.add('bump');
      }
    }
    return;
  }
  const scores = safe(() => c.inst.scores(), []) || [];
  const key = scores.join(',');
  if (key !== c.scoreKey) {
    const els = $$('#gh-players .ghp b');
    scores.forEach((s, i) => { if (els[i] && els[i].textContent !== String(s)) { els[i].textContent = String(s); const box = els[i].parentElement; box.classList.remove('bump'); void box.offsetWidth; box.classList.add('bump'); } });
    c.scoreKey = key;
  }
}
function pauseGame() {
  if (!cur || paused || screen !== 'game') return;
  paused = true;
  for (const p of players) if (p.down) { const gi = cur.gamePlayers.indexOf(p); p.down = false; if (gi >= 0 && cur.inst.release) safe(() => cur.inst.release(gi)); }
  $('#pause-ic').innerHTML = IC.pause;
  $('#btn-resume').innerHTML = `${IC.play}<span>המשך</span>`; $('#btn-resume').dataset.label = 'המשך';
  $('#btn-quit').innerHTML = `${IC.home}<span>חזרה לתפריט</span>`; $('#btn-quit').dataset.label = 'חזרה לתפריט';
  $('#pause').classList.remove('hidden');
  setFocus($('#btn-resume'), true);
  duckMusic(true);
  sfx.click();
  screenAt = now();
}
function resumeGame() {
  if (!paused) return;
  paused = false;
  $('#pause').classList.add('hidden');
  setFocus(null, true);
  duckMusic(false);
  last = now();
}
function quitGame() {
  paused = false;
  $('#pause').classList.add('hidden');
  duckMusic(false);
  endGame(false);
  transition(null, () => go('menu'));
}
function endGame(showResults) {
  if (!cur) return;
  const c = cur;
  cur = null;
  for (const p of players) p.down = false;
  if (showResults) {
    let res = { stars: 1, line: '' };
    res = safe(() => c.inst.result(), res) || res;
    const scores = safe(() => c.inst.scores(), []) || [];
    const stars = Math.max(1, Math.min(3, res.stars | 0));
    lastResult = { game: c.game, stars, line: res.line || '', scores, players: c.gamePlayers, newBest: stars > (best[c.game.id] || 0) };
    if (stars > (best[c.game.id] || 0)) { best[c.game.id] = stars; saveBest(); }
  }
  safe(() => c.inst.destroy && c.inst.destroy());
  if (showResults) transition(c.game.color, showResults_);
}
function tickGame(dt, draw = true) {
  const c = cur;
  if (paused) return drawGame(c, 0);
  const prevT = c.t;
  c.t += dt;
  if (c.t < 0.8) {
    const n = Math.ceil(-c.t);
    const label = n >= 1 ? String(n) : 'יאללה!';
    if (label !== c.shown) { c.shown = label; $('#countdown').innerHTML = `<span>${label}</span>`; n >= 1 ? sfx.count() : sfx.dish(); }
  } else if (c.shown !== null) { c.shown = null; $('#countdown').classList.add('hidden'); }
  const dur = c.game.duration;
  if (c.t >= 0 && !c.ending) {
    if (c.auto) {
      c.gamePlayers.forEach((p, k) => {
        const want = !!safe(() => (c.inst.bot ? c.inst.bot(k, c.t, dt) : Math.random() < dt * 3), false);
        if (want && !c.held[k]) safe(() => c.inst.press(k));
        if (!want && c.held[k]) safe(() => c.inst.release && c.inst.release(k));
        c.held[k] = want;
      });
    }
    safe(() => c.inst.update(dt, c.t));
    const left = dur - c.t;
    if (Math.ceil(left) !== Math.ceil(dur - prevT) && left <= 5 && left > 0) sfx.tick();
  }
  if (draw) drawGame(c, dt);
  if (!c.ending && (c.t >= dur || c.inst.finished)) {
    c.ending = now();
    sfx.timeUp();
    $('#countdown').classList.remove('hidden');
    $('#countdown').innerHTML = '<span class="end">!סיימנו</span>';
  }
  if (c.ending && now() - c.ending > 1300) endGame(true);
}
function drawGame(c, dt) {
  if (c.game.ownHud) {
    safe(() => c.inst.draw(null, Math.max(0, c.t), dt));
  } else {
    mctx.setTransform(pix, 0, 0, pix, 0, 0);
    safe(() => c.inst.draw(mctx, Math.max(0, c.t), dt));
    updateHud();
  }
}

// ---------------------------------------------------------------- results
function showResults_() {
  go('results');
  const r = lastResult;
  $('#scr-results').style.setProperty('--c', r.game.color);
  $('#res-game').innerHTML = `<span class="rg-icon">${r.game.icon}</span><span>${esc(r.game.title)}</span>`;
  $('#btn-again').innerHTML = `${IC.retry}<span>שוב!</span>`; $('#btn-again').dataset.label = 'שוב!';
  $('#btn-next').innerHTML = `${IC.next}<span>המשחק הבא</span>`; $('#btn-next').dataset.label = 'המשחק הבא';
  $('#btn-menu').innerHTML = `${IC.home}<span>תפריט</span>`; $('#btn-menu').dataset.label = 'תפריט';
  setFocus($('#btn-again'), true);
  const starsEl = $('#big-stars');
  starsEl.innerHTML = [0, 1, 2].map(() => `<div class="st">${IC.star}</div>`).join('');
  [0, 1, 2].forEach((k) => setTimeout(() => {
    const s = starsEl.children[k];
    if (!s || screen !== 'results') return;
    if (k < r.stars) { s.classList.add('on'); sfx.star(k); burstConfetti(560 + (k - 1) * 230); } else s.classList.add('off');
  }, 450 + k * 500));
  $('#res-bravo').textContent = ['', 'יפה מאוד!', 'כל הכבוד!', 'מושלם!'][r.stars];
  $('#res-line').textContent = r.line;
  const top = Math.max(...r.scores.map((x) => Number(x) || 0), 0);
  $('#res-players').innerHTML = r.players.map((p, i) => `<div class="rp" style="--c:${CHEFS[p.chef].color};--d:${i * 0.12}s">${chefFaceSVG(p.chef)}<b>${esc(p.name)}</b><span>${r.scores[i] ?? ''}</span>${r.players.length > 1 && top > 0 && Number(r.scores[i]) === top ? `<em>${IC.star}</em>` : ''}</div>`).join('');
  setTimeout(() => { if (screen === 'results') sfx.fanfare(); }, 250);
}
let confetti = [];
function burstConfetti(x = 960) {
  const cols = ['#ff5d8f', '#ffc93c', '#2ec4b6', '#4cc9f0', '#fff', '#8b5cf6'];
  for (let i = 0; i < 70; i++) confetti.push({ x: x + (Math.random() - 0.5) * 120, y: 250, vx: (Math.random() - 0.5) * 1500, vy: -300 - Math.random() * 900, r: Math.random() * 6, vr: (Math.random() - 0.5) * 14, c: cols[i % cols.length], w: 14 + Math.random() * 12, h: 8 + Math.random() * 8, life: 0 });
}
const cctx = $('#confetti').getContext('2d');
$('#confetti').width = 1920; $('#confetti').height = 1080;
function drawConfetti(dt) {
  if (!confetti.length) return;
  cctx.clearRect(0, 0, 1920, 1080);
  confetti = confetti.filter((p) => (p.life += dt) < 4 && p.y < 1200);
  for (const p of confetti) {
    p.vy += 900 * dt; p.vx *= 0.99; p.x += p.vx * dt; p.y += p.vy * dt; p.r += p.vr * dt;
    cctx.save(); cctx.translate(p.x, p.y); cctx.rotate(p.r); cctx.scale(1, Math.cos(p.r * 2));
    cctx.fillStyle = p.c; cctx.fillRect(-p.w / 2, -p.h / 2, p.w, p.h);
    cctx.restore();
  }
}

// ---------------------------------------------------------------- modal (updates)
function openModal({ icon, title, text, buttons, onPick }) {
  modal = { onPick };
  $('#modal-card').innerHTML = `<div class="m-ic">${icon || IC.update}</div><h2>${esc(title)}</h2><p id="m-text">${esc(text)}</p><div class="m-bar"><i id="m-bar"></i></div><div class="m-btns">${(buttons || []).map((b, k) => `<button class="pill-btn ${k ? 'ghost' : 'go'}" data-act="modal" data-val="${b.val}" data-nav data-label="${esc(b.label)}">${b.icon || ''}<span>${esc(b.label)}</span></button>`).join('')}</div>`;
  $('#modal').classList.remove('hidden');
  setFocus(focusables()[0], true);
}
function closeModal() {
  if (!modal) return;
  modal = null;
  $('#modal').classList.add('hidden');
  if (screen === 'menu') setFocus($(`#cards .card[data-i="${sel}"]`), true);
  else setFocus(focusables()[0], true);
}
const modalApi = {
  ask(version, text) {
    return new Promise((resolve) => {
      openModal({ title: 'יש גרסה חדשה!', text: text || `גרסה ${version} של בית המשחקים מחכה לכם.`, buttons: [{ val: 'yes', label: 'לעדכן עכשיו', icon: IC.update }, { val: 'no', label: 'אחר כך', icon: IC.close }], onPick: (v) => { if (v === 'no') { closeModal(); resolve(false); } else { $('#modal').classList.add('loading'); $('#modal .m-btns').style.display = 'none'; modal.onPick = null; resolve(true); } } });
    });
  },
  progress(pct, msg) {
    const bar = $('#m-bar'); if (bar) bar.style.width = Math.round(pct) + '%';
    if (msg) { const t = $('#m-text'); if (t) t.textContent = msg; }
  },
  close() { $('#modal').classList.remove('loading'); closeModal(); },
  toast,
  openURL,
};

// ---------------------------------------------------------------- loop & boot
let last = now();
let frames = 0;
function loop(t) {
  frames++;
  const dt = Math.min(0.05, Math.max(0, (t - last) / 1000));
  last = t;
  input.poll();
  updateHolds();
  if (screen === 'game' && cur) {
    const sc = Math.max(1, Math.min(8, window.__bhSpeed | 0 || 1)); // tests fast-forward whole rounds
    for (let k = 0; k < sc && cur; k++) tickGame(dt, k === sc - 1);
  }
  if (screen === 'lobby') { tickDemo(dt); updateLobby(); }
  if (screen === 'results') drawConfetti(dt);
  syncPhones();
  requestAnimationFrame(loop);
}

async function boot() {
  setSound(settings.sound); setMusic(settings.music);
  fit();
  stage.classList.toggle('web', !isNativeShell());
  try { await Promise.race([loadSprites(), new Promise((r) => setTimeout(r, 2500))]); } catch (e) { console.error(e); }
  go('menu');
  try { net.start(); } catch (e) { console.error(e); }
  requestAnimationFrame(loop);
  const kick = () => { initAudio(); setSound(settings.sound); setMusic(settings.music); startMusic(screen === 'menu' ? 'menu' : null); };
  addEventListener('pointerdown', kick, { once: true });
  addEventListener('keydown', kick, { once: true });
  addEventListener('gamepadconnected', kick, { once: true });
  if (Capacitor.isNativePlatform()) {
    kick();
    try { const { ScreenOrientation } = await import('@capacitor/screen-orientation'); await ScreenOrientation.lock({ orientation: 'landscape' }); } catch {}
  }
  setTimeout(() => { try { initUpdater(modalApi); } catch (e) { console.error(e); } }, 2500);
  const dev = params.get('play');
  if (dev) {
    const gi = GAMES.findIndex((g) => g.id === dev);
    const n = Math.max(1, Math.min(4, Number(params.get('players') || 1)));
    if (params.get('auto')) window.__bhAuto = true;
    for (let k = 0; k < n; k++) addPlayer(['key0', 'key1', 'key2', 'key3'][k]);
    if (gi >= 0) { sel = gi; if (params.get('lobby')) openLobby(gi); else startGame(gi); }
  }
}

// Test / automation hooks
window.__bh = {
  get screen() { return screen; }, get players() { return players; }, get cur() { return cur; }, get paused() { return paused; },
  get modal() { return !!modal; }, get focus() { return focusEl ? (focusEl.dataset.act || '') + ':' + (focusEl.dataset.i || focusEl.dataset.label || '') : ''; },
  get lobby() { return lobby; }, get busy() { return busy; },
  GAMES, startGame, openLobby, onDown, onUp, onBack, onNav, onOk, addPlayer, removePlayer, go,
  get frames() { return frames; },
  phone: {
    hello: (cid, msg = {}) => net.h.onHello(cid, msg), down: (cid) => net.h.onDown(cid), up: (cid) => net.h.onUp(cid),
    leave: (cid) => net.h.onLeave(cid), quit: (cid) => net.h.onQuit(cid),
  },
  setAuto(v) { window.__bhAuto = !!v; if (cur) cur.auto = !!v; },
  finish() { if (cur) cur.t = cur.game.duration; },
};
boot();

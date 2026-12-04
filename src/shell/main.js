// בית המשחקים — the shell: players join once (phone / gamepad / keyboard), pick a game from big cards,
// play a short round, see stars, back to the menu. Players stay connected between games.
import '../common/common.css';
import '../mitbach/host/host.css';
import './shell.css';
import QRCode from 'qrcode';
import { Capacitor } from '@capacitor/core';
import { CHEFS } from '../mitbach/game/data.js';
import { chefFaceSVG } from '../common/chefs.js';
import { UI } from '../common/art.js';
import { initAudio, sfx, tone, noise, setSound, setMusic, startMusic, setMusicMode } from '../common/audio.js';
import { controllerURL } from '../common/net.js';
import { HostNet } from './net-host.js';
import { face, text, rr, blob, OL } from '../games/kit.js';
import mitbach, { prepareMitbach } from '../games/mitbach.js';
import balloons from '../games/balloons.js';
import basket from '../games/basket.js';
import moles from '../games/moles.js';
import snap from '../games/snap.js';
import fishing from '../games/fishing.js';

const GAMES = [mitbach, balloons, moles, basket, snap, fishing];
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

// ------------------------------------------------------------ stage scaling
const stage = $('#stage');
const mini = $('#mini');
const mctx = mini.getContext('2d');
let pix = 1;
function fit() {
  const s = Math.min(innerWidth / 1920, innerHeight / 1080);
  stage.style.transformOrigin = '50% 50%';
  stage.style.transform = `translate(-50%, -50%) scale(${s})`;
  pix = Math.min(1, s * Math.min(devicePixelRatio || 1, 2));
  pix = Math.max(0.5, pix);
  mini.width = Math.round(1920 * pix); mini.height = Math.round(1080 * pix);
}
addEventListener('resize', fit);

// ------------------------------------------------------------ state
let players = []; // { chef, name, src, cid, connected, down, holdStart, holdFired, ui }
let screen = 'menu'; // menu | game | results
let sel = Number(localStorage.getItem('bh-sel') || 0) % GAMES.length;
let cur = null; // { game, inst, t, gamePlayers }
let resChoice = 'again';
let lastResult = null;
const HOLD = 0.8;
let screenAt = 0; // input lock right after a screen change, so mashing at the end of a round doesn't click things
const locked = () => performance.now() - screenAt < (screen === 'results' ? 1500 : 600);
let lastPadNav = 0;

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
  const p = { chef: c, name: (name || '').trim().slice(0, 12) || CHEFS[c].name, customName: !!(name && name.trim() && name.trim() !== CHEFS[chef]?.name), src, cid, connected: true, down: false, holdStart: 0, holdFired: false, ui: '' };
  players.push(p);
  sfx.join();
  toast(`${p.name} הצטרף!`);
  refreshPlayers();
  return p;
}
function removePlayer(p) {
  players = players.filter((x) => x !== p);
  if (p.cid) net.send(p.cid, { t: 'kicked' });
  refreshPlayers();
}
const playerBySrc = (src) => players.find((p) => p.src === src);
function refreshPlayers() { renderSlots(); net.broadcast(infoMsg()); }
function infoMsg() { return { t: 'info', taken: players.map((p) => p.chef), screen }; }

// ------------------------------------------------------------ phones
const net = new HostNet({
  onCode(code) {
    $('#room-code').textContent = code;
    QRCode.toString(controllerURL(code), { type: 'svg', margin: 0, errorCorrectionLevel: 'M', color: { dark: '#3b2416', light: '#ffffff' } }).then((svg) => ($('#qr').innerHTML = svg));
  },
  onStatus(s) {
    const n = $('#net-status');
    n.classList.toggle('online', s === 'online');
    n.querySelector('span').textContent = s === 'online' ? 'קוד חדר' : 'מתחבר...';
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
  onDown(cid) { inputDown('phone:' + cid); },
  onUp(cid) { inputUp('phone:' + cid); },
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
    setTimeout(() => { if (!p.connected && screen === 'menu' && players.includes(p)) removePlayer(p); }, 30000);
  },
});

function uiFor(p) {
  if (screen === 'game' && cur) {
    const gi = cur.gamePlayers.indexOf(p);
    if (gi < 0) return { label: 'מחכים לסיבוב הבא', icon: 'wave', active: false, hint: '' };
    if (cur.t < 0) return { label: 'מוכנים?', icon: 'wave', active: false, hint: cur.game.title };
    const u = (cur.inst.phone && cur.inst.phone(gi)) || {};
    return { label: u.label || 'לחיצה!', icon: u.icon || 'hands', active: u.active !== false, hint: cur.game.title };
  }
  if (screen === 'results') return { label: resChoice === 'again' ? 'שוב!' : 'לתפריט', icon: resChoice === 'again' ? 'retry' : 'next', active: true, hint: 'לחיצה – להחליף · ארוכה – לבחור' };
  return { label: GAMES[sel].title, icon: 'play', active: true, hint: 'לחיצה – המשחק הבא · ארוכה – מתחילים' };
}
function syncPhones() {
  for (const p of players) {
    if (!p.cid) continue;
    const u = uiFor(p);
    u.screen = screen;
    const key = JSON.stringify(u);
    if (key !== p.ui) { p.ui = key; net.send(p.cid, { t: 'ui', ...u }); }
  }
}

// ------------------------------------------------------------ input
// A "player source" is phone:<cid>, pad<N>, key0 (Space), key1 (Enter / TV remote OK), key2 (A), key3 (L)
function inputDown(src) {
  initAudio(); startMusic(screen === 'game' ? 'game' : 'menu');
  let p = playerBySrc(src);
  if (screen === 'menu') {
    if (!p) {
      if (src.startsWith('phone:')) return;
      if (src === 'key1') { confirm(); return; } // TV remote OK opens the game (joins when the round starts)
      p = addPlayer(src);
      return;
    }
    if (!src.startsWith('phone:')) { confirm(); return; }
  }
  if (!p) return;
  if (p.down && screen !== 'game') return;
  p.down = true; p.holdStart = performance.now(); p.holdFired = false;
  if (screen === 'game' && cur && cur.t >= 0) {
    const gi = cur.gamePlayers.indexOf(p);
    if (gi >= 0) cur.inst.press(gi);
  }
  if (screen === 'results' && !src.startsWith('phone:')) { p.holdFired = true; resConfirm(); }
}
function inputUp(src) {
  const p = playerBySrc(src);
  if (!p || !p.down) return;
  p.down = false;
  if (screen === 'game' && cur && cur.t >= 0) {
    const gi = cur.gamePlayers.indexOf(p);
    if (gi >= 0 && cur.inst.release) cur.inst.release(gi);
  }
  if (p.holdFired || !src.startsWith('phone:')) return;
  if (screen === 'menu') nav(1);
  if (screen === 'results') { resChoice = resChoice === 'again' ? 'menu' : 'again'; renderResChoice(); sfx.click(); }
}
function updateHolds() {
  const now = performance.now();
  for (const p of players) {
    if (!p.down || p.holdFired || !p.src.startsWith('phone:')) continue;
    if ((now - p.holdStart) / 1000 >= HOLD && screen !== 'game') {
      p.holdFired = true;
      if (screen === 'menu') confirm(); else if (screen === 'results') resConfirm();
    }
  }
}

function nav(d) {
  if (screen === 'menu') { sel = (sel + d + GAMES.length) % GAMES.length; sfx.pop(); renderCards(); }
  else if (screen === 'results') { resChoice = resChoice === 'again' ? 'menu' : 'again'; sfx.click(); renderResChoice(); }
}
function navDir(dir) { // dir: left/right/up/down (screen directions; RTL grid: index 0 is on the right)
  if (screen === 'menu') {
    const cols = 3;
    if (dir === 'left') nav(1);
    if (dir === 'right') nav(-1);
    if (dir === 'down' && sel + cols < GAMES.length) nav(cols);
    if (dir === 'up' && sel - cols >= 0) nav(-cols);
  } else if (screen === 'results' && (dir === 'left' || dir === 'right')) nav(1);
}
function confirm() {
  if (locked()) return;
  if (screen === 'menu') startGame(sel);
  else if (screen === 'results') resConfirm();
}
function back() {
  if (screen === 'game') { endGame(false); go('menu'); }
  else if (screen === 'results') go('menu');
  // in the menu "back" does nothing: the app never closes itself
}

// keyboard + TV remote (D-pad arrows, OK = Enter / keyCode 23, Back = Escape/Backspace/keyCode 4)
const KEYS = { Space: 'key0', Enter: 'key1', NumpadEnter: 'key1', KeyA: 'key2', KeyL: 'key3' };
addEventListener('keydown', (e) => {
  if (e.target && e.target.tagName === 'INPUT') return;
  let src = KEYS[e.code];
  if (!src && (e.key === 'Enter' || e.keyCode === 13 || e.keyCode === 23)) src = 'key1';
  if (src) { e.preventDefault(); if (!e.repeat) inputDown(src); return; }
  if (e.code === 'Escape' || e.code === 'Backspace' || e.key === 'GoBack' || e.key === 'BrowserBack' || e.keyCode === 4) { e.preventDefault(); back(); return; }
  const dir = { ArrowLeft: 'left', ArrowRight: 'right', ArrowUp: 'up', ArrowDown: 'down' }[e.key];
  if (dir) { e.preventDefault(); initAudio(); if (performance.now() - lastPadNav > 250) navDir(dir); }
});
addEventListener('keyup', (e) => {
  let src = KEYS[e.code];
  if (!src && (e.key === 'Enter' || e.keyCode === 13 || e.keyCode === 23)) src = 'key1';
  if (!src || (e.target && e.target.tagName === 'INPUT')) return;
  e.preventDefault();
  inputUp(src);
});
function releaseAll() { for (const p of players) if (p.down && !p.src.startsWith('phone:')) { p.down = false; p.holdFired = true; } }
addEventListener('blur', releaseAll);

// gamepads (DualSense etc., standard mapping): face buttons = the one button, D-pad/stick = menu, Options/Create = back
const padState = {};
function pollPads() {
  const pads = navigator.getGamepads ? navigator.getGamepads() : [];
  for (const gp of pads) {
    if (!gp) continue;
    const st = padState[gp.index] || (padState[gp.index] = { face: false, back: false, dirs: {} });
    const b = (i) => !!(gp.buttons[i] && gp.buttons[i].pressed);
    const faceBtn = b(0) || b(1) || b(2) || b(3);
    if (faceBtn && !st.face) inputDown('pad' + gp.index);
    if (!faceBtn && st.face) inputUp('pad' + gp.index);
    st.face = faceBtn;
    const bk = b(8) || b(9);
    if (bk && !st.back) back();
    st.back = bk;
    const ax = gp.axes || [];
    const dirs = { up: b(12) || ax[1] < -0.6, down: b(13) || ax[1] > 0.6, left: b(14) || ax[0] < -0.6, right: b(15) || ax[0] > 0.6 };
    for (const k in dirs) { if (dirs[k] && !st.dirs[k]) { lastPadNav = performance.now(); navDir(k); } st.dirs[k] = dirs[k]; }
  }
}

// mouse / touch
document.addEventListener('click', (e) => {
  initAudio();
  const card = e.target.closest('.card');
  if (card && screen === 'menu') { sel = Number(card.dataset.i); startGame(sel); return; }
  const b = e.target.closest('[data-act]');
  if (b) {
    sfx.click();
    if (b.dataset.act === 'again') { resChoice = 'again'; resConfirm(); }
    if (b.dataset.act === 'menu') go('menu');
    if (b.dataset.act === 'kick') { const p = players[Number(b.dataset.i)]; if (p) removePlayer(p); }
  }
  const f = document.activeElement;
  if (f && f !== document.body && f.blur) f.blur();
});
// tapping the game screen = player 1's button (so the browser version is playable without anything)
for (const c of [mini, $('#game')]) {
  c.addEventListener('pointerdown', (e) => { e.preventDefault(); if (screen === 'game' && cur) { const p = cur.gamePlayers[0]; if (p) inputDown(p.src); } });
  c.addEventListener('pointerup', () => { if (screen === 'game' && cur) { const p = cur.gamePlayers[0]; if (p) inputUp(p.src); } });
}

// ------------------------------------------------------------ screens
function go(s) {
  screen = s;
  screenAt = performance.now();
  $$('.screen').forEach((n) => n.classList.add('hidden'));
  ['#hud', '#countdown', '#mini', '#game'].forEach((q) => $(q).classList.add('hidden'));
  const el = $('#scr-' + s);
  if (el) { el.classList.remove('hidden'); el.style.animation = 'none'; void el.offsetWidth; el.style.animation = ''; }
  if (s === 'menu') { renderCards(); renderSlots(); setMusicMode('menu'); }
  players.forEach((p) => { p.down = false; });
  net.broadcast(infoMsg());
}

function toast(msg) {
  const t = $('#toast');
  t.textContent = msg; t.classList.remove('hidden');
  t.style.animation = 'none'; void t.offsetWidth; t.style.animation = '';
  clearTimeout(toast.h); toast.h = setTimeout(() => t.classList.add('hidden'), 2200);
}

const SRC_ICON = (src) => (src.startsWith('phone') ? UI.phone : src.startsWith('pad') ? UI.gamepad : UI.keyboard);
function renderSlots() {
  let h = '';
  for (let i = 0; i < 4; i++) {
    const p = players[i];
    h += p
      ? `<div class="slot on ${p.connected ? '' : 'off'}"><div class="ring">${chefFaceSVG(p.chef)}</div><div class="nm">${esc(p.name)}</div><div class="src">${SRC_ICON(p.src)}</div><button class="kick" data-act="kick" data-i="${i}" aria-label="הסרה">${UI.close}</button></div>`
      : `<div class="slot empty"><div class="ring"><div class="silhouette">${chefFaceSVG(i, { bg: false })}</div></div><div class="nm"></div></div>`;
  }
  $('#slots').innerHTML = h;
}
function renderCards() {
  $('#cards').innerHTML = GAMES.map((g, i) => `<div class="card ${i === sel ? 'sel' : ''}" data-i="${i}" style="--c:${g.color}">
    <div class="card-art">${g.icon}</div><div class="card-title">${esc(g.title)}</div><div class="card-desc">${esc(g.desc)}</div></div>`).join('');
}
$('#menu-hint').innerHTML = `<span>${UI.gamepad} חצים ו־OK בוחרים משחק</span><span>${UI.keyboard} <kbd>רווח</kbd><kbd>A</kbd><kbd>L</kbd> מצטרפים</span><span>${UI.phone} סורקים את הקוד</span>`;

// ------------------------------------------------------------ rounds
const COUNT = 3.2;
async function startGame(i) {
  sel = i; localStorage.setItem('bh-sel', String(i));
  const game = GAMES[i];
  if (!players.length) addPlayer('key1');
  const gamePlayers = [...players];
  if (game.id === 'mitbach') await prepareMitbach();
  const api = { players: gamePlayers.map((p) => ({ chef: p.chef, name: p.name, color: CHEFS[p.chef].color, light: CHEFS[p.chef].light, dark: CHEFS[p.chef].dark })), W: 1920, H: 1080, sfx, tone, noise };
  let inst;
  try { inst = game.create(api); } catch (err) { console.error(err); toast('אופס, המשחק לא נטען'); return; }
  cur = { game, inst, t: -COUNT, gamePlayers, shown: null };
  screen = 'game';
  $$('.screen').forEach((n) => n.classList.add('hidden'));
  if (game.ownHud) { $('#game').classList.remove('hidden'); $('#hud').classList.remove('hidden'); }
  else $('#mini').classList.remove('hidden');
  $('#countdown').classList.remove('hidden');
  setMusicMode('game');
  net.broadcast(infoMsg());
}
function endGame(showResults) {
  if (!cur) return;
  const c = cur;
  cur = null;
  if (showResults) {
    let res = { stars: 1, line: '' };
    try { res = c.inst.result() || res; } catch (e) { console.error(e); }
    let scores = [];
    try { scores = c.inst.scores() || []; } catch {}
    lastResult = { game: c.game, stars: Math.max(1, Math.min(3, res.stars | 0)), line: res.line || '', scores, players: c.gamePlayers };
  }
  try { c.inst.destroy && c.inst.destroy(); } catch {}
  if (showResults) showResults_();
}
function tickGame(dt) {
  const c = cur;
  const prevT = c.t;
  c.t += dt;
  // countdown
  if (c.t < 0.8) {
    const n = Math.ceil(-c.t);
    const label = n >= 1 ? String(n) : 'יאללה!';
    if (label !== c.shown) { c.shown = label; $('#countdown').innerHTML = `<span>${label}</span>`; n >= 1 ? sfx.count() : sfx.dish(); }
  } else if (c.shown !== null) { c.shown = null; $('#countdown').classList.add('hidden'); }
  const dur = c.game.duration;
  if (c.t >= 0) {
    try { c.inst.update(dt, c.t); } catch (e) { console.error(e); }
    const left = dur - c.t;
    if (Math.ceil(left) !== Math.ceil(dur - prevT) && left <= 5 && left > 0) sfx.tick();
  }
  if (c.game.ownHud) {
    try { c.inst.draw(null, c.t, dt); } catch (e) { console.error(e); }
  } else {
    mctx.setTransform(pix, 0, 0, pix, 0, 0);
    try { c.inst.draw(mctx, c.t, dt); } catch (e) { console.error(e); }
    mctx.setTransform(pix, 0, 0, pix, 0, 0);
    drawTopBar(mctx, c);
  }
  if (c.t >= dur || c.inst.finished) {
    sfx.timeUp();
    endGame(true);
  }
}
function drawTopBar(ctx, c) {
  const left = Math.max(0, c.game.duration - Math.max(0, c.t));
  // timer pill (right side, RTL)
  rr(ctx, 1920 - 330, 14, 300, 84, 42); blob(ctx, '#fffaf2', 6);
  const frac = left / c.game.duration;
  rr(ctx, 1920 - 312, 30, 160 * frac + 1, 52, 26); ctx.fillStyle = left <= 10 ? '#e8483b' : '#3dbb7b'; ctx.fill();
  text(ctx, `${Math.floor(left / 60)}:${String(Math.floor(left % 60)).padStart(2, '0')}`, 1920 - 90, 57, 46, OL, { stroke: null });
  text(ctx, c.game.title, 1920 - 420, 57, 50, '#fff', { align: 'right' });
  let scores = [];
  try { scores = c.inst.scores() || []; } catch {}
  c.gamePlayers.forEach((p, i) => {
    const x = 70 + i * 230;
    rr(ctx, x - 50, 18, 200, 76, 38); blob(ctx, CHEFS[p.chef].color, 6);
    face(ctx, p.chef, x, 56, 30);
    text(ctx, String(scores[i] ?? 0), x + 95, 57, 50, '#fff');
  });
}

// ------------------------------------------------------------ results
function showResults_() {
  go('results');
  const r = lastResult;
  $('#res-title').textContent = r.game.title;
  resChoice = 'again';
  renderResChoice();
  const starsEl = $('#big-stars');
  starsEl.innerHTML = [0, 1, 2].map(() => `<div class="st">${UI.star('#e6dccb')}</div>`).join('');
  [0, 1, 2].forEach((k) => setTimeout(() => {
    const s = starsEl.children[k];
    if (!s) return;
    if (k < r.stars) { s.innerHTML = UI.star('#ffd23f'); s.classList.add('on'); sfx.star(k); burstConfetti(); } else s.classList.add('off');
  }, 500 + k * 550));
  $('#res-line').textContent = r.line;
  $('#res-players').innerHTML = r.players.map((p, i) => `<div class="rp" style="--c:${CHEFS[p.chef].color}">${chefFaceSVG(p.chef)}<b>${esc(p.name)}</b><span>${r.scores[i] ?? ''}</span></div>`).join('');
  setTimeout(() => sfx.fanfare(), 300);
  burstConfetti();
}
function renderResChoice() {
  $('#btn-again').classList.toggle('sel', resChoice === 'again');
  $('#btn-menu').classList.toggle('sel', resChoice === 'menu');
}
function resConfirm() {
  if (screen !== 'results' || locked()) return;
  if (resChoice === 'again') startGame(sel); else go('menu');
}
let confetti = [];
function burstConfetti() {
  const cols = ['#e8483b', '#f2b318', '#3dbb7b', '#3c94dd', '#fff'];
  for (let i = 0; i < 100; i++) confetti.push({ x: 960 + (Math.random() - 0.5) * 400, y: 300, vx: (Math.random() - 0.5) * 1600, vy: -400 - Math.random() * 900, r: Math.random() * 6, vr: (Math.random() - 0.5) * 14, c: cols[i % cols.length], w: 14 + Math.random() * 12, h: 8 + Math.random() * 8, life: 0 });
}
const cctx = $('#confetti').getContext('2d');
$('#confetti').width = 1920; $('#confetti').height = 1080;
function drawConfetti(dt) {
  cctx.clearRect(0, 0, 1920, 1080);
  confetti = confetti.filter((p) => (p.life += dt) < 4 && p.y < 1200);
  for (const p of confetti) {
    p.vy += 900 * dt; p.vx *= 0.99; p.x += p.vx * dt; p.y += p.vy * dt; p.r += p.vr * dt;
    cctx.save(); cctx.translate(p.x, p.y); cctx.rotate(p.r); cctx.scale(1, Math.cos(p.r * 2));
    cctx.fillStyle = p.c; cctx.strokeStyle = OL; cctx.lineWidth = 2.5;
    cctx.fillRect(-p.w / 2, -p.h / 2, p.w, p.h); cctx.strokeRect(-p.w / 2, -p.h / 2, p.w, p.h);
    cctx.restore();
  }
}

// ------------------------------------------------------------ loop & boot
let last = performance.now();
function loop(now) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  pollPads();
  updateHolds();
  if (screen === 'game' && cur) tickGame(dt);
  if (screen === 'results') drawConfetti(dt);
  syncPhones();
  requestAnimationFrame(loop);
}

async function boot() {
  setSound(true); setMusic(true);
  fit();
  go('menu');
  net.start();
  requestAnimationFrame(loop);
  const kick = () => { initAudio(); setSound(true); setMusic(true); startMusic('menu'); removeEventListener('pointerdown', kick); removeEventListener('keydown', kick); };
  addEventListener('pointerdown', kick);
  addEventListener('keydown', kick);
  addEventListener('gamepadconnected', kick);
  if (Capacitor.isNativePlatform()) {
    try {
      const { App } = await import('@capacitor/app');
      App.addListener('backButton', () => back()); // registering a listener stops Android from closing the app
    } catch {}
    try { const { ScreenOrientation } = await import('@capacitor/screen-orientation'); await ScreenOrientation.lock({ orientation: 'landscape' }); } catch {}
  }
  prepareMitbach();
  window.__bh = { get screen() { return screen; }, get players() { return players; }, get cur() { return cur; }, startGame, inputDown, inputUp, back, go, GAMES };
}
boot();

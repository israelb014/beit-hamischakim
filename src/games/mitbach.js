// Game #1: מטבח בלגן — the original cooperative cooking game, wrapped as a library game.
// It draws into the shell's canvas like every other game; the order tickets are a small DOM HUD (#hud).
import { Engine, starsFor } from '../mitbach/game/engine.js';
import { LEVELS, ACTIONS, RECIPES } from '../mitbach/game/data.js';
import { FOOD, UI, ORDER_SPRITE, PART_SPRITE, svgURL } from '../common/art.js';
import { sfx } from '../common/audio.js';
import { Renderer } from '../mitbach/host/render.js';
import { loadSprites, rasterBG } from '../mitbach/host/sprites.js';
import { kitchenBG } from '../common/art.js';

const $ = (s) => document.querySelector(s);
const LV_KEY = 'bh-mitbach-level';
let ready = null;
let bgCache = null;

// Sprites + the two kitchen backgrounds are rasterised once and shared by every Renderer
// (the real round and the small lobby demo each get their own Renderer).
export function prepareMitbach() {
  if (!ready) {
    ready = loadSprites().then(async () => {
      const [a, b] = await Promise.all([rasterBG(kitchenBG('belt'), 1440, 810), rasterBG(kitchenBG('carousel'), 1440, 810)]);
      bgCache = { belt: a, carousel: b };
    });
  }
  return ready;
}

const icon = `<svg viewBox="0 0 200 200"><ellipse cx="100" cy="150" rx="78" ry="22" fill="#3b2416" opacity=".18"/>
<path d="M30,95 H170 L158,160 Q156,172 144,172 H56 Q44,172 42,160 Z" fill="#e8483b" stroke="#3b2416" stroke-width="9" stroke-linejoin="round"/>
<rect x="20" y="82" width="160" height="22" rx="11" fill="#ff7a6b" stroke="#3b2416" stroke-width="9"/>
<path d="M20,93 H6 M180,93 H194" stroke="#3b2416" stroke-width="12" stroke-linecap="round"/>
<path d="M70,70 Q60,50 72,34 M100,66 Q90,44 102,24 M130,70 Q120,50 132,34" fill="none" stroke="#fff" stroke-width="9" stroke-linecap="round" opacity=".9"/>
<circle cx="78" cy="130" r="9" fill="#3b2416"/><circle cx="122" cy="130" r="9" fill="#3b2416"/><path d="M84,148 Q100,160 116,148" fill="none" stroke="#3b2416" stroke-width="7" stroke-linecap="round"/></svg>`;

export default {
  id: 'mitbach',
  title: 'מטבח בלגן',
  desc: 'מבשלים יחד ומגישים מנות!',
  color: '#e8483b',
  duration: 110,
  hudExtra: true,
  music: 'funk',
  how: 'כל שף עומד ליד תחנה – לוחצים מהר כדי לחתוך, לבשל ולהגיש!',
  prepare: () => prepareMitbach(),
  icon,
  create(api) {
    prepareMitbach();
    const demo = !!api.demo;
    let li = demo ? 0 : Math.min(Number(localStorage.getItem(LV_KEY) || 0), LEVELS.length - 1);
    const engine = new Engine({ levelIndex: li, players: api.players.length, easy: api.easy !== false, seed: (Math.random() * 1e9) >>> 0 });
    engine.duration = 110;
    const renderer = new Renderer(document.createElement('canvas'));
    renderer.hintFor = () => '';
    renderer.setGame(engine, api.players);
    renderer.levelT = 0;
    const orderEls = new Map();
    if (!demo) {
      $('#orders').innerHTML = '';
      $('#banner').classList.add('hidden');
      $('.sp-star').innerHTML = UI.star();
    }

    function renderOrders() {
      if (demo) return;
      const wrap = $('#orders');
      const ids = new Set(engine.orders.map((o) => o.id));
      for (const [id, el] of orderEls) if (!ids.has(id)) { el.classList.add('out'); setTimeout(() => el.remove(), 500); orderEls.delete(id); }
      for (const o of engine.orders) {
        let el = orderEls.get(o.id);
        if (!el) {
          el = document.createElement('div');
          el.className = 'order';
          const parts = RECIPES[o.recipe].ingredients.map((g) => `<span data-type="${g.type}"><img alt="" src="${svgURL(FOOD[PART_SPRITE[g.type]])}"></span>`).join('');
          el.innerHTML = `<img class="dish" alt="" src="${svgURL(FOOD[ORDER_SPRITE[o.recipe]])}"><div class="parts">${parts}</div>`;
          wrap.appendChild(el);
          orderEls.set(o.id, el);
        }
        const got = [...o.parts];
        el.querySelectorAll('.parts span').forEach((s) => {
          const k = got.indexOf(s.dataset.type);
          if (k >= 0 || o.state === 'travel') { s.classList.add('ok'); if (k >= 0) got.splice(k, 1); } else s.classList.remove('ok');
        });
        el.classList.toggle('travel', o.state === 'travel');
      }
    }
    function updateScore() {
      if (demo) return;
      $('#score').textContent = engine.served;
      $('#mini-stars').innerHTML = engine.level.stars.map((th) => UI.star(engine.served >= th ? '#ffd23f' : '#e6dccb')).join('');
    }
    let lastTxt = '';
    function updateTimer() {
      return;
      const left = Math.max(0, engine.duration - engine.t);
      $('#timer-ring').style.strokeDashoffset = String(314.16 * (1 - left / engine.duration));
      const txt = `${Math.floor(left / 60)}:${String(Math.floor(left % 60)).padStart(2, '0')}`;
      if (txt !== lastTxt) { $('#timer-text').textContent = txt; lastTxt = txt; }
      $('#timer').classList.toggle('low', left <= 10);
    }
    updateScore();

    const inst = {
      finished: false,
      update(dt, t) {
        if (t >= 0) engine.update(dt);
        let dirty = false;
        for (const ev of engine.events) {
          renderer.onEvent(ev);
          switch (ev.type) {
            case 'press':
              if (ev.action === 'cut') sfx.chop();
              else if (ev.action === 'wash') sfx.bubble();
              else if (ev.action === 'cook' || ev.action === 'bake') ev.stir ? sfx.stir() : ev.progress >= 1 ? sfx.pop() : sfx.sizzle();
              else if (ev.action === 'assemble') sfx.assemble();
              break;
            case 'served': sfx.serve(); updateScore(); dirty = true; break;
            case 'order': dirty = true; sfx.pop(); break;
            case 'assembled': case 'burnt': dirty = true; break;
            case 'dishReady': sfx.dish(); dirty = true; break;
            case 'ready': sfx.ready(); break;
            case 'miss': case 'noPlate': sfx.miss(); break;
            case 'spawn': sfx.spawn(); break;
            case 'dock': sfx.dock(); break;
            case 'rotateStart': sfx.whoosh(); break;
            case 'rotateCount': sfx.tick(); break;
            case 'end': inst.finished = true; break;
          }
        }
        engine.events.length = 0;
        if (dirty) renderOrders();
      },
      draw(ctx, t, dt) {
        if (bgCache) renderer.bg = bgCache;
        renderer.drawTo(ctx, ctx.canvas.width / 1920, dt || 0);
      },
      press(i) { if (!engine.finished) engine.press(i); },
      // autoplay (lobby demo + tests): mash the button while there is something to do at your station
      bot(i, t) {
        const u = engine.uiFor(i);
        if (!u || !u.active) return false;
        return Math.floor(t * 9 + i * 0.37) % 2 === 0;
      },
      release() {},
      scores() { return api.players.map(() => engine.served); },
      team() { return { score: engine.served, goals: engine.level.stars }; },
      phone(i) { const u = engine.uiFor(i); return { label: ACTIONS[u.action].word, icon: ACTIONS[u.action].icon, active: u.active }; },
      result() {
        const s = starsFor(engine.level, engine.served);
        if (s > 0 && li < LEVELS.length - 1) localStorage.setItem(LV_KEY, String(li + 1));
        return { stars: Math.max(1, s), line: `הגשתם ${engine.served} מנות! (שלב ${li + 1})` };
      },
      destroy() { if (!demo) $('#orders').innerHTML = ''; },
    };
    return inst;
  },
};

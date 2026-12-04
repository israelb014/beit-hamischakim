// Shared toolkit for the canvas games: one art style for the whole library.
//
// ART STYLE (keep every game consistent):
//   • Bright, soft picture-book scenes; flat fills + one highlight; thick dark outline OL (#3b2416),
//     lineWidth ~6–9 on big shapes, 3–5 on small ones, round joins. No gradients-only shapes without outline.
//   • The 4 house characters (bear, chick, frog, cat in chef outfits) are the players: draw them with
//     critter() / face(). Player colours: api.players[i].color.
//   • Top 110px belong to the shell HUD (timer ring, scores, pause). Never put essential things there and
//     don't draw your own score boxes or timer — the HUD shows scores()/team().
//   • Big readable shapes (it's a TV seen from the sofa); every press gives instant feedback (squash, sound,
//     particles). No text needed to play; at most a couple of short Hebrew words.
//
// GAME MODULE INTERFACE (src/games/<id>.js, listed in registry.js):
//   export default {
//     id: 'tower', title: 'מגדל', color: '#ff8a3d',      // card colour
//     how: 'משפט אחד קצר לילדים',                          // shown under the lobby demo
//     duration: 75,                                       // seconds (60–110). The shell owns clock + countdown
//     music: 'bouncy',                                    // menu|bouncy|sunny|sea|race|night|funk
//     icon: '<svg viewBox="0 0 200 200">…</svg>',         // card art, same cartoon style
//     create(api) -> inst
//   }
//   api = { players: [{ chef, name, color, light, dark }], W: 1920, H: 1080, sfx, tone, noise,
//           easy: bool (default true – be generous), demo: bool (muted lobby demo, 2 bot players) }
//   inst = {
//     update(dt, t)           t = seconds since the round started
//     draw(ctx, t, dt)        ctx is scaled to a 1920x1080 world (RTL text helpers below)
//     press(i), release(i)    i = player index. ONE button per player (hold/release optional)
//     scores() -> number[]    per player, shown live in the HUD     (or team() -> { score, goals:[1★,2★,3★] })
//     result() -> { stars: 1..3, line: 'משפט קצר' }   stars never below 1 — there is no losing
//     bot(i, t, dt) -> bool   autoplay: return true while player i's button should be held. Used for the
//                             lobby demo and the automated tests, so it should play WELL (shows how to play).
//     phone(i) -> { label, icon }   optional label for phone controllers (icon: wave|check|play|bell|hands|knife)
//     finished                optional: set true to end the round early
//     destroy()               optional
//   }
import { sfx } from '../common/audio.js';
import { sprites } from '../mitbach/host/sprites.js';
import { CHEFS } from '../mitbach/game/data.js';
import { FUR } from '../common/chefs.js';

export const OL = '#3b2416';
export const W = 1920, H = 1080;
export const HUD_H = 110;
export const TAU = Math.PI * 2;
export const rand = (a, b) => a + Math.random() * (b - a);
export const randi = (a, b) => Math.floor(rand(a, b + 1));
export const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];
export const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
export const lerp = (a, b, t) => a + (b - a) * t;
export const ease = (t) => 1 - Math.pow(1 - clamp(t, 0, 1), 3);
export const easeOutBack = (t) => { t = clamp(t, 0, 1); const c = 1.7; return 1 + (c + 1) * Math.pow(t - 1, 3) + c * Math.pow(t - 1, 2); };
export const PALETTE = { sky: '#8fd3ff', grass: '#7fd36b', grassDark: '#4fa84a', sun: '#ffd23f', red: '#e8483b', orange: '#ff8a3d', yellow: '#ffd23f', green: '#3dbb7b', blue: '#3c94dd', purple: '#8b5cf6', pink: '#ff7eb6', wood: '#c98a4b', woodDark: '#8a5a3b', cream: '#fffaf2' };

export function rr(ctx, x, y, w, h, r) {
  ctx.beginPath();
  if (ctx.roundRect) ctx.roundRect(x, y, w, h, r); else ctx.rect(x, y, w, h);
}

// filled shape with thick cartoon outline
export function blob(ctx, fill, lw = 8) {
  ctx.fillStyle = fill; ctx.fill();
  if (lw > 0) { ctx.lineWidth = lw; ctx.strokeStyle = OL; ctx.lineJoin = 'round'; ctx.stroke(); }
}

export function circle(ctx, x, y, r, fill, lw = 8) {
  ctx.beginPath(); ctx.arc(x, y, Math.max(0.1, r), 0, TAU); blob(ctx, fill, lw);
}

export function ellipse(ctx, x, y, rx, ry, fill, lw = 8, rot = 0) {
  ctx.beginPath(); ctx.ellipse(x, y, Math.max(0.1, rx), Math.max(0.1, ry), rot, 0, TAU); blob(ctx, fill, lw);
}

export function shadow(ctx, x, y, rx, ry = rx * 0.22, a = 0.18) {
  ctx.beginPath(); ctx.ellipse(x, y, rx, ry, 0, 0, TAU); ctx.fillStyle = `rgba(0,0,0,${a})`; ctx.fill();
}

// white glossy highlight arc on a round shape
export function shine(ctx, x, y, r, a = 0.55) {
  ctx.beginPath(); ctx.ellipse(x - r * 0.35, y - r * 0.4, r * 0.22, r * 0.12, -0.7, 0, TAU);
  ctx.fillStyle = `rgba(255,255,255,${a})`; ctx.fill();
}

export function text(ctx, s, x, y, size = 64, fill = '#fff', { stroke = OL, align = 'center', weight = 900, lw } = {}) {
  ctx.font = `${weight} ${size}px Rubik, Arial, sans-serif`;
  ctx.textAlign = align; ctx.textBaseline = 'middle';
  ctx.direction = /^[+\-\d\s:×x.,%]+$/.test(String(s)) ? 'ltr' : 'rtl';
  if (stroke) { ctx.lineWidth = lw || Math.max(4, size / 7); ctx.strokeStyle = stroke; ctx.lineJoin = 'round'; ctx.strokeText(s, x, y); }
  ctx.fillStyle = fill; ctx.fillText(s, x, y);
}

// Round player portrait (the same art as the HTML menus). Falls back to a plain disc while loading.
export function face(ctx, chef, x, y, r, { ring = true } = {}) {
  const img = sprites['face' + (chef % 4)];
  if (img) {
    ctx.drawImage(img, x - r, y - r, r * 2, r * 2);
  } else {
    circle(ctx, x, y, r, CHEFS[chef % 4].color, Math.max(3, r / 10));
  }
  if (!ring) return;
}

// Full-body house character (bear / chick / frog / cat in chef outfits), feet at (x, y).
// h = height in px (sprite is 262 tall). opts: { bob, squash (0..1 press), jump (px), tilt (rad),
//   arms: 'down'|'up'|'wave'|'reach'|'cheer', flip, blink (bool), alpha }
export function critter(ctx, chef, x, y, h = 260, o = {}) {
  const id = chef % 4;
  const body = sprites['body' + id], head = sprites['head' + id];
  const sc = h / 262;
  const t = o.time ?? performance.now() / 1000;
  const sq = clamp(o.squash || 0, 0, 1);
  const sy = 1 + 0.02 * Math.sin(t * 3.2 + id) - 0.16 * sq;
  const sx = 1 - 0.012 * Math.sin(t * 3.2 + id) + 0.1 * sq;
  const jump = o.jump || 0;
  ctx.save();
  if (o.alpha != null) ctx.globalAlpha = o.alpha;
  ctx.translate(x, y);
  ctx.scale(sc * (o.flip ? -1 : 1), sc);
  shadow(ctx, 0, 0, 70 * Math.max(0.5, 1 - jump / 400), 15);
  ctx.translate(0, -jump / sc);
  if (o.tilt) ctx.rotate(o.tilt);
  ctx.scale(sx, sy);
  ctx.translate(-110, -252);
  const f = FUR[CHEFS[id].kind];
  const arms = o.arms || 'down';
  // arm angle: 0 = straight down, PI/2 = sideways (outward), PI = straight up
  const sw = Math.sin(t * 3 + id) * 0.05;
  const armAng = arms === 'up' ? [2.6, 2.6] : arms === 'wave' ? [0.3, 2.3 + Math.sin(t * 10) * 0.4] : arms === 'reach' ? [1.45, 1.45] : arms === 'cheer' ? [2.3 + Math.sin(t * 12) * 0.3, 2.3 - Math.sin(t * 12) * 0.3] : [0.32 + sw, 0.32 - sw];
  if (body) ctx.drawImage(body, 0, 0, 220, 262);
  else { rr(ctx, 60, 150, 100, 100, 30); blob(ctx, CHEFS[id].color, 5); }
  for (let k = 0; k < 2; k++) {
    const sx0 = k === 0 ? 76 : 144, sy0 = 172;
    const out = k === 0 ? -1 : 1;
    const a = armAng[k];
    const len = 54;
    const ex = sx0 + out * Math.sin(a) * len;
    const ey = sy0 + Math.cos(a) * len;
    ctx.beginPath(); ctx.moveTo(sx0, sy0); ctx.lineTo(ex, ey);
    ctx.lineCap = 'round'; ctx.lineWidth = 26; ctx.strokeStyle = OL; ctx.stroke();
    ctx.lineWidth = 16; ctx.strokeStyle = '#fffaf2'; ctx.stroke();
    ctx.beginPath(); ctx.arc(ex, ey, 13, 0, TAU); ctx.fillStyle = f.paw; ctx.fill(); ctx.lineWidth = 4.5; ctx.strokeStyle = OL; ctx.stroke();
  }
  const headDy = (1 - sy) * 90 + Math.sin(t * 3.2 + 1 + id) * 1.5;
  ctx.translate(110, 150 + headDy); ctx.rotate(Math.sin(t * 1.3 + id) * 0.03 + (o.headTilt || 0)); ctx.translate(-110, -150);
  if (head) ctx.drawImage(head, 0, 0, 220, 262);
  else circle(ctx, 110, 100, 60, f.fur, 5);
  if (o.blink || Math.sin(t * 0.9 + id * 2.1) > 0.995) {
    const frog = CHEFS[id].kind === 'frog';
    const eyes = { bear: [[88, 98], [132, 98]], chick: [[90, 100], [130, 100]], frog: [[72, 64], [148, 64]], cat: [[90, 102], [130, 102]] }[CHEFS[id].kind];
    for (const [ex, ey] of eyes) {
      ctx.beginPath(); ctx.ellipse(ex, ey, frog ? 15 : 9, frog ? 15 : 11, 0, 0, TAU); ctx.fillStyle = f.fur; ctx.fill();
      ctx.beginPath(); ctx.moveTo(ex - 8, ey + 1); ctx.quadraticCurveTo(ex, ey + 6, ex + 8, ey + 1); ctx.lineWidth = 4; ctx.strokeStyle = OL; ctx.lineCap = 'round'; ctx.stroke();
    }
  }
  ctx.restore();
}

// Name tag in the player's colour (use above a character when several players are on screen).
export function nameTag(ctx, name, x, y, color, size = 30) {
  ctx.save();
  ctx.font = `800 ${size}px Rubik, sans-serif`;
  const tw = ctx.measureText(name).width + size;
  rr(ctx, x - tw / 2, y - size * 0.7, tw, size * 1.4, size * 0.7);
  blob(ctx, color, 4);
  ctx.fillStyle = '#fff'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.direction = 'rtl';
  ctx.fillText(name, x, y + 1);
  ctx.restore();
}

// The "one button" glyph (same as in the lobby). pressed: 0..1. Draw it near a player's spot as a cue.
export function pressCue(ctx, x, y, r, color, pressed = 0, pulse = 0) {
  ctx.save();
  ctx.translate(x, y);
  const k = 1 + Math.sin(pulse * TAU) * 0.06;
  ctx.scale(k, k);
  const dy = pressed * r * 0.28;
  ctx.beginPath(); ctx.ellipse(0, r * 0.32, r, r * 0.42, 0, 0, TAU); blob(ctx, '#2d2a30', Math.max(3, r / 9));
  ctx.beginPath(); ctx.ellipse(0, -r * 0.05 + dy, r * 0.82, r * 0.36, 0, 0, Math.PI); ctx.lineTo(-r * 0.82, -r * 0.05 + dy);
  ctx.beginPath(); ctx.rect(-r * 0.82, -r * 0.05 + dy, r * 1.64, r * 0.3 - dy); ctx.fillStyle = shade(color, -0.25); ctx.fill();
  ctx.beginPath(); ctx.ellipse(0, r * 0.25, r * 0.82, r * 0.34, 0, 0, Math.PI); ctx.fillStyle = shade(color, -0.25); ctx.fill();
  ctx.beginPath(); ctx.ellipse(0, -r * 0.05 + dy, r * 0.82, r * 0.34, 0, 0, TAU); blob(ctx, color, Math.max(3, r / 10));
  ctx.beginPath(); ctx.ellipse(-r * 0.25, -r * 0.12 + dy, r * 0.25, r * 0.09, 0, 0, TAU); ctx.fillStyle = 'rgba(255,255,255,.6)'; ctx.fill();
  ctx.restore();
}

// Progress ring (e.g. a charge meter): frac 0..1
export function ring(ctx, x, y, r, frac, color, lw = 14, bg = 'rgba(255,255,255,.55)') {
  ctx.save();
  ctx.lineCap = 'round';
  ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.lineWidth = lw + 8; ctx.strokeStyle = OL; ctx.stroke();
  ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.lineWidth = lw; ctx.strokeStyle = bg; ctx.stroke();
  if (frac > 0) { ctx.beginPath(); ctx.arc(x, y, r, -Math.PI / 2, -Math.PI / 2 + TAU * clamp(frac, 0, 1)); ctx.lineWidth = lw; ctx.strokeStyle = color; ctx.stroke(); }
  ctx.restore();
}

// lighten (+) / darken (-) a #rrggbb colour
export function shade(hex, amt) {
  const n = parseInt(hex.slice(1), 16);
  let r = (n >> 16) & 255, g = (n >> 8) & 255, b = n & 255;
  const f = (c) => Math.round(amt < 0 ? c * (1 + amt) : c + (255 - c) * amt);
  r = f(r); g = f(g); b = f(b);
  return '#' + ((1 << 24) | (r << 16) | (g << 8) | b).toString(16).slice(1);
}

// ------------------------------------------------------------- backgrounds
export function sky(ctx, top = '#8fd3ff', bottom = '#dff4ff') {
  const g = ctx.createLinearGradient(0, 0, 0, H);
  g.addColorStop(0, top); g.addColorStop(1, bottom);
  ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
}

export function sun(ctx, x, y, r, t = 0) {
  ctx.save(); ctx.translate(x, y); ctx.rotate(t * 0.2);
  for (let i = 0; i < 12; i++) { ctx.rotate(TAU / 12); ctx.beginPath(); ctx.moveTo(r * 1.15, -10); ctx.lineTo(r * 1.5, 0); ctx.lineTo(r * 1.15, 10); ctx.closePath(); ctx.fillStyle = '#ffe27a'; ctx.fill(); }
  ctx.restore();
  circle(ctx, x, y, r, '#ffd23f', 7);
  shine(ctx, x, y, r, 0.45);
}

const CLOUD_PUFFS = [[0, 0, 46], [50, -36, 58], [116, -18, 50], [150, 12, 34], [70, 14, 42], [-34, 16, 30]];
export function cloud(ctx, x, y, s = 1) {
  // union of circles: outline pass first (thick, soft), then the white fill on top → no notches where arcs meet
  ctx.save(); ctx.translate(x, y); ctx.scale(s, s);
  ctx.lineWidth = 12; ctx.strokeStyle = 'rgba(59,36,22,0.16)';
  for (const [cx, cy, r] of CLOUD_PUFFS) { ctx.beginPath(); ctx.arc(cx, cy, r, 0, TAU); ctx.stroke(); }
  ctx.fillStyle = '#fff';
  for (const [cx, cy, r] of CLOUD_PUFFS) { ctx.beginPath(); ctx.arc(cx, cy, r, 0, TAU); ctx.fill(); }
  ctx.fillStyle = 'rgba(143,211,255,.22)';
  ctx.beginPath(); ctx.ellipse(60, 32, 98, 13, 0, 0, TAU); ctx.fill();
  ctx.restore();
}

// rolling hills band (parallax-able: pass an x offset)
export function hills(ctx, y, color, amp = 60, wl = 520, off = 0, lw = 6) {
  ctx.beginPath(); ctx.moveTo(0, H);
  for (let x = 0; x <= W + 20; x += 20) ctx.lineTo(x, y - Math.sin((x + off) / wl * TAU) * amp - Math.sin((x + off) / (wl * 0.37) * TAU) * amp * 0.25);
  ctx.lineTo(W, H); ctx.closePath();
  ctx.fillStyle = color; ctx.fill();
  if (lw) { ctx.lineWidth = lw; ctx.strokeStyle = 'rgba(59,36,22,.35)'; ctx.stroke(); }
}

export function grass(ctx, y, color = '#7fd36b', dark = '#4fa84a') {
  ctx.fillStyle = color; ctx.fillRect(0, y, W, H - y);
  ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(W, y); ctx.lineWidth = 8; ctx.strokeStyle = OL; ctx.stroke();
  ctx.strokeStyle = dark; ctx.lineWidth = 5; ctx.lineCap = 'round';
  for (let x = 20; x < W; x += 70) { ctx.beginPath(); ctx.moveTo(x, y + 30); ctx.lineTo(x + 10, y + 12); ctx.lineTo(x + 20, y + 30); ctx.stroke(); }
}

// ------------------------------------------------------------- effects
// tiny particle system: const fx = particles(); fx.burst(x,y,colors,n); fx.draw(ctx,dt)
export function particles() {
  let list = [];
  return {
    burst(x, y, colors = ['#ffd23f', '#e8483b', '#3dbb7b', '#3c94dd', '#fff'], n = 24, speed = 700, { gravity = 1400, size = 1, shape = 'dot' } = {}) {
      for (let i = 0; i < n; i++) {
        const a = Math.random() * TAU, v = speed * (0.3 + Math.random() * 0.7);
        list.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - speed * 0.4, life: 0, max: 0.8 + Math.random() * 0.6, c: colors[i % colors.length], r: (8 + Math.random() * 10) * size, g: gravity, shape, rot: Math.random() * TAU });
      }
    },
    sparkle(x, y, color = '#fff', n = 10) { this.burst(x, y, [color, '#fff'], n, 400, { gravity: 200, size: 0.7, shape: 'star' }); },
    draw(ctx, dt) {
      list = list.filter((p) => (p.life += dt) < p.max);
      for (const p of list) {
        p.vy += p.g * dt; p.x += p.vx * dt; p.y += p.vy * dt; p.rot += dt * 6;
        ctx.globalAlpha = 1 - p.life / p.max;
        if (p.shape === 'star') { star(ctx, p.x, p.y, p.r, p.c, 3, p.rot); }
        else { ctx.beginPath(); ctx.arc(p.x, p.y, p.r, 0, TAU); ctx.fillStyle = p.c; ctx.fill(); ctx.lineWidth = 3; ctx.strokeStyle = OL; ctx.stroke(); }
      }
      ctx.globalAlpha = 1;
    },
    get count() { return list.length; },
  };
}

export function star(ctx, x, y, r, fill = '#ffd23f', lw = 5, rot = 0) {
  ctx.save(); ctx.translate(x, y); ctx.rotate(rot);
  ctx.beginPath();
  for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + (i * Math.PI) / 5; const rr2 = i % 2 ? r * 0.45 : r; ctx.lineTo(Math.cos(a) * rr2, Math.sin(a) * rr2); }
  ctx.closePath(); blob(ctx, fill, lw);
  ctx.restore();
}

// floating "+1" texts
export function floaters() {
  let list = [];
  return {
    add(s, x, y, color = '#ffd23f', size = 72) { list.push({ s, x, y, color, size, t: 0 }); },
    draw(ctx, dt) {
      list = list.filter((f) => (f.t += dt) < 1);
      for (const f of list) { ctx.globalAlpha = 1 - f.t * f.t; text(ctx, f.s, f.x, f.y - f.t * 120, f.size * (1 + 0.25 * Math.sin(Math.min(1, f.t * 3) * Math.PI)), f.color); }
      ctx.globalAlpha = 1;
    },
  };
}

// screen shake helper: const sh = shaker(); sh.kick(10); in draw: sh.apply(ctx, dt) inside save/restore
export function shaker() {
  let amt = 0;
  return {
    kick(a) { amt = Math.max(amt, a); },
    apply(ctx, dt) { if (amt > 0.2) { ctx.translate((Math.random() - 0.5) * amt, (Math.random() - 0.5) * amt); amt *= Math.pow(0.002, dt); } },
  };
}

// stars helper: team total vs thresholds (always at least 1 star)
export function starsFrom(total, two, three) { return total >= three ? 3 : total >= two ? 2 : 1; }

// player lanes: x-centres for n players, laid out right-to-left (player 1 on the right, RTL)
export function lanes(n, pad = 120) {
  const w = (W - pad * 2) / n;
  return Array.from({ length: n }, (_, i) => W - pad - w * (i + 0.5));
}

export { sfx };

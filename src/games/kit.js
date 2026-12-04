// Shared helpers for the canvas mini-games.
//
// GAME MODULE INTERFACE (every file in src/games/*.js except kit.js / registry.js):
//   export default {
//     id: 'balloons', title: 'בלונים', desc: 'שורה קצרה לילדים', color: '#e8483b',
//     duration: 60,                       // seconds; the shell owns the clock + countdown
//     icon: '<svg viewBox="0 0 200 200">..</svg>',  // big card art (cartoon, thick #3b2416 outlines)
//     create(api) -> instance
//   }
//   api = { players: [{ chef, name, color, light, dark }], W: 1920, H: 1080, sfx, tone, noise }
//   instance = {
//     update(dt, t),          // t = seconds since start of round
//     draw(ctx, t),           // ctx is already scaled to a 1920x1080 world, direction rtl. Draw EVERYTHING
//                             // except the top 110px strip (the shell draws timer + player scores there).
//     press(i), release(i),   // i = player index (0..players.length-1). ONE button per player.
//     scores() -> number[],   // current score per player (shell shows them live)
//     result() -> { stars: 1..3, line: 'מילאתם 12 בלונים!' }   // stars never below 1: no losing!
//     phone(i) -> { label, icon }  (optional) label on the phone button; icon one of: wave, check, play, bell, hands, knife
//   }
import { sfx } from '../common/audio.js';

export const OL = '#3b2416';
export const W = 1920, H = 1080;
export const TAU = Math.PI * 2;
export const rand = (a, b) => a + Math.random() * (b - a);
export const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
export const lerp = (a, b, t) => a + (b - a) * t;
export const ease = (t) => 1 - Math.pow(1 - clamp(t, 0, 1), 3);

export function rr(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.roundRect ? ctx.roundRect(x, y, w, h, r) : ctx.rect(x, y, w, h);
}

// filled shape with thick cartoon outline
export function blob(ctx, fill, lw = 8) {
  ctx.fillStyle = fill; ctx.fill();
  ctx.lineWidth = lw; ctx.strokeStyle = OL; ctx.lineJoin = 'round'; ctx.stroke();
}

export function circle(ctx, x, y, r, fill, lw = 8) {
  ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); blob(ctx, fill, lw);
}

export function text(ctx, s, x, y, size = 64, fill = '#fff', { stroke = OL, align = 'center', weight = 900, lw } = {}) {
  ctx.font = `${weight} ${size}px Rubik, Arial, sans-serif`;
  ctx.textAlign = align; ctx.textBaseline = 'middle';
  ctx.direction = /^[+\d\s:]+$/.test(String(s)) ? 'ltr' : 'rtl';
  if (stroke) { ctx.lineWidth = lw || Math.max(4, size / 7); ctx.strokeStyle = stroke; ctx.lineJoin = 'round'; ctx.strokeText(s, x, y); }
  ctx.fillStyle = fill; ctx.fillText(s, x, y);
}

// simple cartoon animal face for player index (chef 0 bear, 1 chick, 2 frog, 3 cat)
export function face(ctx, chef, x, y, r, { happy = true } = {}) {
  const C = [['#c98a4b', '#e8b884'], ['#ffd23f', '#fff0b8'], ['#5fcf86', '#c9f2dc'], ['#9aa8b8', '#e6eef6']][chef % 4];
  ctx.save(); ctx.translate(x, y);
  const lw = Math.max(4, r / 9);
  // ears
  if (chef === 0) { circle(ctx, -r * 0.7, -r * 0.7, r * 0.32, C[0], lw); circle(ctx, r * 0.7, -r * 0.7, r * 0.32, C[0], lw); }
  if (chef === 3) {
    for (const s of [-1, 1]) { ctx.beginPath(); ctx.moveTo(s * r * 0.85, -r * 0.2); ctx.lineTo(s * r * 0.7, -r * 1.05); ctx.lineTo(s * r * 0.2, -r * 0.8); ctx.closePath(); blob(ctx, C[0], lw); }
  }
  if (chef === 2) { circle(ctx, -r * 0.45, -r * 0.75, r * 0.33, C[0], lw); circle(ctx, r * 0.45, -r * 0.75, r * 0.33, C[0], lw); }
  if (chef === 1) { ctx.beginPath(); ctx.moveTo(-r * 0.1, -r * 0.95); ctx.quadraticCurveTo(0, -r * 1.4, r * 0.2, -r * 0.95); blob(ctx, C[0], lw); }
  circle(ctx, 0, 0, r, C[0], lw);
  ctx.beginPath(); ctx.ellipse(0, r * 0.3, r * 0.55, r * 0.42, 0, 0, TAU); ctx.fillStyle = C[1]; ctx.fill();
  // eyes
  const ey = chef === 2 ? -r * 0.75 : -r * 0.15, ex = chef === 2 ? r * 0.45 : r * 0.35;
  for (const s of [-1, 1]) { circle(ctx, s * ex, ey, r * 0.16, '#fff', lw * 0.6); ctx.beginPath(); ctx.arc(s * ex, ey + r * 0.03, r * 0.08, 0, TAU); ctx.fillStyle = OL; ctx.fill(); }
  if (chef === 1) { ctx.beginPath(); ctx.moveTo(-r * 0.2, r * 0.15); ctx.lineTo(r * 0.2, r * 0.15); ctx.lineTo(0, r * 0.45); ctx.closePath(); blob(ctx, '#f28c28', lw * 0.6); }
  else { ctx.beginPath(); ctx.ellipse(0, r * 0.12, r * 0.13, r * 0.09, 0, 0, TAU); ctx.fillStyle = OL; ctx.fill(); }
  ctx.beginPath(); ctx.lineWidth = lw * 0.7; ctx.strokeStyle = OL; ctx.lineCap = 'round';
  if (happy) ctx.arc(0, r * 0.3, r * 0.25, 0.15 * Math.PI, 0.85 * Math.PI); else { ctx.moveTo(-r * 0.15, r * 0.45); ctx.lineTo(r * 0.15, r * 0.45); }
  ctx.stroke();
  ctx.restore();
}

// sky / grass style background helpers
export function sky(ctx, top = '#8fd3ff', bottom = '#dff4ff') {
  const g = ctx.createLinearGradient(0, 0, 0, H);
  g.addColorStop(0, top); g.addColorStop(1, bottom);
  ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
}

export function cloud(ctx, x, y, s = 1) {
  ctx.save(); ctx.translate(x, y); ctx.scale(s, s);
  ctx.beginPath();
  ctx.arc(0, 0, 50, Math.PI * 0.5, Math.PI * 1.5); ctx.arc(50, -40, 60, Math.PI, 0); ctx.arc(120, -20, 50, Math.PI * 1.2, Math.PI * 0.2); ctx.arc(70, 10, 40, 0, Math.PI); ctx.closePath();
  ctx.fillStyle = '#fff'; ctx.fill(); ctx.lineWidth = 6; ctx.strokeStyle = 'rgba(59,36,22,0.25)'; ctx.stroke();
  ctx.restore();
}

// tiny particle system: const fx = particles(); fx.burst(x,y,colors,n); fx.draw(ctx,dt)
export function particles() {
  let list = [];
  return {
    burst(x, y, colors = ['#ffd23f', '#e8483b', '#3dbb7b', '#3c94dd', '#fff'], n = 24, speed = 700) {
      for (let i = 0; i < n; i++) {
        const a = Math.random() * TAU, v = speed * (0.3 + Math.random() * 0.7);
        list.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - speed * 0.4, life: 0, max: 0.8 + Math.random() * 0.6, c: colors[i % colors.length], r: 8 + Math.random() * 10 });
      }
    },
    draw(ctx, dt) {
      list = list.filter((p) => (p.life += dt) < p.max);
      for (const p of list) {
        p.vy += 1400 * dt; p.x += p.vx * dt; p.y += p.vy * dt;
        ctx.globalAlpha = 1 - p.life / p.max;
        ctx.beginPath(); ctx.arc(p.x, p.y, p.r, 0, TAU); ctx.fillStyle = p.c; ctx.fill();
        ctx.lineWidth = 3; ctx.strokeStyle = OL; ctx.stroke();
      }
      ctx.globalAlpha = 1;
    },
  };
}

// floating "+1" texts
export function floaters() {
  let list = [];
  return {
    add(s, x, y, color = '#ffd23f', size = 72) { list.push({ s, x, y, color, size, t: 0 }); },
    draw(ctx, dt) {
      list = list.filter((f) => (f.t += dt) < 1);
      for (const f of list) { ctx.globalAlpha = 1 - f.t; text(ctx, f.s, f.x, f.y - f.t * 120, f.size * (1 + 0.2 * Math.sin(f.t * 8)), f.color); }
      ctx.globalAlpha = 1;
    },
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

// זוג! – attention game: press when the new card is the same as the previous one.
import { OL, W, H, TAU, rand, clamp, rr, blob, circle, text, face, particles, floaters, starsFrom, ease } from './kit.js';
import { tone } from '../common/audio.js';

const PICS = ['apple', 'sun', 'fish', 'star', 'heart', 'flower'];
const CARD_BG = { apple: '#ffe3e0', sun: '#fff6c8', fish: '#dcefff', star: '#fff0d0', heart: '#ffe0ee', flower: '#e3f7e6' };

function starPath(ctx, x, y, r) {
  ctx.beginPath();
  for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + (i * Math.PI) / 5; const rad = i % 2 ? r * 0.45 : r; ctx.lineTo(x + Math.cos(a) * rad, y + Math.sin(a) * rad); }
  ctx.closePath();
}

function drawPic(ctx, pic, s) {
  // drawn around (0,0), size ~ s
  const lw = Math.max(4, s / 14);
  switch (pic) {
    case 'apple':
      ctx.beginPath(); ctx.moveTo(0, -s * 0.35); ctx.bezierCurveTo(s * 0.6, -s * 0.65, s * 0.75, s * 0.3, s * 0.2, s * 0.55); ctx.quadraticCurveTo(0, s * 0.45, -s * 0.2, s * 0.55); ctx.bezierCurveTo(-s * 0.75, s * 0.3, -s * 0.6, -s * 0.65, 0, -s * 0.35); blob(ctx, '#e8483b', lw);
      ctx.beginPath(); ctx.moveTo(0, -s * 0.35); ctx.lineTo(s * 0.05, -s * 0.6); ctx.lineWidth = lw; ctx.strokeStyle = OL; ctx.stroke();
      ctx.beginPath(); ctx.ellipse(s * 0.22, -s * 0.55, s * 0.18, s * 0.08, -0.5, 0, TAU); blob(ctx, '#3dbb7b', lw * 0.7);
      ctx.beginPath(); ctx.ellipse(-s * 0.25, -s * 0.1, s * 0.07, s * 0.14, 0.4, 0, TAU); ctx.fillStyle = 'rgba(255,255,255,0.7)'; ctx.fill();
      break;
    case 'sun':
      ctx.lineWidth = lw; ctx.strokeStyle = OL; ctx.lineCap = 'round';
      for (let i = 0; i < 10; i++) { const a = (i * TAU) / 10; ctx.beginPath(); ctx.moveTo(Math.cos(a) * s * 0.42, Math.sin(a) * s * 0.42); ctx.lineTo(Math.cos(a) * s * 0.62, Math.sin(a) * s * 0.62); ctx.stroke(); }
      circle(ctx, 0, 0, s * 0.36, '#ffd23f', lw);
      for (const d of [-1, 1]) { ctx.beginPath(); ctx.arc(d * s * 0.12, -s * 0.06, s * 0.04, 0, TAU); ctx.fillStyle = OL; ctx.fill(); }
      ctx.beginPath(); ctx.arc(0, s * 0.05, s * 0.15, 0.2 * Math.PI, 0.8 * Math.PI); ctx.lineWidth = lw * 0.8; ctx.stroke();
      break;
    case 'fish':
      ctx.beginPath(); ctx.moveTo(s * 0.3, 0); ctx.lineTo(s * 0.62, -s * 0.28); ctx.lineTo(s * 0.62, s * 0.28); ctx.closePath(); blob(ctx, '#f28c28', lw);
      ctx.beginPath(); ctx.ellipse(-s * 0.05, 0, s * 0.45, s * 0.3, 0, 0, TAU); blob(ctx, '#ffa53d', lw);
      circle(ctx, -s * 0.25, -s * 0.06, s * 0.08, '#fff', lw * 0.6);
      ctx.beginPath(); ctx.arc(-s * 0.26, -s * 0.05, s * 0.04, 0, TAU); ctx.fillStyle = OL; ctx.fill();
      ctx.beginPath(); ctx.moveTo(0, -s * 0.22); ctx.quadraticCurveTo(s * 0.1, 0, 0, s * 0.22); ctx.lineWidth = lw * 0.7; ctx.strokeStyle = OL; ctx.stroke();
      break;
    case 'star':
      starPath(ctx, 0, s * 0.03, s * 0.58); blob(ctx, '#ffd23f', lw);
      for (const d of [-1, 1]) { ctx.beginPath(); ctx.arc(d * s * 0.1, 0, s * 0.04, 0, TAU); ctx.fillStyle = OL; ctx.fill(); }
      break;
    case 'heart':
      ctx.beginPath(); ctx.moveTo(0, s * 0.5); ctx.bezierCurveTo(-s * 0.7, 0, -s * 0.45, -s * 0.6, 0, -s * 0.25); ctx.bezierCurveTo(s * 0.45, -s * 0.6, s * 0.7, 0, 0, s * 0.5); blob(ctx, '#ff5c93', lw);
      ctx.beginPath(); ctx.ellipse(-s * 0.25, -s * 0.15, s * 0.07, s * 0.12, 0.6, 0, TAU); ctx.fillStyle = 'rgba(255,255,255,0.7)'; ctx.fill();
      break;
    case 'flower':
      ctx.beginPath(); ctx.moveTo(0, s * 0.1); ctx.lineTo(0, s * 0.62); ctx.lineWidth = lw * 1.3; ctx.strokeStyle = '#2f8f55'; ctx.stroke();
      for (let i = 0; i < 6; i++) { const a = (i * TAU) / 6; circle(ctx, Math.cos(a) * s * 0.25, -s * 0.08 + Math.sin(a) * s * 0.25, s * 0.17, '#b38cff', lw * 0.8); }
      circle(ctx, 0, -s * 0.08, s * 0.16, '#ffd23f', lw * 0.8);
      break;
  }
}

function card(ctx, x, y, w, h, pic, flip, glow) {
  // flip: 0..1 (0.5 = edge-on); show back for flip<0.5
  const sx = Math.abs(Math.cos(flip * Math.PI));
  ctx.save(); ctx.translate(x, y); ctx.scale(Math.max(0.02, sx), 1);
  if (glow) { ctx.shadowColor = '#ffd23f'; ctx.shadowBlur = 60; }
  rr(ctx, -w / 2, -h / 2, w, h, w * 0.1);
  if (flip < 0.5 && flip > 0) { blob(ctx, '#3c94dd', 10); ctx.shadowBlur = 0; starPath(ctx, 0, 0, w * 0.2); blob(ctx, '#ffd23f', 6); }
  else { blob(ctx, CARD_BG[pic] || '#fff', 10); ctx.shadowBlur = 0; drawPic(ctx, pic, w * 0.75); }
  ctx.restore();
}

export default {
  id: 'snap',
  title: 'זוג!',
  desc: 'אותה תמונה פעמיים? לוחצים מהר!',
  color: '#3c94dd',
  duration: 70,
  icon: `<svg viewBox="0 0 200 200"><g transform="rotate(-12 70 105)"><rect x="25" y="45" width="90" height="120" rx="12" fill="#ffe0ee" stroke="#3b2416" stroke-width="7"/><path d="M70,138 C38,112 50,80 70,96 C90,80 102,112 70,138 Z" fill="#ff5c93" stroke="#3b2416" stroke-width="6"/></g><g transform="rotate(10 130 105)"><rect x="85" y="45" width="90" height="120" rx="12" fill="#ffe0ee" stroke="#3b2416" stroke-width="7"/><path d="M130,138 C98,112 110,80 130,96 C150,80 162,112 130,138 Z" fill="#ff5c93" stroke="#3b2416" stroke-width="6"/></g></svg>`,
  create(api) {
    const n = api.players.length;
    const scores = new Array(n).fill(0);
    const bounce = new Array(n).fill(0);
    const wobble = new Array(n).fill(0);
    const fx = particles(), fl = floaters();
    let cur = PICS[Math.floor(rand(0, PICS.length))];
    let prev = null;
    let flipT = 1, clock = 1.6, match = false, claimed = [], banner = 0, total = 0, sinceMatch = 0;
    const xs = Array.from({ length: n }, (_, i) => W / 2 + ((n - 1) / 2 - i) * 380);

    function nextCard() {
      prev = cur;
      sinceMatch++;
      const same = prev && (Math.random() < 0.33 || sinceMatch >= 4);
      if (same) { sinceMatch = 0; } else { let c; do c = PICS[Math.floor(rand(0, PICS.length))]; while (c === prev); cur = c; }
      match = !!same; claimed = []; flipT = 0;
      tone({ f: 500, f2: 700, type: 'triangle', dur: 0.07, vol: 0.12 });
    }

    return {
      update(dt) {
        clock -= dt; flipT = Math.min(1, flipT + dt * 3.5); banner = Math.max(0, banner - dt);
        for (let i = 0; i < n; i++) { bounce[i] = Math.max(0, bounce[i] - dt * 3); wobble[i] = Math.max(0, wobble[i] - dt * 2.5); }
        if (clock <= 0) { clock = match && claimed.length ? 1.9 : 1.6; nextCard(); }
      },
      draw(ctx, t) {
        const dt = Math.min(0.05, t - (this._lt ?? t)); this._lt = t;
        const g = ctx.createLinearGradient(0, 0, 0, H); g.addColorStop(0, '#6ec1ff'); g.addColorStop(1, '#c7e8ff');
        ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
        ctx.fillStyle = 'rgba(255,255,255,0.18)';
        for (let i = 0; i < 12; i++) { ctx.beginPath(); ctx.arc((i * 210 + t * 20) % (W + 200) - 100, 200 + ((i * 137) % 600), 40 + (i % 3) * 20, 0, TAU); ctx.fill(); }
        // table
        ctx.beginPath(); rr(ctx, 160, 150, W - 320, 640, 60); blob(ctx, '#3dbb7b', 10);
        ctx.beginPath(); rr(ctx, 190, 180, W - 380, 580, 44); ctx.lineWidth = 6; ctx.strokeStyle = 'rgba(255,255,255,0.35)'; ctx.stroke();
        text(ctx, 'אותה תמונה פעמיים? לוחצים!', W / 2, 225, 58, '#fff');
        // previous card (to the right, RTL "before")
        if (prev) { text(ctx, 'קודם', 1480, 330, 44, '#fff'); card(ctx, 1480, 520, 220, 290, prev, 1, false); }
        const pop = 1 + (match && claimed.length ? 0.06 * Math.sin(t * 20) * (banner > 0 ? 1 : 0) : 0);
        ctx.save(); ctx.translate(W / 2, 500); ctx.scale(pop, pop);
        card(ctx, 0, 0, 330, 440, cur, flipT, match && claimed.length > 0);
        ctx.restore();
        // timer dots for next flip
        ctx.beginPath(); rr(ctx, W / 2 - 160, 745, 320, 22, 11); blob(ctx, '#fff', 5);
        ctx.beginPath(); rr(ctx, W / 2 - 157, 748, 314 * clamp(clock / 1.6, 0, 1), 16, 8); ctx.fillStyle = '#ffd23f'; ctx.fill();
        if (banner > 0) {
          const k = 1 + ease((1.2 - banner) * 4) * 0.2;
          ctx.save(); ctx.translate(W / 2 - 520, 420); ctx.rotate(-0.12); ctx.scale(k, k);
          text(ctx, 'זוג!', 0, 0, 170, '#ffd23f', { lw: 18 });
          ctx.restore();
        }
        // players
        for (let i = 0; i < n; i++) {
          const p = api.players[i];
          const x = xs[i], y = 945 - Math.sin(bounce[i] * Math.PI) * 50;
          const wx = Math.sin(wobble[i] * 30) * 18 * wobble[i];
          ctx.beginPath(); rr(ctx, x - 170, 860, 340, 180, 46); blob(ctx, p.color, 8);
          face(ctx, p.chef, x + 70 + wx, y, 58, { happy: wobble[i] <= 0 });
          text(ctx, String(scores[i]), x - 70, 950, 96, '#fff');
          const rank = claimed.indexOf(i);
          if (rank >= 0 && match) text(ctx, rank === 0 ? '+2' : '+1', x + 70, 850, 50, '#ffd23f');
        }
        fx.draw(ctx, dt); fl.draw(ctx, dt);
      },
      press(i) {
        if (i >= n) return;
        bounce[i] = 1;
        if (match && flipT > 0.5 && !claimed.includes(i)) {
          const pts = claimed.length === 0 ? 2 : 1;
          claimed.push(i); scores[i] += pts; total += 1;
          if (claimed.length === 1) { banner = 1.2; [784, 988, 1319].forEach((f, k) => tone({ f, type: 'triangle', dur: 0.18, vol: 0.25, at: k * 0.07 })); }
          else tone({ f: 1175, type: 'sine', dur: 0.15, vol: 0.2 });
          fx.burst(W / 2, 500, ['#ffd23f', '#fff', '#ff5c93', '#3dbb7b'], 30);
          fl.add('+' + pts, xs[i], 820, '#ffd23f');
        } else if (!claimed.includes(i)) {
          wobble[i] = 1;
          tone({ f: 240, f2: 200, type: 'triangle', dur: 0.09, vol: 0.12 });
        }
      },
      release() {},
      scores() { return scores.slice(); },
      result() {
        const matches = Math.round(70 / 1.6 / 3); // ~14 matches per round
        const two = Math.min(5 * n, Math.round(matches * n * 0.35));
        const three = Math.min(9 * n, Math.round(matches * n * 0.65));
        return { stars: starsFrom(total, Math.max(2, two), Math.max(3, three)), line: `מצאתם ${total} זוגות!` };
      },
      phone() { return { label: 'זוג!', icon: 'check' }; },
    };
  },
};

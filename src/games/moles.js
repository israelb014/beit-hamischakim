// חפרפרות – reaction game: bonk your mole when it pops up in your hole.
import { OL, W, H, TAU, rand, clamp, rr, blob, circle, text, face, particles, floaters, starsFrom, lanes, sfx } from './kit.js';
import { tone, noise } from '../common/audio.js';

const HOLE_Y = 700;

function drawMole(ctx, x, y, up, gold, bonked, t) {
  // up: 0..1 how far out of the hole
  if (up <= 0) return;
  ctx.save();
  // clip above hole line
  ctx.beginPath(); ctx.rect(x - 200, 0, 400, y + 10); ctx.clip();
  const my = y + 180 - up * 190;
  const body = gold ? '#ffd23f' : '#9b6a43';
  const belly = gold ? '#fff3b0' : '#d9b08c';
  ctx.beginPath(); ctx.ellipse(x, my + 40, 95, 120, 0, 0, TAU); blob(ctx, body, 8);
  ctx.beginPath(); ctx.ellipse(x, my + 70, 60, 70, 0, 0, TAU); ctx.fillStyle = belly; ctx.fill();
  // eyes
  if (bonked) {
    ctx.lineWidth = 7; ctx.strokeStyle = OL; ctx.lineCap = 'round';
    for (const s of [-1, 1]) { const ex = x + s * 34, ey = my - 20; ctx.beginPath(); ctx.moveTo(ex - 12, ey - 12); ctx.lineTo(ex + 12, ey + 12); ctx.moveTo(ex + 12, ey - 12); ctx.lineTo(ex - 12, ey + 12); ctx.stroke(); }
  } else {
    for (const s of [-1, 1]) { circle(ctx, x + s * 34, my - 20, 16, '#fff', 5); ctx.beginPath(); ctx.arc(x + s * 34, my - 17, 8, 0, TAU); ctx.fillStyle = OL; ctx.fill(); }
  }
  // nose + teeth
  circle(ctx, x, my + 10, 18, '#ff8fa3', 6);
  ctx.beginPath(); rr(ctx, x - 14, my + 30, 28, 20, 4); blob(ctx, '#fff', 4);
  // cheeks
  ctx.fillStyle = 'rgba(255,120,140,0.5)';
  for (const s of [-1, 1]) { ctx.beginPath(); ctx.arc(x + s * 62, my + 14, 13, 0, TAU); ctx.fill(); }
  if (gold) { // crown sparkle
    ctx.beginPath(); ctx.moveTo(x - 40, my - 75); ctx.lineTo(x - 40, my - 115); ctx.lineTo(x - 20, my - 92); ctx.lineTo(x, my - 125); ctx.lineTo(x + 20, my - 92); ctx.lineTo(x + 40, my - 115); ctx.lineTo(x + 40, my - 75); ctx.closePath(); blob(ctx, '#ffb000', 6);
  }
  ctx.restore();
  if (bonked) { // spinning stars
    for (let k = 0; k < 3; k++) {
      const a = t * 6 + (k * TAU) / 3;
      star(ctx, x + Math.cos(a) * 80, my - 90 + Math.sin(a) * 22, 18);
    }
  }
}

function star(ctx, x, y, r) {
  ctx.beginPath();
  for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + (i * Math.PI) / 5; const rad = i % 2 ? r * 0.45 : r; ctx.lineTo(x + Math.cos(a) * rad, y + Math.sin(a) * rad); }
  ctx.closePath(); blob(ctx, '#ffd23f', 4);
}

function mallet(ctx, x, y, swing) {
  // swing 0 = raised, 1 = down
  ctx.save();
  ctx.translate(x + 150, y - 60);
  ctx.rotate(-0.9 + swing * 1.5);
  ctx.beginPath(); rr(ctx, -12, -20, 24, 210, 10); blob(ctx, '#c98a4b', 6);
  ctx.beginPath(); rr(ctx, -70, 170, 140, 80, 24); blob(ctx, '#e8483b', 7);
  ctx.beginPath(); rr(ctx, -70, 190, 140, 20, 6); ctx.fillStyle = '#fff'; ctx.fill();
  ctx.restore();
}

export default {
  id: 'moles',
  title: 'חפרפרות',
  desc: 'חפרפרת קופצת? לוחצים ומכים!',
  color: '#3dbb7b',
  duration: 60,
  icon: `<svg viewBox="0 0 200 200"><rect x="0" y="120" width="200" height="80" fill="#5fcf86"/><ellipse cx="100" cy="150" rx="70" ry="24" fill="#6b3f22" stroke="#3b2416" stroke-width="7"/><path d="M48,150 Q48,60 100,60 Q152,60 152,150 Z" fill="#9b6a43" stroke="#3b2416" stroke-width="7"/><circle cx="82" cy="96" r="9" fill="#3b2416"/><circle cx="118" cy="96" r="9" fill="#3b2416"/><circle cx="100" cy="114" r="11" fill="#ff8fa3" stroke="#3b2416" stroke-width="5"/><rect x="92" y="124" width="16" height="12" fill="#fff" stroke="#3b2416" stroke-width="3"/><g transform="rotate(-30 150 50)"><rect x="140" y="30" width="16" height="100" rx="6" fill="#c98a4b" stroke="#3b2416" stroke-width="5"/><rect x="118" y="10" width="60" height="38" rx="12" fill="#e8483b" stroke="#3b2416" stroke-width="6"/></g></svg>`,
  create(api) {
    const n = api.players.length;
    const xs = lanes(n);
    const holes = xs.map((x) => ({ x, up: 0, state: 'down', timer: 0, gold: false, bonked: false, swing: 0, given: 0 }));
    const scores = new Array(n).fill(0);
    const fx = particles(), fl = floaters();
    let next = 1.0, total = 0, time = 0;
    const flowers = Array.from({ length: 26 }, () => ({ x: rand(0, W), y: rand(480, H), c: ['#fff', '#ffd23f', '#ff8fa3'][Math.floor(rand(0, 3))] }));

    function spawn() {
      const free = holes.map((h, i) => i).filter((i) => holes[i].state === 'down');
      if (!free.length) return;
      // fairness: prefer holes that were given fewer moles
      free.sort((a, b) => holes[a].given - holes[b].given + rand(-0.6, 0.6));
      const count = n > 1 && Math.random() < 0.3 ? 2 : 1;
      for (let k = 0; k < Math.min(count, free.length); k++) {
        const h = holes[free[k]];
        h.state = 'rising'; h.timer = 1.1 + rand(-0.1, 0.25); h.gold = Math.random() < 0.12; h.bonked = false; h.given++;
        tone({ f: 300, f2: 600, type: 'sine', dur: 0.12, vol: 0.15 });
      }
    }

    return {
      update(dt) {
        time += dt;
        next -= dt;
        if (next <= 0) { spawn(); next = rand(0.6, 1.8) * (n === 1 ? 0.9 : 1); }
        for (const h of holes) {
          h.swing = Math.max(0, h.swing - dt * 4);
          if (h.state === 'rising') { h.up = Math.min(1, h.up + dt * 7); if (h.up >= 1) h.state = 'up'; }
          if (h.state === 'up' || h.state === 'rising') { h.timer -= dt; if (h.timer <= 0) h.state = 'falling'; }
          if (h.state === 'bonk') { h.timer -= dt; if (h.timer <= 0) h.state = 'falling'; }
          if (h.state === 'falling') { h.up = Math.max(0, h.up - dt * 5); if (h.up <= 0) { h.state = 'down'; h.bonked = false; } }
        }
      },
      draw(ctx, t) {
        const dt = Math.min(0.05, t - (this._lt ?? t)); this._lt = t;
        // background
        const g = ctx.createLinearGradient(0, 0, 0, 460); g.addColorStop(0, '#7cc8ff'); g.addColorStop(1, '#d5f0ff');
        ctx.fillStyle = g; ctx.fillRect(0, 0, W, 460);
        circle(ctx, 220, 230, 80, '#ffd23f', 7);
        ctx.beginPath(); ctx.moveTo(0, 470); ctx.quadraticCurveTo(W * 0.3, 380, W * 0.6, 450); ctx.quadraticCurveTo(W * 0.85, 500, W, 430); ctx.lineTo(W, H); ctx.lineTo(0, H); ctx.closePath(); blob(ctx, '#5fcf86', 8);
        ctx.fillStyle = '#4dbb74'; ctx.fillRect(0, 820, W, H - 820);
        for (const f of flowers) { ctx.beginPath(); ctx.arc(f.x, f.y, 9, 0, TAU); ctx.fillStyle = f.c; ctx.fill(); }
        text(ctx, 'מכים בחפרפרת שלכם!', W / 2, 190, 72, '#fff');
        holes.forEach((h, i) => {
          const p = api.players[i];
          // hole back
          ctx.beginPath(); ctx.ellipse(h.x, HOLE_Y, 150, 46, 0, Math.PI, TAU); ctx.fillStyle = '#3d2414'; ctx.fill();
          drawMole(ctx, h.x, HOLE_Y, h.up, h.gold, h.bonked, t);
          // dirt mound front
          ctx.beginPath(); ctx.ellipse(h.x, HOLE_Y + 8, 190, 60, 0, 0, Math.PI); ctx.lineTo(h.x - 190, HOLE_Y + 8); blob(ctx, '#8a5a35', 8);
          ctx.beginPath(); ctx.ellipse(h.x, HOLE_Y, 150, 46, 0, Math.PI, TAU); ctx.lineWidth = 8; ctx.strokeStyle = OL; ctx.stroke();
          mallet(ctx, h.x, HOLE_Y - 180, h.swing > 0 ? 1 - Math.abs(h.swing - 0.5) * 2 + 0.3 : 0);
          // player plate
          ctx.beginPath(); rr(ctx, h.x - 150, 880, 300, 150, 40); blob(ctx, p.color, 8);
          face(ctx, p.chef, h.x + 80, 955, 50);
          text(ctx, String(scores[i]), h.x - 40, 955, 90, '#fff');
        });
        fx.draw(ctx, dt); fl.draw(ctx, dt);
      },
      press(i) {
        const h = holes[i];
        if (!h) return;
        h.swing = 1;
        if ((h.state === 'up' || h.state === 'rising') && h.up > 0.35) {
          const pts = h.gold ? 3 : 1;
          scores[i] += pts; total += pts;
          h.state = 'bonk'; h.bonked = true; h.timer = 0.45;
          fx.burst(h.x, HOLE_Y - 120, h.gold ? ['#ffd23f', '#fff', '#ffb000'] : undefined, h.gold ? 40 : 22);
          fl.add('+' + pts, h.x, HOLE_Y - 260, h.gold ? '#ffd23f' : '#fff');
          tone({ f: 900, f2: 1500, type: 'square', dur: 0.08, vol: 0.12 });
          tone({ f: 1400, f2: 700, type: 'sine', dur: 0.18, vol: 0.2, at: 0.05 });
          noise({ dur: 0.08, vol: 0.2, type: 'lowpass', f: 900 });
          if (h.gold) sfx.star(2);
        } else {
          tone({ f: 260, f2: 200, type: 'triangle', dur: 0.08, vol: 0.12 });
        }
      },
      release() {},
      scores() { return scores.slice(); },
      result() {
        const stars = starsFrom(total, 6 * n, 12 * n);
        return { stars, line: `הכיתם ${total} חפרפרות!` };
      },
      phone() { return { label: 'להכות', icon: 'hands' }; },
    };
  },
};

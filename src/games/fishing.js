// דייגים — each player drops a hook from their boat; catch the fish swimming underneath.
import { OL, W, H, TAU, rand, clamp, rr, blob, circle, text, face, cloud, particles, floaters, starsFrom, lanes, sfx } from './kit.js';
import { tone, noise } from '../common/audio.js';

const SURFACE = 270, BOAT_Y = 235, HOOK_TOP = 290, HOOK_BOTTOM = 1010;
const DOWN = 0.38, UP = 0.42;
const FISH_COLORS = [['#ff7a3d', '#ffd0b0'], ['#e8483b', '#ffc0b8'], ['#b46bff', '#e8d0ff'], ['#3dbb7b', '#c9f2dc'], ['#ff6fae', '#ffd0e6'], ['#3c94dd', '#cfe6fb']];

const icon = `<svg viewBox="0 0 200 200"><rect x="0" y="0" width="200" height="200" rx="30" fill="#8fd3ff"/>
<path d="M0,90 Q25,80 50,90 T100,90 T150,90 T200,90 V200 H0 Z" fill="#2fb5c9" stroke="#3b2416" stroke-width="7"/>
<path d="M40,62 H150 L136,88 H54 Z" fill="#e8483b" stroke="#3b2416" stroke-width="8" stroke-linejoin="round"/>
<path d="M120,62 L120,20 L170,10" fill="none" stroke="#3b2416" stroke-width="7" stroke-linecap="round"/>
<path d="M170,10 V130" stroke="#3b2416" stroke-width="3"/><path d="M170,130 q0,14 -12,10" fill="none" stroke="#3b2416" stroke-width="6" stroke-linecap="round"/>
<ellipse cx="90" cy="150" rx="34" ry="20" fill="#ffd23f" stroke="#3b2416" stroke-width="7"/><path d="M122,150 L148,134 L148,166 Z" fill="#ffd23f" stroke="#3b2416" stroke-width="7" stroke-linejoin="round"/>
<circle cx="72" cy="145" r="5" fill="#3b2416"/></svg>`;

function drawFish(ctx, f, t) {
  ctx.save();
  ctx.translate(f.x, f.y);
  if (f.dir < 0) ctx.scale(-1, 1);
  const s = f.size, wig = Math.sin(t * 10 + f.ph) * 0.25;
  // tail
  ctx.beginPath(); ctx.moveTo(-s * 0.8, 0); ctx.lineTo(-s * 1.4, -s * 0.5 + wig * s); ctx.lineTo(-s * 1.4, s * 0.5 + wig * s); ctx.closePath();
  blob(ctx, f.c[0], 6);
  ctx.beginPath(); ctx.ellipse(0, 0, s, s * 0.62, 0, 0, TAU); blob(ctx, f.c[0], 6);
  ctx.beginPath(); ctx.ellipse(s * 0.1, s * 0.2, s * 0.6, s * 0.28, 0, 0, TAU); ctx.fillStyle = f.c[1]; ctx.fill();
  ctx.beginPath(); ctx.moveTo(-s * 0.2, -s * 0.55); ctx.quadraticCurveTo(s * 0.1, -s * 1.05, s * 0.4, -s * 0.5); blob(ctx, f.c[0], 5);
  circle(ctx, s * 0.5, -s * 0.12, s * 0.18, '#fff', 4);
  ctx.beginPath(); ctx.arc(s * 0.55, -s * 0.1, s * 0.08, 0, TAU); ctx.fillStyle = OL; ctx.fill();
  ctx.beginPath(); ctx.arc(s * 0.72, s * 0.18, s * 0.12, 0.2, Math.PI * 0.8); ctx.lineWidth = 4; ctx.strokeStyle = OL; ctx.stroke();
  if (f.gold) { ctx.globalAlpha = 0.6 + 0.4 * Math.sin(t * 8); text(ctx, '✦', -s * 0.2, -s * 0.05, s * 0.6, '#fff', { stroke: null }); ctx.globalAlpha = 1; }
  ctx.restore();
}

export default {
  id: 'fishing',
  title: 'דייגים',
  desc: 'מורידים חכה ותופסים דגים!',
  color: '#2fb5c9',
  duration: 70,
  icon,
  create(api) {
    const n = api.players.length;
    const xs = lanes(n);
    const P = api.players.map((p, i) => ({ x: xs[i], state: 'idle', k: 0, catch: null, score: 0, bob: rand(0, 6), splash: 0 }));
    let fish = [];
    const fx = particles(), fl = floaters();
    let spawnT = 0;
    const want = 6 + Math.ceil(n * 1.5);
    const bubbles = Array.from({ length: 26 }, () => ({ x: rand(0, W), y: rand(SURFACE, H), r: rand(5, 14), v: rand(30, 80) }));

    function spawn(atEdge = true) {
      const dir = Math.random() < 0.5 ? 1 : -1;
      const gold = Math.random() < 0.08;
      fish.push({
        x: atEdge ? (dir > 0 ? -120 : W + 120) : rand(100, W - 100),
        y: rand(400, 960), dir, speed: rand(170, 300) * (gold ? 1.35 : 1),
        size: gold ? 44 : rand(40, 58), c: gold ? ['#ffd23f', '#fff6a8'] : FISH_COLORS[Math.floor(Math.random() * FISH_COLORS.length)],
        gold, ph: rand(0, 6), caughtBy: -1,
      });
    }
    for (let i = 0; i < want; i++) spawn(false);

    const hookY = (p) => {
      if (p.state === 'down') return HOOK_TOP + (HOOK_BOTTOM - HOOK_TOP) * p.k;
      if (p.state === 'up') return p.fromY + (HOOK_TOP - p.fromY) * p.k;
      return HOOK_TOP;
    };

    return {
      update(dt, t) {
        spawnT -= dt;
        const free = fish.filter((f) => f.caughtBy < 0).length;
        if (free < want && spawnT <= 0) { spawn(); spawnT = rand(0.3, 0.8); }
        for (const f of fish) {
          if (f.caughtBy >= 0) continue;
          f.x += f.dir * f.speed * dt;
          f.y += Math.sin(t * 1.5 + f.ph) * 20 * dt;
        }
        fish = fish.filter((f) => f.caughtBy >= 0 || (f.x > -200 && f.x < W + 200));
        for (const b of bubbles) { b.y -= b.v * dt; if (b.y < SURFACE) { b.y = H + 20; b.x = rand(0, W); } }
        P.forEach((p, i) => {
          p.splash = Math.max(0, p.splash - dt);
          if (p.state === 'down') {
            p.k += dt / DOWN;
            const y = hookY(p);
            const hit = fish.find((f) => f.caughtBy < 0 && Math.abs(f.x - p.x) < f.size + 18 && Math.abs(f.y - y) < f.size * 0.7 + 18);
            if (hit) {
              hit.caughtBy = i; p.catch = hit;
              p.state = 'up'; p.fromY = y; p.k = 0;
              tone({ f: 660, f2: 1100, type: 'sine', dur: 0.15, vol: 0.25 });
            } else if (p.k >= 1) { p.state = 'up'; p.fromY = HOOK_BOTTOM; p.k = 0; }
          } else if (p.state === 'up') {
            p.k += dt / (p.catch ? UP * 1.4 : UP);
            if (p.catch) { p.catch.x = p.x; p.catch.y = hookY(p) + p.catch.size * 0.7; }
            if (p.k >= 1) {
              p.state = 'idle';
              if (p.catch) {
                const pts = p.catch.gold ? 3 : 1;
                p.score += pts;
                fl.add('+' + pts, p.x, BOAT_Y - 90, p.catch.gold ? '#ffd23f' : '#fff', p.catch.gold ? 96 : 76);
                fx.burst(p.x, SURFACE, p.catch.gold ? ['#ffd23f', '#fff6a8', '#fff'] : ['#bfe8ff', '#ffffff', '#8fd3ff', p.catch.c[0]], p.catch.gold ? 36 : 22, 600);
                noise({ dur: 0.3, vol: 0.2, type: 'bandpass', f: 1200 });
                p.catch.gold ? sfx.dish() : sfx.serve();
                fish = fish.filter((f) => f !== p.catch);
                p.catch = null;
                p.splash = 0.4;
              }
            }
          }
        });
      },
      draw(ctx, t, dt = 1 / 60) {
        // sky
        const g = ctx.createLinearGradient(0, 0, 0, SURFACE);
        g.addColorStop(0, '#7cc8ff'); g.addColorStop(1, '#dff4ff');
        ctx.fillStyle = g; ctx.fillRect(0, 0, W, SURFACE + 10);
        circle(ctx, 1700, 170, 60, '#ffd23f', 7);
        cloud(ctx, (t * 30) % (W + 400) - 200, 150, 0.8);
        cloud(ctx, ((t * 18 + 900) % (W + 400)) - 200, 200, 0.6);
        // sea
        const sg = ctx.createLinearGradient(0, SURFACE, 0, H);
        sg.addColorStop(0, '#39c3d6'); sg.addColorStop(1, '#14638f');
        ctx.beginPath(); ctx.moveTo(0, SURFACE);
        for (let x = 0; x <= W; x += 40) ctx.lineTo(x, SURFACE + Math.sin(x / 90 + t * 2) * 8);
        ctx.lineTo(W, H); ctx.lineTo(0, H); ctx.closePath();
        ctx.fillStyle = sg; ctx.fill(); ctx.lineWidth = 7; ctx.strokeStyle = OL; ctx.stroke();
        // sea floor + weeds
        ctx.beginPath(); ctx.moveTo(0, H); for (let x = 0; x <= W; x += 80) ctx.lineTo(x, 1040 + Math.sin(x * 0.7) * 14); ctx.lineTo(W, H); ctx.closePath();
        blob(ctx, '#f2d38b', 6);
        for (let x = 60; x < W; x += 210) {
          ctx.beginPath(); ctx.moveTo(x, 1045);
          ctx.quadraticCurveTo(x + 30 + Math.sin(t * 2 + x) * 20, 980, x + Math.sin(t * 2 + x) * 25, 920);
          ctx.lineWidth = 14; ctx.strokeStyle = '#2f9e5a'; ctx.lineCap = 'round'; ctx.stroke();
        }
        ctx.globalAlpha = 0.5;
        for (const b of bubbles) { ctx.beginPath(); ctx.arc(b.x, b.y, b.r, 0, TAU); ctx.lineWidth = 3; ctx.strokeStyle = '#e6f8ff'; ctx.stroke(); }
        ctx.globalAlpha = 1;
        // fish
        for (const f of fish) if (f.caughtBy < 0) drawFish(ctx, f, t);
        // boats, lines, hooks
        P.forEach((p, i) => {
          const pl = api.players[i];
          const by = BOAT_Y + Math.sin(t * 2 + p.bob) * 6;
          const hy = hookY(p);
          // line from rod tip
          const tipX = p.x - 70, tipY = by - 120;
          ctx.beginPath(); ctx.moveTo(tipX, tipY); ctx.lineTo(p.x, hy); ctx.lineWidth = 3; ctx.strokeStyle = OL; ctx.stroke();
          // hook
          ctx.beginPath(); ctx.moveTo(p.x, hy); ctx.lineTo(p.x, hy + 22); ctx.arc(p.x - 12, hy + 22, 12, 0, Math.PI); ctx.lineWidth = 6; ctx.strokeStyle = '#555'; ctx.lineCap = 'round'; ctx.stroke();
          if (p.catch) drawFish(ctx, p.catch, t * 3);
          // rod
          ctx.beginPath(); ctx.moveTo(p.x + 20, by - 30); ctx.lineTo(tipX, tipY); ctx.lineWidth = 9; ctx.strokeStyle = OL; ctx.stroke();
          ctx.lineWidth = 5; ctx.strokeStyle = '#c98a4b'; ctx.stroke();
          // player
          face(ctx, pl.chef, p.x + 10, by - 50, 44, { happy: true });
          // boat
          ctx.beginPath(); ctx.moveTo(p.x - 130, by - 20); ctx.lineTo(p.x + 130, by - 20); ctx.lineTo(p.x + 95, by + 40); ctx.lineTo(p.x - 95, by + 40); ctx.closePath();
          blob(ctx, pl.color, 8);
          rr(ctx, p.x - 120, by - 8, 240, 14, 7); ctx.fillStyle = 'rgba(255,255,255,0.55)'; ctx.fill();
          text(ctx, pl.name, p.x, by + 72, 40, '#fff');
          if (p.splash > 0) {
            ctx.globalAlpha = p.splash / 0.4;
            for (const s of [-1, 1]) { ctx.beginPath(); ctx.ellipse(p.x + s * 40, SURFACE + 5, 30, 10, 0, 0, TAU); ctx.fillStyle = '#fff'; ctx.fill(); }
            ctx.globalAlpha = 1;
          }
          // score bubble
          circle(ctx, p.x + 150, by - 80, 44, '#fffaf2', 6);
          text(ctx, String(p.score), p.x + 150, by - 78, 50, OL, { stroke: null });
        });
        fx.draw(ctx, dt);
        fl.draw(ctx, dt);
      },
      press(i) {
        const p = P[i];
        if (!p || p.state !== 'idle') return;
        p.state = 'down'; p.k = 0;
        noise({ dur: 0.15, vol: 0.15, type: 'bandpass', f: 2200 });
        tone({ f: 500, f2: 250, type: 'sine', dur: 0.2, vol: 0.18 });
      },
      release() {},
      scores() { return P.map((p) => p.score); },
      phone(i) { return { label: 'לדוג', icon: 'hands', active: P[i] && P[i].state === 'idle' }; },
      result() {
        const total = P.reduce((a, p) => a + p.score, 0);
        return { stars: starsFrom(total, 4 * n, 8 * n), line: `תפסתם ${total} דגים!` };
      },
      destroy() {},
    };
  },
};

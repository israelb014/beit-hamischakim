// בלונים — mash race: every press pumps your balloon, ~12 presses and it pops (+1).
import { OL, W, H, TAU, rr, blob, text, face, sky, cloud, particles, floaters, starsFrom, lanes, sfx } from './kit.js';
import { tone, noise } from '../common/audio.js';

const POP_AT = 12;
const GROUND = 900;

export default {
  id: 'balloons',
  title: 'בלונים',
  desc: 'לוחצים מהר מהר ומנפחים בלון עד שהוא מתפוצץ!',
  color: '#e8483b',
  duration: 60,
  icon: `<svg viewBox="0 0 200 200"><path d="M100,140 Q92,165 104,190" fill="none" stroke="#3b2416" stroke-width="6" stroke-linecap="round"/><ellipse cx="100" cy="78" rx="58" ry="68" fill="#e8483b" stroke="#3b2416" stroke-width="9"/><path d="M92,146 L100,134 L108,146 Z" fill="#e8483b" stroke="#3b2416" stroke-width="7" stroke-linejoin="round"/><ellipse cx="78" cy="50" rx="12" ry="20" fill="#fff" opacity=".7" transform="rotate(25 78 50)"/><circle cx="40" cy="40" r="10" fill="#ffd23f" stroke="#3b2416" stroke-width="5"/><circle cx="165" cy="60" r="8" fill="#3c94dd" stroke="#3b2416" stroke-width="5"/><circle cx="160" cy="150" r="9" fill="#3dbb7b" stroke="#3b2416" stroke-width="5"/></svg>`,

  create(api) {
    const n = api.players.length;
    const xs = lanes(n, 140);
    const fx = particles();
    const fl = floaters();
    const clouds = [[200, 260, 1.1], [900, 200, 0.8], [1500, 300, 1], [600, 380, 0.6]];
    const P = api.players.map((p, i) => ({ air: 0, score: 0, plunge: 0, idle: 0, wob: 0, popT: 9, x: xs[i], color: p.color, chef: p.chef }));

    function pop(i) {
      const s = P[i];
      const by = balloonY(s);
      fx.burst(s.x, by, [s.color, '#ffd23f', '#fff', '#3dbb7b', '#3c94dd'], 40, 900);
      fl.add('+1', s.x, by - 80, '#ffd23f', 96);
      noise({ dur: 0.18, vol: 0.5, type: 'highpass', f: 1200 });
      tone({ f: 180, f2: 60, type: 'sine', dur: 0.15, vol: 0.4 });
      sfx.star(Math.min(2, s.score % 3));
      s.score++; s.air = 0; s.popT = 0;
    }

    const radius = (s) => 30 + Math.pow(s.air / POP_AT, 0.8) * 150;
    const balloonY = (s) => 560 - radius(s) * 0.9;

    let lastDt = 1 / 60;
    return {
      update(dt) {
        lastDt = dt;
        for (const s of P) {
          s.plunge = Math.max(0, s.plunge - dt * 5);
          s.wob += dt * 6;
          s.popT += dt;
          s.idle += dt;
          if (s.idle > 1.2 && s.air > 0) s.air = Math.max(0, s.air - dt * 0.8); // slow, gentle leak
        }
        for (const c of clouds) { c[0] -= dt * 30 * c[2]; if (c[0] < -250) c[0] = W + 100; }
      },

      draw(ctx, t) {
        sky(ctx, '#7cc8ff', '#e3f6ff');
        for (const c of clouds) cloud(ctx, c[0], c[1], c[2]);
        // grass
        ctx.fillStyle = '#7fd36b'; ctx.fillRect(0, GROUND, W, H - GROUND);
        ctx.beginPath(); ctx.moveTo(0, GROUND); ctx.lineTo(W, GROUND); ctx.lineWidth = 8; ctx.strokeStyle = OL; ctx.stroke();
        for (let x = 20; x < W; x += 70) { ctx.beginPath(); ctx.moveTo(x, GROUND + 30); ctx.lineTo(x + 10, GROUND + 12); ctx.lineTo(x + 20, GROUND + 30); ctx.strokeStyle = '#4fa84a'; ctx.lineWidth = 5; ctx.stroke(); }

        const dt = lastDt;
        for (const s of P) {
          const x = s.x;
          // pump body
          const pumpTop = 700;
          const handleY = pumpTop - 90 + s.plunge * 70;
          ctx.beginPath(); ctx.moveTo(x, handleY); ctx.lineTo(x, pumpTop); ctx.lineWidth = 12; ctx.strokeStyle = OL; ctx.stroke();
          rr(ctx, x - 70, handleY - 22, 140, 30, 14); blob(ctx, '#ffd23f', 7);
          rr(ctx, x - 45, pumpTop, 90, 180, 20); blob(ctx, s.color, 8);
          rr(ctx, x - 70, GROUND - 22, 140, 30, 10); blob(ctx, '#8a5a3b', 7);
          ctx.fillStyle = 'rgba(255,255,255,0.35)'; ctx.fillRect(x - 30, pumpTop + 15, 14, 140);
          // hose from pump to balloon
          const r = radius(s);
          const by = balloonY(s);
          ctx.beginPath(); ctx.moveTo(x + 45, pumpTop + 120); ctx.bezierCurveTo(x + 130, pumpTop + 120, x + 110, 640, x, 600);
          ctx.lineWidth = 10; ctx.strokeStyle = OL; ctx.stroke();
          ctx.lineWidth = 5; ctx.strokeStyle = '#555'; ctx.stroke();
          // balloon (hidden briefly right after a pop)
          if (s.popT > 0.25) {
            const wob = Math.sin(s.wob) * 0.04 * (r / 100);
            ctx.save(); ctx.translate(x, by); ctx.rotate(wob);
            const stretch = 1 + s.plunge * 0.06;
            ctx.beginPath(); ctx.ellipse(0, 0, r / stretch, r * 1.12 * stretch, 0, 0, TAU); blob(ctx, s.color, 9);
            ctx.beginPath(); ctx.moveTo(-14, r * 1.12 + 16); ctx.lineTo(0, r * 1.12 - 4); ctx.lineTo(14, r * 1.12 + 16); ctx.closePath(); blob(ctx, s.color, 6);
            ctx.beginPath(); ctx.ellipse(-r * 0.4, -r * 0.5, r * 0.14, r * 0.28, 0.5, 0, TAU); ctx.fillStyle = 'rgba(255,255,255,0.6)'; ctx.fill();
            // happy face grows on the balloon when it gets big
            if (s.air > POP_AT * 0.6) {
              const e = r * 0.12;
              ctx.fillStyle = OL;
              ctx.beginPath(); ctx.arc(-r * 0.3, -r * 0.1, e * 0.6, 0, TAU); ctx.arc(r * 0.3, -r * 0.1, e * 0.6, 0, TAU); ctx.fill();
              ctx.beginPath(); ctx.arc(0, r * 0.15, r * 0.25, 0.15 * Math.PI, 0.85 * Math.PI); ctx.lineWidth = 7; ctx.strokeStyle = OL; ctx.stroke();
            }
            ctx.restore();
          }
          // player face + score
          face(ctx, s.chef, x, 990, 52);
          rr(ctx, x + 60, 950, 120, 80, 40); blob(ctx, '#fff', 6);
          text(ctx, String(s.score), x + 120, 992, 60, s.color);
        }
        fx.draw(ctx, dt);
        fl.draw(ctx, dt);
        if (t < 3) text(ctx, 'לוחצים מהר ומנפחים!', W / 2, 190, 80, '#fff');
      },

      press(i) {
        const s = P[i];
        if (!s) return;
        s.plunge = 1; s.idle = 0;
        if (s.popT < 0.25) return;
        s.air++;
        const k = s.air / POP_AT;
        tone({ f: 300 + k * 700, f2: 420 + k * 800, type: 'triangle', dur: 0.09, vol: 0.18 });
        noise({ dur: 0.08, vol: 0.12, type: 'bandpass', f: 1500 });
        if (s.air >= POP_AT) pop(i);
      },
      release() {},
      scores() { return P.map((s) => s.score); },
      result() {
        const total = P.reduce((a, s) => a + s.score, 0);
        return { stars: starsFrom(total, 3 * n, 6 * n), line: `פוצצתם ${total} בלונים!` };
      },
      phone() { return { label: 'לנפח', icon: 'hands' }; },
    };
  },
};

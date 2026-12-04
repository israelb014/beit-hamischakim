// קליעה לסל — timing: a marker runs up and down a power meter, press when it is in the green zone.
import { OL, W, H, TAU, clamp, lerp, rr, blob, circle, text, face, particles, floaters, starsFrom, lanes, sfx } from './kit.js';
import { tone, noise } from '../common/audio.js';

const HOOP_Y = 300;
const REST_Y = 860;
const M_TOP = 560, M_BOT = 900; // meter
const Z_LO = 0.7, Z_HI = 0.94, PERFECT = 0.82, P_W = 0.04;
const FLY = 0.7;

function ball(ctx, x, y, r, rot) {
  ctx.save(); ctx.translate(x, y); ctx.rotate(rot);
  circle(ctx, 0, 0, r, '#f28c28', 7);
  ctx.lineWidth = 5; ctx.strokeStyle = OL;
  ctx.beginPath(); ctx.moveTo(-r, 0); ctx.lineTo(r, 0); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(0, -r); ctx.lineTo(0, r); ctx.stroke();
  ctx.beginPath(); ctx.arc(-r * 1.3, 0, r * 0.95, -0.75, 0.75); ctx.stroke();
  ctx.beginPath(); ctx.arc(r * 1.3, 0, r * 0.95, Math.PI - 0.75, Math.PI + 0.75); ctx.stroke();
  ctx.restore();
}

export default {
  id: 'basket',
  title: 'קליעה לסל',
  desc: 'לוחצים כשהחץ בירוק – וזורקים לסל!',
  color: '#f28c28',
  duration: 75,
  icon: `<svg viewBox="0 0 200 200"><rect x="40" y="20" width="120" height="80" rx="10" fill="#fff" stroke="#3b2416" stroke-width="8"/><rect x="75" y="45" width="50" height="35" fill="none" stroke="#e8483b" stroke-width="6"/><path d="M62,100 L72,150 L128,150 L138,100" fill="none" stroke="#3b2416" stroke-width="5"/><path d="M72,100 L90,150 M100,100 L100,150 M128,100 L110,150" stroke="#3b2416" stroke-width="4"/><rect x="56" y="94" width="88" height="12" rx="6" fill="#e8483b" stroke="#3b2416" stroke-width="6"/><circle cx="150" cy="160" r="30" fill="#f28c28" stroke="#3b2416" stroke-width="7"/><path d="M120,160 H180 M150,130 V190" stroke="#3b2416" stroke-width="5"/></svg>`,

  create(api) {
    const n = api.players.length;
    const xs = lanes(n, 140);
    const laneW = (W - 280) / n;
    const fx = particles();
    const fl = floaters();
    const P = api.players.map((p, i) => ({
      x: xs[i], color: p.color, chef: p.chef, score: 0,
      phase: i * 1.7, speed: 1.2 + i * 0.07, m: 0,
      state: 'rest', st: 0, hit: false, perfect: false, net: 0, rot: 0, cheer: 0,
    }));
    let lastDt = 1 / 60;

    function ballPos(s) {
      const x0 = s.x, y0 = REST_Y;
      const rimX = s.x + 52;
      if (s.state === 'fly') {
        const k = clamp(s.st / FLY, 0, 1);
        const tx = s.hit ? s.x : rimX, ty = HOOP_Y - 10;
        return [lerp(x0, tx, k), lerp(y0, ty, k) - Math.sin(k * Math.PI) * 260];
      }
      if (s.state === 'fall') { // after the hoop: drop back to the hand (through the net or off the rim)
        const k = clamp(s.st / 0.8, 0, 1);
        if (s.hit) return [s.x, lerp(HOOP_Y, REST_Y, k * k)];
        const bx = lerp(rimX, s.x, k);
        return [bx + Math.sin(k * Math.PI) * 120, lerp(HOOP_Y - 10, REST_Y, k) - Math.sin(k * Math.PI) * 160];
      }
      return [x0, y0];
    }

    return {
      update(dt) {
        lastDt = dt;
        for (const s of P) {
          s.phase += dt * s.speed * TAU;
          s.m = 0.5 - 0.5 * Math.cos(s.phase);
          s.net = Math.max(0, s.net - dt * 2.5);
          s.cheer = Math.max(0, s.cheer - dt);
          if (s.state !== 'rest') { s.st += dt; s.rot += dt * 10; }
          if (s.state === 'fly' && s.st >= FLY) {
            s.state = 'fall'; s.st = 0;
            if (s.hit) {
              const pts = s.perfect ? 2 : 1;
              s.score += pts; s.net = 1; s.cheer = 1.2;
              fx.burst(s.x, HOOP_Y + 40, [s.color, '#ffd23f', '#fff'], s.perfect ? 40 : 22);
              fl.add(s.perfect ? 'מושלם! +2' : '+1', s.x, HOOP_Y - 70, s.perfect ? '#ffd23f' : '#fff', s.perfect ? 80 : 90);
              noise({ dur: 0.25, vol: 0.25, type: 'highpass', f: 3000 });
              s.perfect ? sfx.dish() : sfx.serve();
            } else {
              tone({ f: 260, f2: 140, type: 'sine', dur: 0.25, vol: 0.25 });
              tone({ f: 200, f2: 320, type: 'triangle', dur: 0.15, vol: 0.12, at: 0.15 });
            }
          } else if (s.state === 'fall' && s.st >= 0.8) { s.state = 'rest'; s.st = 0; s.rot = 0; }
        }
      },

      draw(ctx, t) {
        // gym background
        const g = ctx.createLinearGradient(0, 0, 0, H);
        g.addColorStop(0, '#ffe3b0'); g.addColorStop(1, '#ffc97a');
        ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
        ctx.fillStyle = 'rgba(255,255,255,0.25)';
        for (let x = -100; x < W; x += 240) { ctx.fillRect(x, 110, 120, 380); }
        // wooden floor
        ctx.fillStyle = '#d9894a'; ctx.fillRect(0, 930, W, H - 930);
        ctx.strokeStyle = 'rgba(59,36,22,0.3)'; ctx.lineWidth = 4;
        for (let x = 0; x < W; x += 160) { ctx.beginPath(); ctx.moveTo(x, 930); ctx.lineTo(x - 60, H); ctx.stroke(); }
        ctx.beginPath(); ctx.moveTo(0, 930); ctx.lineTo(W, 930); ctx.lineWidth = 8; ctx.strokeStyle = OL; ctx.stroke();

        for (const s of P) {
          const x = s.x;
          // backboard + hoop
          rr(ctx, x - 130, HOOP_Y - 190, 260, 170, 16); blob(ctx, '#fff', 8);
          ctx.strokeStyle = s.color; ctx.lineWidth = 8; ctx.strokeRect(x - 50, HOOP_Y - 110, 100, 70);
          // net
          const wig = Math.sin(s.net * 20) * 12 * s.net;
          ctx.strokeStyle = '#fff'; ctx.lineWidth = 6;
          ctx.beginPath();
          for (let k = 0; k <= 4; k++) {
            const tx = x - 60 + k * 30, bx = x - 38 + k * 19 + wig;
            ctx.moveTo(tx, HOOP_Y); ctx.lineTo(bx, HOOP_Y + 90 + s.net * 20);
          }
          ctx.moveTo(x - 50 + wig * 0.5, HOOP_Y + 45); ctx.lineTo(x + 50 + wig * 0.5, HOOP_Y + 45);
          ctx.stroke();
          ctx.strokeStyle = 'rgba(59,36,22,0.5)'; ctx.lineWidth = 2; ctx.stroke();
          rr(ctx, x - 70, HOOP_Y - 10, 140, 18, 9); blob(ctx, '#e8483b', 6);

          // power meter
          const mx = x + Math.min(150, laneW * 0.32), mh = M_BOT - M_TOP;
          rr(ctx, mx - 26, M_TOP, 52, mh, 26); blob(ctx, '#fff', 7);
          ctx.fillStyle = '#7fd36b'; ctx.fillRect(mx - 18, M_BOT - Z_HI * mh, 36, (Z_HI - Z_LO) * mh);
          ctx.fillStyle = '#ffd23f'; ctx.fillRect(mx - 18, M_BOT - (PERFECT + P_W) * mh, 36, P_W * 2 * mh);
          const my = M_BOT - s.m * mh;
          const ready = s.state === 'rest';
          ctx.globalAlpha = ready ? 1 : 0.35;
          ctx.beginPath(); ctx.moveTo(mx - 34, my); ctx.lineTo(mx - 70, my - 22); ctx.lineTo(mx - 70, my + 22); ctx.closePath(); blob(ctx, s.color, 6);
          ctx.globalAlpha = 1;

          // player + ball
          face(ctx, s.chef, x, REST_Y + 120 - (s.cheer > 0 ? Math.abs(Math.sin(s.cheer * 10)) * 30 : 0), 50, { happy: true });
          const [bx, by] = ballPos(s);
          // hide the ball behind the rim front when dropping through the net
          ball(ctx, bx, by, 42, s.rot);
          if (s.state === 'fall' && s.hit && by < HOOP_Y + 60) { rr(ctx, x - 70, HOOP_Y - 10, 140, 18, 9); blob(ctx, '#e8483b', 6); }

          // score bubble
          rr(ctx, x - 160, 960, 110, 80, 40); blob(ctx, '#fff', 6);
          text(ctx, String(s.score), x - 105, 1002, 58, s.color);
        }
        fx.draw(ctx, lastDt);
        fl.draw(ctx, lastDt);
        if (t < 3.5) text(ctx, 'לוחצים כשהחץ בירוק!', W / 2, 560, 84, '#fff');
      },

      press(i) {
        const s = P[i];
        if (!s || s.state !== 'rest') return;
        s.hit = s.m >= Z_LO && s.m <= Z_HI;
        s.perfect = Math.abs(s.m - PERFECT) <= P_W;
        s.state = 'fly'; s.st = 0;
        tone({ f: 400, f2: 700, type: 'sine', dur: 0.15, vol: 0.2 });
      },
      release() {},
      scores() { return P.map((s) => s.score); },
      result() {
        const total = P.reduce((a, s) => a + s.score, 0);
        return { stars: starsFrom(total, 4 * n, 8 * n), line: `קלעתם ${total} נקודות!` };
      },
      phone(i) { const s = P[i]; return { label: 'לזרוק', icon: s && s.state === 'rest' ? 'play' : 'wave' }; },
    };
  },
};

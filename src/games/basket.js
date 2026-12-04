// קליעה לסל — timing: a little ball runs around a power ring; press when it is on the green arc.
// Each player has a portable hoop on wheels. Good shot = swish (+1), centre of the green = perfect (+2,
// fireball). Misses bounce off the rim comically (no penalty). A new ball always bounces back.
import {
  OL, W, H, TAU, rand, pick, clamp, lerp, ease, rr, blob, circle, shadow, shine, text,
  critter, nameTag, pressCue, ring, star, shade, sun, cloud, hills, particles, floaters, shaker, starsFrom, lanes,
} from './kit.js';
import { FUR } from '../common/chefs.js';
import { CHEFS } from '../mitbach/game/data.js';

const FLOOR = 968;          // players' feet
const RIM_Y = 400;          // rim height
const COURT_Y = 832;        // top edge of the court surface
const G = 3000;             // gravity for balls
const RELEASE = 0.13;       // time from press until the ball leaves the hands
const MAX_BALLS = 16;

// layout per player count: S = scale, a/b/c = player / ring / hoop x offset as a fraction of lane width,
// amp = how far the hoop may slide (normal mode)
const LAYOUT = {
  1: { S: 1.3, a: 0.2, b: 0.36, c: -0.17, amp: 290 },
  2: { S: 1.1, a: 0.11, b: 0.355, c: -0.22, amp: 130 },
  3: { S: 0.95, a: 0.05, b: 0.33, c: -0.29, amp: 70 },
  4: { S: 0.85, a: 0.035, b: 0.34, c: -0.29, amp: 45 },
};

function gauss() { let u = 0, v = 0; while (!u) u = Math.random(); while (!v) v = Math.random(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(TAU * v); }

function drawBall(ctx, x, y, r, rot = 0, sq = 0, lw) {
  ctx.save(); ctx.translate(x, y);
  if (sq) ctx.scale(1 + sq * 0.25, 1 - sq * 0.25);
  ctx.rotate(rot);
  circle(ctx, 0, 0, r, '#f28c28', lw ?? Math.max(3, r * 0.17));
  ctx.lineWidth = Math.max(2, r * 0.1); ctx.strokeStyle = OL; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(-r, 0); ctx.lineTo(r, 0); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(0, -r); ctx.lineTo(0, r); ctx.stroke();
  ctx.beginPath(); ctx.arc(-r * 1.25, 0, r * 0.9, -0.82, 0.82); ctx.stroke();
  ctx.beginPath(); ctx.arc(r * 1.25, 0, r * 0.9, Math.PI - 0.82, Math.PI + 0.82); ctx.stroke();
  ctx.restore();
  shine(ctx, x, y, r, 0.45);
}

export default {
  id: 'basket',
  title: 'קליעה לסל',
  desc: 'לוחצים כשהכדור על הירוק – וזורקים לסל!',
  how: 'לוחצים כשהכדור הקטן על הירוק – וקולעים לסל!',
  color: '#f28c28',
  duration: 75,
  music: 'race',
  icon: `<svg viewBox="0 0 200 200"><circle cx="100" cy="100" r="92" fill="#8fd3ff"/><path d="M8,128 H192 A92,92 0 0 1 8,128 Z" fill="#3fa7b5"/><rect x="44" y="22" width="112" height="76" rx="12" fill="#fff" stroke="#3b2416" stroke-width="8"/><rect x="76" y="44" width="48" height="34" rx="4" fill="none" stroke="#e8483b" stroke-width="7"/><path d="M62,102 L76,150 M138,102 L124,150 M80,102 L92,150 M120,102 L108,150 M100,102 V150 M68,124 H132" stroke="#fff" stroke-width="6" stroke-linecap="round"/><path d="M62,102 L76,150 M138,102 L124,150 M68,124 H132" stroke="#3b2416" stroke-width="2" opacity=".35"/><rect x="54" y="94" width="92" height="14" rx="7" fill="#e8483b" stroke="#3b2416" stroke-width="7"/><path d="M178,176 Q170,110 128,68" fill="none" stroke="#ffd23f" stroke-width="7" stroke-dasharray="4 14" stroke-linecap="round"/><circle cx="160" cy="150" r="30" fill="#f28c28" stroke="#3b2416" stroke-width="7"/><path d="M130,150 H190 M160,120 V180 M140,128 Q152,150 140,172 M180,128 Q168,150 180,172" fill="none" stroke="#3b2416" stroke-width="4.5"/><ellipse cx="149" cy="136" rx="8" ry="4.5" fill="#fff" opacity=".55" transform="rotate(-40 149 136)"/><path d="M40,150 l6,12 13,2 -10,9 3,13 -12,-7 -12,7 3,-13 -10,-9 13,-2 Z" fill="#ffd23f" stroke="#3b2416" stroke-width="5" stroke-linejoin="round"/></svg>`,

  create(api) {
    const n = clamp(api.players.length, 1, 4);
    const L = LAYOUT[n];
    const S = L.S;
    const easy = api.easy !== false;
    const tone = (o) => api.tone && api.tone(o);
    const noise = (o) => api.noise && api.noise(o);
    const xs = lanes(n, 60);
    const lw = (W - 120) / n;
    const fx = particles();
    const fl = floaters();
    const sh = shaker();
    const RW = 62 * S, BR = 33 * S, NH = 84 * S;
    const BFL = FLOOR - BR;                 // ball centre when resting on the floor
    const CH = 250 * S, SC = CH / 262;      // critter height / sprite scale
    const HALF = easy ? 0.17 : 0.105;       // half width of the green arc (in meter units)
    const PW = easy ? 0.045 : 0.028;        // half width of the perfect centre
    const BASE_TOP = COURT_Y + 70 - 46 * S; // top of the wheeled hoop base

    const P = api.players.map((p, i) => {
      const cx = xs[i];
      const px = cx + lw * L.a, hx0 = cx + lw * L.c;
      return {
        i, color: p.color, chef: p.chef, name: p.name || '', kind: CHEFS[p.chef % 4].kind,
        cx, px, hx0, hx: hx0, ringX: cx + lw * L.b, ringY: FLOOR - 150 * S, R: 80 * S,
        score: 0, m: 0, mPrev: 0, mPh: Math.PI * (0.25 + i * 0.55), has: true, throwT: 9, land: 0,
        cheer: 0, oops: 0, nudge: 0, btn: 0, netE: 0, netAge: 9, rimE: 0, rimAge: 9,
        hPh: rand(0, TAU), amp: 0, deliver: null, missAt: -1, flash: 0, flashOk: false,
        bot: { aim: null, wait: 0, hold: 0 },
      };
    });
    const balls = [];
    let crowdE = 0, time = 0, cheerCool = 0;

    // background crowd (two rows behind a wall)
    const crowd = [];
    const SKIN = ['#ffd9b8', '#f2b38f', '#c98a5b', '#8d5a3b', '#ffe0c7'];
    const SHIRT = ['#e8483b', '#3c94dd', '#ffd23f', '#3dbb7b', '#8b5cf6', '#ff7eb6', '#ff8a3d', '#fff'];
    for (let r = 0; r < 2; r++) for (let x = 30 + r * 34; x < W; x += 68) crowd.push({ x: x + rand(-8, 8), y: 668 + r * 48 - (1 - r) * 0, r, skin: pick(SKIN), shirt: pick(SHIRT), ph: rand(0, TAU), hair: Math.random() < 0.5, sz: rand(0.9, 1.1) });
    crowd.sort((a, b) => a.r === b.r ? 0 : a.r === 0 ? -1 : 1);
    const clouds = [[200, 210, 0.9], [760, 170, 0.7], [1240, 230, 1], [1560, 150, 0.6]].map(([x, y, s]) => ({ x, y, s }));

    const sweet = (s) => {
      const base = s.px - s.hx0, d = s.px - s.hx;
      return 0.52 + 0.33 * clamp((d - (base - L.amp)) / (2 * L.amp), 0, 1);
    };
    const holdPos = (s, jump) => [s.px, FLOOR - jump - 40 * SC];
    const overPos = (s, jump) => [s.px - 8 * S, FLOOR - jump - 210 * SC];
    const jumpOf = (s) => {
      const k = (s.throwT - 0.07) / 0.5;
      let j = k > 0 && k < 1 ? Math.sin(Math.PI * k) * 95 * S : 0;
      if (s.cheer > 0) j += Math.abs(Math.sin(s.cheer * 11)) * 22 * S * Math.min(1, s.cheer);
      return j;
    };

    function addBall(b) { balls.push(b); if (balls.length > MAX_BALLS) balls.shift(); }

    function sfxThrow() { tone({ f: 320, f2: 640, type: 'sine', dur: 0.14, vol: 0.18 }); noise({ dur: 0.18, vol: 0.12, type: 'bandpass', f: 700, f2: 2200, q: 1.5 }); }
    function sfxSwish(perfect) {
      noise({ dur: 0.32, vol: 0.32, type: 'highpass', f: 2600, f2: 5000, q: 0.6 });
      [784, 988, 1319].forEach((f, k) => tone({ f, type: 'triangle', dur: 0.16, vol: 0.22, at: 0.06 + k * 0.06 }));
      if (perfect) {
        [1319, 1568, 1976, 2637].forEach((f, k) => tone({ f, type: 'sine', dur: 0.3, vol: 0.16, at: 0.25 + k * 0.06 }));
        noise({ dur: 0.6, vol: 0.18, type: 'lowpass', f: 600, f2: 200, q: 0.7 });
      }
    }
    function sfxCheer(big) {
      if (cheerCool > 0) return; cheerCool = 0.5;
      noise({ dur: big ? 1.2 : 0.8, vol: big ? 0.16 : 0.11, type: 'bandpass', f: 900, f2: 1400, q: 0.5, at: 0.1 });
      for (let k = 0; k < (big ? 5 : 3); k++) tone({ f: rand(420, 620), f2: rand(800, 1100), type: 'sine', dur: 0.25, vol: 0.06, at: 0.12 + k * 0.08 });
    }
    function sfxClang() {
      tone({ f: 880, type: 'square', dur: 0.22, vol: 0.09 }); tone({ f: 1330, type: 'triangle', dur: 0.32, vol: 0.1 });
      tone({ f: 240, f2: 110, type: 'sine', dur: 0.4, vol: 0.22, at: 0.04 });
      tone({ f: 160, f2: 320, type: 'triangle', dur: 0.18, vol: 0.12, at: 0.3 });
    }
    function sfxBounce(v = 1) { tone({ f: 150, f2: 70, type: 'sine', dur: 0.09, vol: 0.2 * v }); }

    function press(i) {
      const s = P[i];
      if (!s) return;
      s.btn = 1;
      if (!s.has) { s.nudge = 1; tone({ f: 260, f2: 220, type: 'triangle', dur: 0.06, vol: 0.08 }); return; }
      const c = sweet(s), err = s.m - c;
      const hit = Math.abs(err) <= HALF, perfect = Math.abs(err) <= PW;
      s.has = false; s.throwT = 0; s.thrown = false; s.shot = { hit, perfect, err };
      s.flash = 1; s.flashOk = hit; s.flashM = s.m;
      const a = -Math.PI / 2 + TAU * s.m;
      const mx = s.ringX + Math.cos(a) * s.R, my = s.ringY + Math.sin(a) * s.R;
      if (perfect) fx.burst(mx, my, ['#ffd23f', '#fff'], 12, 380, { gravity: 200, size: 0.7, shape: 'star' });
      else if (hit) fx.burst(mx, my, ['#7be08a', '#fff'], 9, 320, { gravity: 300, size: 0.6, shape: 'star' });
      else fx.burst(mx, my, ['#cfd6de', '#fff'], 7, 220, { gravity: 300, size: 0.55 });
      tone({ f: hit ? 660 : 420, f2: hit ? 990 : 380, type: 'triangle', dur: 0.08, vol: 0.16 });
    }

    function release(s) {
      const jump = jumpOf(s);
      const [x0, y0] = overPos(s, jump);
      const { hit, perfect, err } = s.shot;
      const T = 0.68 + (s.px - s.hx) / 2600;
      let tx, ty, kind = 'make';
      if (hit) { tx = s.hx; ty = RIM_Y - BR * 0.35; }
      else if (err < -HALF - 0.16) { kind = 'air'; tx = s.hx + RW + BR * 2.2; ty = RIM_Y + 60 * S; }
      else if (err < 0) { kind = 'front'; tx = s.hx + RW + BR * 0.5; ty = RIM_Y - BR * 0.75; }
      else { kind = 'back'; tx = s.hx - RW + BR * 0.15; ty = RIM_Y - BR * 0.85; }
      const vx = (tx - x0) / T, vy = (ty - y0 - 0.5 * G * T * T) / T;
      addBall({ st: 'fly', owner: s.i, kind, perfect, x: x0, y: y0, vx, vy, T, el: 0, rot: 0, spin: -9 - (perfect ? 8 : 0), behind: false, life: 0, trail: [], scored: false, bounces: 0, sq: 0, ox: tx - s.hx });
      sfxThrow();
      if (perfect) noise({ dur: 0.5, vol: 0.12, type: 'bandpass', f: 300, f2: 900, q: 0.8 });
    }

    function startDeliver(s, x, y) {
      if (s.deliver || s.has) return;
      s.deliver = { k: 0, sx: x, sy: y, D: 0.5 + Math.abs(s.px - x) / 3000, thump: false };
    }

    function score(s, b) {
      const pts = b.perfect ? 2 : 1;
      s.score += pts; s.netE = 1; s.netAge = 0; s.cheer = 1.3; s.oops = 0;
      const nx = s.hx, ny = RIM_Y + NH * 0.6;
      fx.burst(nx, ny, [s.color, '#ffd23f', '#fff', '#3dbb7b', '#ff7eb6'], b.perfect ? 34 : 22, b.perfect ? 820 : 620, { size: 0.8 });
      if (b.perfect) { fx.sparkle(nx, RIM_Y, '#ffd23f', 16); sh.kick(10); }
      fl.add(b.perfect ? '+2' : '+1', nx + 175 * S, RIM_Y - 20 * S, b.perfect ? '#ffd23f' : s.color, b.perfect ? 120 : 96);
      crowdE = Math.min(1.4, crowdE + (b.perfect ? 1 : 0.6));
      sfxSwish(b.perfect); sfxCheer(b.perfect);
    }

    function updateBalls(dt) {
      for (let k = balls.length - 1; k >= 0; k--) {
        const b = balls[k], s = P[b.owner];
        b.life += dt; b.rot += b.spin * dt; b.sq = Math.max(0, b.sq - dt * 6);
        if (b.st === 'fly') {
          b.el += dt;
          const left = b.T - b.el;
          // track the (slowly sliding) hoop so a good shot always finds it
          if (left > 0.02) b.vx = ((s.hx + b.ox) - b.x) / left;
          b.vy += G * dt; b.x += b.vx * dt; b.y += b.vy * dt;
          b.trail.push(b.x, b.y); if (b.trail.length > 20) b.trail.splice(0, 2);
          if (b.perfect && Math.random() < 0.5) fx.burst(b.x, b.y, ['#ffd23f', '#fff', '#ff8a3d'], 1, 120, { gravity: -100, size: 0.5, shape: 'star' });
          if (b.el >= b.T) {
            if (b.kind === 'make') { b.st = 'swish'; b.behind = true; b.vy = Math.min(b.vy, 650); }
            else if (b.kind === 'air') { b.st = 'loose'; s.oops = 1; tone({ f: 900, f2: 300, type: 'sine', dur: 0.4, vol: 0.12 }); }
            else {
              b.st = 'loose'; b.sq = 1; s.rimE = 1; s.rimAge = 0; s.oops = 1.1;
              if (b.kind === 'front') { b.vx = rand(260, 420) * S; b.vy = -rand(780, 980); }
              else { b.vx = -rand(220, 380) * S; b.vy = -rand(950, 1150); }
              b.spin = b.vx / BR * 1.5;
              fx.burst(b.x - (b.kind === 'front' ? BR * 0.6 : -BR * 0.6), RIM_Y, ['#fff', '#ffd23f'], 6, 260, { gravity: 600, size: 0.45, shape: 'star' });
              sfxClang();
            }
            b.trail.length = 0;
          }
        } else if (b.st === 'swish') {
          b.x += (s.hx - b.x) * Math.min(1, dt * 18);
          const inNet = b.y < RIM_Y + NH;
          b.vy = inNet ? Math.min(b.vy + G * 0.25 * dt, 700) : b.vy + G * dt;
          b.y += b.vy * dt; b.spin *= 0.95;
          if (!b.scored && b.y > RIM_Y + BR * 0.3) { b.scored = true; score(s, b); }
          if (b.y > RIM_Y + NH + BR * 1.2) b.behind = false;
          if (b.y >= BFL) { b.y = BFL; sfxBounce(0.8); balls.splice(k, 1); startDeliver(s, b.x, BFL); continue; }
        } else { // loose: bounce on the floor, roll away, fade
          b.vy += G * dt; b.x += b.vx * dt; b.y += b.vy * dt;
          if (b.y >= BFL && b.vy > 0) {
            b.y = BFL;
            if (b.vy > 160) { if (b.bounces < 3) sfxBounce(Math.min(1, b.vy / 900)); b.vy = -b.vy * 0.55; b.sq = Math.min(1, b.vy / -600); b.bounces++; b.vx *= 0.92; }
            else b.vy = 0;
            b.spin = b.vx / BR;
          }
          if (b.life > 2.6 || b.x < -120 || b.x > W + 120) { balls.splice(k, 1); continue; }
        }
      }
    }

    function updatePlayer(s, dt) {
      // power marker: smooth ping-pong around the ring
      const period = easy ? 2.4 : Math.max(1.3, 1.65 - s.score * 0.012);
      s.mPrev = s.m;
      s.mPh += dt * TAU / period;
      s.m = 0.5 - 0.5 * Math.cos(s.mPh);
      // hoop slides after a few points (easy: only a gentle drift)
      const target = easy ? (s.score >= 4 ? Math.min(32 * S, L.amp * 0.3) : 0) : (s.score >= 4 ? Math.min(L.amp, (s.score - 3) * L.amp * 0.12) : 0);
      s.amp += (target - s.amp) * Math.min(1, dt * 0.6);
      s.hPh += dt * (easy ? 0.45 : 0.55 + Math.min(0.4, s.score * 0.015));
      s.hx = s.hx0 + s.amp * Math.sin(s.hPh);
      // timers
      s.throwT += dt;
      s.cheer = Math.max(0, s.cheer - dt); s.oops = Math.max(0, s.oops - dt);
      s.nudge = Math.max(0, s.nudge - dt * 5); s.btn = Math.max(0, s.btn - dt * 5);
      s.flash = Math.max(0, s.flash - dt * 2.2); s.land = Math.max(0, s.land - dt * 6);
      s.netE = Math.max(0, s.netE - dt * 1.4); s.netAge += dt;
      s.rimE = Math.max(0, s.rimE - dt * 2.5); s.rimAge += dt;
      if (s.shot && !s.thrown && s.throwT >= RELEASE) { s.thrown = true; release(s); s.missAt = s.shot.hit ? -1 : s.throwT + 0.75 + (s.px - s.hx) / 2600; }
      if (s.throwT > 0.57 && s.throwT - dt <= 0.57) s.land = 1;
      if (s.missAt > 0 && s.throwT >= s.missAt) { s.missAt = -1; startDeliver(s, s.hx, BASE_TOP - BR * 0.9); tone({ f: 500, f2: 800, type: 'sine', dur: 0.08, vol: 0.1 }); }
      // safety net: never leave a player without a ball
      if (!s.has && !s.deliver && s.throwT > 4) startDeliver(s, s.hx, BASE_TOP - BR * 0.9);
      const d = s.deliver;
      if (d) {
        const before = d.k;
        d.k = Math.min(1, d.k + dt / d.D);
        if (before < 0.5 && d.k >= 0.5) sfxBounce(0.7);
        if (d.k >= 1) { s.deliver = null; s.has = true; s.nudge = 0.8; s.shot = null; s.cheer = 0; s.oops = 0; tone({ f: 520, f2: 700, type: 'triangle', dur: 0.07, vol: 0.13 }); }
      }
    }

    function deliverPos(s) {
      const d = s.deliver, k = d.k;
      const fx0 = lerp(d.sx, s.px, k);
      const [, hy] = holdPos(s, 0);
      if (k < 0.5) { const q = k / 0.5; return [fx0, lerp(d.sy, BFL, q * q) - Math.sin(Math.PI * q) * 90 * S * (d.sy < BFL - 20 ? 0.5 : 1), q > 0.9 ? (q - 0.9) * 10 : 0]; }
      const q = (k - 0.5) / 0.5;
      return [fx0, lerp(BFL, hy, ease(q)) - Math.sin(Math.PI * q) * 110 * S, q < 0.1 ? 1 - q * 10 : 0];
    }

    // ------------------------------------------------------------- drawing
    function drawBackground(ctx, t) {
      const g = ctx.createLinearGradient(0, 0, 0, 700);
      g.addColorStop(0, '#6cc4ff'); g.addColorStop(1, '#d8f1ff');
      ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
      sun(ctx, 1730, 215, 64, t);
      for (const c of clouds) { const x = ((c.x + t * 12 * c.s) % (W + 400)) - 200; cloud(ctx, x, c.y, c.s); }
      hills(ctx, 610, '#a5dd8c', 40, 700, 0, 5);
      // trees behind the stands
      for (let x = 90; x < W; x += 330) { circle(ctx, x, 560, 56, '#5cbf5a', 6); circle(ctx, x + 50, 585, 44, '#4fa84a', 6); }
      // pennant string
      ctx.lineWidth = 4; ctx.strokeStyle = OL;
      ctx.beginPath();
      for (let x = 0; x <= W; x += 40) { const y = 150 + Math.sin(x / W * Math.PI * 3) * 18 + 22; x ? ctx.lineTo(x, y) : ctx.moveTo(x, y); }
      ctx.stroke();
      const PC = ['#e8483b', '#ffd23f', '#3c94dd', '#3dbb7b', '#ff7eb6', '#ff8a3d'];
      for (let k = 0, x = 20; x < W; x += 80, k++) {
        const y = 150 + Math.sin(x / W * Math.PI * 3) * 18 + 22, sw = Math.sin(t * 2 + k) * 4;
        ctx.beginPath(); ctx.moveTo(x - 20, y); ctx.lineTo(x + 20, y); ctx.lineTo(x + sw, y + 42); ctx.closePath(); blob(ctx, PC[k % PC.length], 4);
      }
      // stands + crowd
      rr(ctx, -20, 630, W + 40, 120, 0); blob(ctx, '#e9d3b0', 0);
      const cheerA = clamp(crowdE, 0, 1);
      for (const c of crowd) {
        const bob = Math.sin(t * 3 + c.ph) * 2 + Math.abs(Math.sin(t * 12 + c.ph)) * 26 * cheerA;
        const x = c.x, y = c.y - bob, r = 23 * c.sz;
        ctx.beginPath(); ctx.ellipse(x, y + r + 26, r * 1.2, r * 1.1, 0, 0, TAU); blob(ctx, c.shirt, 4);
        if (cheerA > 0.25) {
          ctx.lineCap = 'round'; ctx.lineWidth = 9; ctx.strokeStyle = OL;
          ctx.beginPath(); ctx.moveTo(x - r * 0.9, y + r + 14); ctx.lineTo(x - r * 1.5, y - r * 0.4 + Math.sin(t * 14 + c.ph) * 6); ctx.moveTo(x + r * 0.9, y + r + 14); ctx.lineTo(x + r * 1.5, y - r * 0.4 - Math.sin(t * 14 + c.ph) * 6); ctx.stroke();
          ctx.lineWidth = 5; ctx.strokeStyle = c.shirt; ctx.stroke();
        }
        circle(ctx, x, y, r, c.skin, 4);
        if (c.hair) { ctx.beginPath(); ctx.arc(x, y - 2, r, Math.PI * 1.05, Math.PI * 1.95); ctx.lineTo(x, y - r * 0.55); ctx.closePath(); blob(ctx, '#5a3a22', 0); }
        ctx.fillStyle = OL;
        ctx.beginPath(); ctx.arc(x - r * 0.35, y + 1, 3.2, 0, TAU); ctx.arc(x + r * 0.35, y + 1, 3.2, 0, TAU); ctx.fill();
        ctx.beginPath(); ctx.arc(x, y + r * 0.3, cheerA > 0.25 ? 6 : 5, 0, Math.PI); ctx.lineWidth = 3; ctx.strokeStyle = OL; ctx.stroke();
      }
      // front wall of the stands
      rr(ctx, -20, 742, W + 40, 64, 0); blob(ctx, '#3c94dd', 7);
      ctx.fillStyle = 'rgba(255,255,255,.35)';
      for (let x = 30; x < W; x += 240) { rr(ctx, x, 756, 150, 36, 18); ctx.fill(); }
      // grass strip + court
      ctx.fillStyle = '#7fd36b'; ctx.fillRect(0, 806, W, COURT_Y - 806);
      ctx.fillStyle = '#3fa7b5'; ctx.fillRect(0, COURT_Y, W, H - COURT_Y);
      ctx.fillStyle = '#4bb8c4'; ctx.fillRect(0, COURT_Y + 26, W, H - COURT_Y - 26);
      ctx.beginPath(); ctx.moveTo(0, COURT_Y); ctx.lineTo(W, COURT_Y); ctx.lineWidth = 7; ctx.strokeStyle = OL; ctx.stroke();
      ctx.strokeStyle = 'rgba(255,255,255,.85)'; ctx.lineWidth = 7; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(30, COURT_Y + 26); ctx.lineTo(W - 30, COURT_Y + 26); ctx.stroke();
      // lane dividers (dashed) so every player has a clear zone
      ctx.setLineDash([22, 22]);
      for (let k = 1; k < n; k++) { const x = W - 60 - lw * k; ctx.beginPath(); ctx.moveTo(x, COURT_Y + 40); ctx.lineTo(x, H); ctx.stroke(); }
      ctx.setLineDash([]);
      // each player's floor spot
      for (const s of P) {
        ctx.beginPath(); ctx.ellipse(s.px, FLOOR + 4, 120 * S, 30 * S, 0, 0, TAU);
        ctx.fillStyle = shade(s.color, 0.25); ctx.fill(); ctx.lineWidth = 5; ctx.strokeStyle = 'rgba(255,255,255,.8)'; ctx.stroke();
        // free-throw arc toward the hoop
        ctx.beginPath(); ctx.ellipse(s.hx0, COURT_Y + 70, 170 * S, 40 * S, 0, 0, Math.PI); ctx.strokeStyle = 'rgba(255,255,255,.45)'; ctx.lineWidth = 6; ctx.stroke();
      }
    }

    function drawHoop(ctx, s) {
      const x = s.hx, sy = Math.sin(s.rimAge * 38) * s.rimE * 5 * S;
      const by = COURT_Y + 70;
      // wheeled base with spare balls
      const bw = 150 * S, bh = 46 * S, wr = 16 * S, rot = (s.hx - s.hx0) / wr;
      shadow(ctx, x, by + wr, bw * 0.62, 14 * S, 0.2);
      for (const wx of [x - bw * 0.36, x + bw * 0.36]) {
        circle(ctx, wx, by, wr, '#4a4a55', 5);
        ctx.beginPath(); ctx.moveTo(wx, by); ctx.lineTo(wx + Math.cos(rot) * wr * 0.8, by + Math.sin(rot) * wr * 0.8); ctx.lineWidth = 4; ctx.strokeStyle = '#cfd6de'; ctx.stroke();
      }
      drawBall(ctx, x - bw * 0.28, BASE_TOP - BR * 0.7, BR * 0.75, 0.6);
      drawBall(ctx, x + bw * 0.28, BASE_TOP - BR * 0.7, BR * 0.75, -0.3);
      // pole
      rr(ctx, x - 11 * S, RIM_Y - 60 * S, 22 * S, BASE_TOP - RIM_Y + 60 * S, 8 * S); blob(ctx, '#9aa3ad', 6);
      rr(ctx, x - bw / 2, BASE_TOP, bw, bh, 14 * S); blob(ctx, shade(s.color, -0.15), 6);
      ctx.fillStyle = 'rgba(255,255,255,.3)'; rr(ctx, x - bw / 2 + 10 * S, BASE_TOP + 8 * S, bw - 20 * S, 10 * S, 5 * S); ctx.fill();
      // backboard
      const BW = 100 * S, BH = 132 * S, bb = RIM_Y + 14 * S;
      rr(ctx, x - BW, bb - BH + sy * 0.4, BW * 2, BH, 16 * S); blob(ctx, '#fff', 8);
      rr(ctx, x - BW + 8 * S, bb - BH + 8 * S + sy * 0.4, BW * 2 - 16 * S, 14 * S, 7 * S); ctx.fillStyle = shade(s.color, 0.55); ctx.fill();
      rr(ctx, x - 40 * S, bb - 86 * S + sy * 0.4, 80 * S, 58 * S, 6 * S); ctx.lineWidth = 7 * S; ctx.strokeStyle = s.color; ctx.stroke();
      // rim bracket + back half of the rim
      rr(ctx, x - 14 * S, RIM_Y - 4 * S + sy, 28 * S, 20 * S, 4 * S); blob(ctx, '#9aa3ad', 4);
      ctx.beginPath(); ctx.ellipse(x, RIM_Y + sy, RW, RW * 0.24, 0, Math.PI, TAU);
      ctx.lineWidth = 15 * S; ctx.strokeStyle = OL; ctx.stroke(); ctx.lineWidth = 8 * S; ctx.strokeStyle = '#c4362b'; ctx.stroke();
    }

    function drawNet(ctx, s) {
      const x = s.hx, sy = Math.sin(s.rimAge * 38) * s.rimE * 5 * S;
      const e = s.netE, top = RIM_Y + sy, nh = NH * (1 + 0.28 * e * Math.max(0, 1 - s.netAge * 2.5));
      const rows = 4, cols = 6;
      const pt = (c, r) => {
        const q = r / rows, wHalf = RW * (1 - 0.42 * q);
        const wig = Math.sin(s.netAge * 24 - r * 1.3) * 10 * S * e * q + Math.sin(time * 2 + s.i) * 1.5 * q;
        const ang = Math.PI * (c / cols);
        return [x - Math.cos(ang) * wHalf + wig, top + nh * q + Math.sin(ang) * RW * 0.22 * (1 - q)];
      };
      ctx.lineCap = 'round'; ctx.lineJoin = 'round';
      for (const pass of [0, 1]) {
        ctx.beginPath();
        for (let c = 0; c <= cols; c++) {
          for (let r = 0; r < rows; r++) {
            const [ax, ay] = pt(c, r), [bx, by] = pt(Math.min(cols, c + 1), r + 1), [dx, dy] = pt(Math.max(0, c - 1), r + 1);
            ctx.moveTo(ax, ay); ctx.lineTo(bx, by); ctx.moveTo(ax, ay); ctx.lineTo(dx, dy);
          }
        }
        ctx.lineWidth = pass ? 4 * S : 8 * S; ctx.strokeStyle = pass ? '#fff' : 'rgba(59,36,22,.55)'; ctx.stroke();
      }
      // front half of the rim
      ctx.beginPath(); ctx.ellipse(x, top, RW, RW * 0.24, 0, 0, Math.PI);
      ctx.lineWidth = 16 * S; ctx.strokeStyle = OL; ctx.stroke(); ctx.lineWidth = 9 * S; ctx.strokeStyle = '#e8483b'; ctx.stroke();
      ctx.beginPath(); ctx.ellipse(x, top + 1, RW * 0.8, RW * 0.16, 0, 0.5, 1.4); ctx.lineWidth = 3 * S; ctx.strokeStyle = 'rgba(255,255,255,.6)'; ctx.stroke();
    }

    function drawMeter(ctx, s, t) {
      const { ringX: x, ringY: y, R } = s;
      const LW = 26 * S, c = sweet(s);
      const inZone = s.has && Math.abs(s.m - c) <= HALF;
      ctx.save();
      if (!s.has) ctx.globalAlpha = 0.55;
      const bump = 1 + s.flash * 0.08;
      ctx.translate(x, y); ctx.scale(bump, bump); ctx.translate(-x, -y);
      // soft glow when ready & in zone
      if (inZone) { ctx.beginPath(); ctx.arc(x, y, R + LW * 1.6, 0, TAU); ctx.fillStyle = 'rgba(255,240,140,.35)'; ctx.fill(); }
      circle(ctx, x, y, R - LW / 2 - 2, '#fffaf2', 0);
      ring(ctx, x, y, R, s.m, s.color, LW, '#e7eef3');
      // sweet spot: green band just outside the track
      const a0 = -Math.PI / 2 + TAU * (c - HALF), a1 = -Math.PI / 2 + TAU * (c + HALF), ac = -Math.PI / 2 + TAU * c;
      const pa = TAU * PW;
      const ro = R + LW * 0.95, pulse = 0.5 + 0.5 * Math.sin(t * 6);
      ctx.lineCap = 'round';
      ctx.beginPath(); ctx.arc(x, y, ro, a0, a1); ctx.lineWidth = LW * 1.4; ctx.strokeStyle = `rgba(120,255,140,${0.25 + 0.25 * pulse + (inZone ? 0.3 : 0)})`; ctx.stroke();
      ctx.beginPath(); ctx.arc(x, y, ro, a0, a1); ctx.lineWidth = LW * 0.8 + 8; ctx.strokeStyle = OL; ctx.stroke();
      ctx.beginPath(); ctx.arc(x, y, ro, a0, a1); ctx.lineWidth = LW * 0.8; ctx.strokeStyle = inZone ? '#8ff59c' : '#3dbb7b'; ctx.stroke();
      ctx.beginPath(); ctx.arc(x, y, ro, ac - pa, ac + pa); ctx.lineWidth = LW * 0.8; ctx.strokeStyle = '#ffd23f'; ctx.stroke();
      ctx.lineCap = 'butt';
      star(ctx, x + Math.cos(ac) * (ro + LW * 1.05), y + Math.sin(ac) * (ro + LW * 1.05), 13 * S, '#ffd23f', 3.5, t * 1.5);
      // press flash at the spot where the button was pressed
      if (s.flash > 0) {
        const fa = -Math.PI / 2 + TAU * s.flashM;
        ctx.globalAlpha = (s.has ? 0.55 : 1) * s.flash;
        ctx.beginPath(); ctx.arc(x + Math.cos(fa) * R, y + Math.sin(fa) * R, LW * (1 + (1 - s.flash) * 1.5), 0, TAU);
        ctx.lineWidth = 6; ctx.strokeStyle = s.flashOk ? '#ffd23f' : '#fff'; ctx.stroke();
        ctx.globalAlpha = s.has ? 1 : 0.55;
      }
      // the marker: a little basketball riding the ring
      const ma = -Math.PI / 2 + TAU * s.m;
      drawBall(ctx, x + Math.cos(ma) * R, y + Math.sin(ma) * R, LW * 0.82 * (inZone ? 1.12 : 1), s.mPh * 2, 0, 4);
      // the button in the middle
      pressCue(ctx, x, y + 4 * S, R * 0.42, s.color, s.btn, inZone ? t * 2.5 : 0);
      ctx.restore();
    }

    function drawPlayer(ctx, s, t) {
      const jump = jumpOf(s);
      const throwing = s.throwT < 0.62;
      let arms = 'down', tilt = 0, headTilt = 0;
      if (throwing && s.throwT > 0.03) { arms = 'up'; tilt = -0.1 * Math.sin(Math.PI * clamp(s.throwT / 0.6, 0, 1)); }
      else if (s.cheer > 0) arms = 'cheer';
      else if (s.oops > 0) { arms = 'reach'; headTilt = Math.sin(s.oops * 9) * 0.18; }
      else if (s.deliver && s.deliver.k > 0.55) arms = 'reach';
      const squash = Math.max(s.throwT < 0.07 ? s.throwT / 0.07 * 0.7 : 0, s.land * 0.5, s.nudge * 0.4);
      critter(ctx, s.chef, s.px, FLOOR, CH, { jump, arms, tilt, headTilt, squash, time: t });
      // ball in the hands (or rising overhead just before release)
      if (s.has || (s.shot && !s.thrown)) {
        const [hx, hy] = holdPos(s, jump), [ox, oy] = overPos(s, jump);
        const k = s.has ? 0 : ease(s.throwT / RELEASE);
        drawBall(ctx, lerp(hx, ox, k), lerp(hy, oy, k) + (s.has ? Math.sin(t * 3.2 + s.i) * 2 : 0), BR, s.has ? Math.sin(t * 1.5) * 0.3 : -s.throwT * 10);
        if (s.has && arms === 'down') {
          const f = FUR[s.kind];
          for (const side of [-1, 1]) circle(ctx, s.px + side * BR * 0.98, hy + 6 * S, 13 * SC * 1.05, f.paw, 4);
        }
      }
      if (n > 1 || s.name) nameTag(ctx, s.name, s.px, FLOOR + 62 * Math.min(1, S), s.color, Math.round(30 * Math.min(1.15, S)));
    }

    function drawFlyBall(ctx, b) {
      // floor shadow
      const hgt = clamp((BFL - b.y) / 600, 0, 1);
      shadow(ctx, b.x, FLOOR - 2, BR * (1 - hgt * 0.5), BR * 0.25 * (1 - hgt * 0.5), 0.2 * (1 - hgt * 0.7));
      const tr = b.trail;
      if (tr.length > 2) {
        if (b.perfect) {
          const cols = ['#e8483b', '#ff8a3d', '#ffd23f', '#fff3a0'];
          for (let k = 0; k < tr.length; k += 2) {
            const q = k / tr.length;
            ctx.beginPath(); ctx.arc(tr[k], tr[k + 1], BR * (0.35 + q * 0.9) * (0.9 + Math.random() * 0.2), 0, TAU);
            ctx.fillStyle = cols[Math.min(3, Math.floor(q * 4))]; ctx.globalAlpha = 0.25 + q * 0.6; ctx.fill();
          }
          ctx.globalAlpha = 1;
        } else {
          for (let k = 0; k < tr.length; k += 4) { const q = k / tr.length; ctx.beginPath(); ctx.arc(tr[k], tr[k + 1], BR * (0.3 + q * 0.5), 0, TAU); ctx.fillStyle = `rgba(255,255,255,${0.12 + q * 0.3})`; ctx.fill(); }
        }
      }
      const fade = b.st === 'loose' ? clamp((2.6 - b.life) / 0.5, 0, 1) : 1;
      if (fade < 1) ctx.globalAlpha = fade;
      if (b.perfect && b.st === 'fly') { ctx.beginPath(); ctx.arc(b.x, b.y, BR * 1.45, 0, TAU); ctx.fillStyle = 'rgba(255,200,60,.45)'; ctx.fill(); }
      drawBall(ctx, b.x, b.y, BR, b.rot, b.sq);
      ctx.globalAlpha = 1;
    }

    return {
      update(dt, t) {
        dt = Math.min(dt, 0.05);
        time = t;
        crowdE = Math.max(0, crowdE - dt * 0.9); cheerCool = Math.max(0, cheerCool - dt);
        for (const s of P) updatePlayer(s, dt);
        updateBalls(dt);
      },

      draw(ctx, t, dt = 1 / 60) {
        if (!ctx) return;
        dt = Math.min(dt || 0, 0.05);
        ctx.save();
        sh.apply(ctx, dt);
        drawBackground(ctx, t);
        for (const s of P) drawHoop(ctx, s);
        for (const b of balls) if (b.behind) drawBall(ctx, b.x, b.y, BR, b.rot);
        for (const s of P) drawNet(ctx, s);
        for (const s of P) { drawMeter(ctx, s, t); drawPlayer(ctx, s, t); }
        for (const s of P) if (s.deliver) {
          const [x, y, sq] = deliverPos(s);
          const hgt = clamp((BFL - y) / 400, 0, 1);
          shadow(ctx, x, FLOOR - 2, BR * (1 - hgt * 0.4), BR * 0.25, 0.2 * (1 - hgt * 0.6));
          drawBall(ctx, x, y, BR, s.deliver.k * 9, sq);
        }
        for (const b of balls) if (!b.behind) drawFlyBall(ctx, b);
        fx.draw(ctx, dt);
        fl.draw(ctx, dt);
        if (t < 4 && !api.demo) {
          ctx.globalAlpha = clamp((4 - t) / 0.5, 0, 1);
          text(ctx, 'לוחצים כשהכדור על הירוק!', W / 2, 590, 76, '#fff');
          ctx.globalAlpha = 1;
        }
        ctx.restore();
      },

      press,
      release() {},

      bot(i, t, dt) {
        const s = P[i]; if (!s) return false;
        const b = s.bot;
        if (b.hold > 0) { b.hold -= dt; return true; }
        if (!s.has) { b.aim = null; return false; }
        if (b.aim == null) {
          const sig = HALF * (Math.random() < 0.1 ? 1.8 : 0.62);
          b.aim = gauss() * sig; b.wait = rand(0.12, 0.7);
        }
        if (b.wait > 0) { b.wait -= dt; return false; }
        const target = clamp(sweet(s) + b.aim, 0.03, 0.97);
        if (s.m !== s.mPrev && (s.mPrev - target) * (s.m - target) <= 0) { b.hold = 0.06; b.aim = null; return true; }
        return false;
      },

      scores() { return P.map((s) => s.score); },
      result() {
        const total = P.reduce((a, s) => a + s.score, 0);
        const two = (easy ? 9 : 7) * n, three = (easy ? 17 : 13) * n;
        return { stars: starsFrom(total, two, three), line: `קלעתם ${total} נקודות לסל!` };
      },
      phone(i) { const s = P[i]; return { label: 'לזרוק', icon: s && s.has ? 'play' : 'wave' }; },
    };
  },
};

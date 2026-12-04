// קפיצות — auto-runner: every player runs along their own lane; press to jump over logs, puddles,
// hedges and sleepy turtles, and grab the coins floating above them. Tripping only costs a moment.
import { OL, W, H, HUD_H, TAU, rand, clamp, lerp, ease, easeOutBack, rr, blob, circle, ellipse, shine, star, text, face, critter, pressCue, particles, floaters, starsFrom } from './kit.js';

// ---- lane geometry (virtual lane units; y = 0 is the running surface, negative is up)
const LH0 = 490;          // virtual lane height that maps to the screen lane
const KMAX = 1.7;         // max zoom (1 player)
const G = 70;             // ground strip depth below the running surface
const CH = 200;           // character height

const TYPES = {
  log: { w: 130, h: 62 },
  puddle: { w: 180, h: 26 },
  hedge: { w: 120, h: 88 },
  turtle: { w: 136, h: 72 },
};
const TYPE_KEYS = Object.keys(TYPES);

const hash = (j, s = 0) => { const v = Math.sin(j * 127.1 + s * 311.7) * 43758.5453; return v - Math.floor(v); };
const mix = (a, b, f) => {
  const pa = parseInt(a.slice(1), 16), pb = parseInt(b.slice(1), 16);
  const c = (sh) => Math.round(lerp((pa >> sh) & 255, (pb >> sh) & 255, f));
  return '#' + ((1 << 24) | (c(16) << 16) | (c(8) << 8) | c(0)).toString(16).slice(1);
};

const icon = `<svg viewBox="0 0 200 200"><rect width="200" height="200" rx="30" fill="#bfeee9"/>
<circle cx="40" cy="44" r="16" fill="#ffd23f" stroke="#3b2416" stroke-width="5"/>
<path d="M0,122 Q50,92 100,114 T200,106 V150 H0 Z" fill="#8fd67a" stroke="#3b2416" stroke-width="6"/>
<path d="M0,148 H200 V170 Q200,200 170,200 H30 Q0,200 0,170 Z" fill="#7fd8cf"/><path d="M0,148 H200" stroke="#3b2416" stroke-width="7"/>
<path d="M18,168 h22 M84,176 h26 M150,166 h24" stroke="#3fb3a8" stroke-width="6" stroke-linecap="round"/>
<rect x="34" y="116" width="74" height="34" rx="17" fill="#c98a4b" stroke="#3b2416" stroke-width="7"/>
<path d="M44,126 h22 M56,138 h26" stroke="#8a5a3b" stroke-width="4" stroke-linecap="round"/>
<ellipse cx="96" cy="133" rx="10" ry="16" fill="#f2c98a" stroke="#3b2416" stroke-width="5"/>
<path d="M52,92 Q92,22 150,52" fill="none" stroke="#fff" stroke-width="6" stroke-dasharray="3 13" stroke-linecap="round"/>
<circle cx="70" cy="62" r="12" fill="#ffd23f" stroke="#3b2416" stroke-width="5"/>
<circle cx="102" cy="44" r="12" fill="#ffd23f" stroke="#3b2416" stroke-width="5"/>
<ellipse cx="150" cy="150" rx="26" ry="6" fill="#000" opacity=".15"/>
<path d="M128,66 L112,50 M172,66 L188,50" stroke="#3b2416" stroke-width="12" stroke-linecap="round"/>
<path d="M128,66 L112,50 M172,66 L188,50" stroke="#ffd23f" stroke-width="5" stroke-linecap="round"/>
<path d="M136,100 l-4,12 M164,100 l4,12" stroke="#3b2416" stroke-width="10" stroke-linecap="round"/>
<path d="M136,100 l-4,12 M164,100 l4,12" stroke="#f39a1e" stroke-width="5" stroke-linecap="round"/>
<ellipse cx="150" cy="74" rx="32" ry="30" fill="#ffd23f" stroke="#3b2416" stroke-width="7"/>
<circle cx="140" cy="68" r="5" fill="#3b2416"/><circle cx="160" cy="68" r="5" fill="#3b2416"/>
<path d="M144,78 L150,86 L156,78 Z" fill="#f39a1e" stroke="#3b2416" stroke-width="3" stroke-linejoin="round"/>
<path d="M142,46 q4,-12 10,-2 q4,-10 9,1" fill="none" stroke="#3b2416" stroke-width="5" stroke-linecap="round"/></svg>`;

// ------------------------------------------------------------- scenery
function hillBand(ctx, x0, x1, y, amp, wl, off, fill, lw = 6) {
  ctx.beginPath(); ctx.moveTo(x0, G + 10);
  for (let x = x0; x <= x1 + 30; x += 30) ctx.lineTo(x, y - Math.sin((x - off) / wl * TAU) * amp - Math.sin((x - off) / (wl * 0.37) * TAU) * amp * 0.28);
  ctx.lineTo(x1 + 30, G + 10); ctx.closePath();
  ctx.fillStyle = fill; ctx.fill();
  if (lw) { ctx.lineWidth = lw; ctx.strokeStyle = 'rgba(59,36,22,.3)'; ctx.stroke(); }
}
const hillY = (x, y, amp, wl, off) => y - Math.sin((x - off) / wl * TAU) * amp - Math.sin((x - off) / (wl * 0.37) * TAU) * amp * 0.28;

function tree(ctx, x, y, s, kind) {
  ctx.save(); ctx.translate(x, y); ctx.scale(s, s);
  rr(ctx, -9, -70, 18, 72, 6); blob(ctx, '#a8703f', 5);
  if (kind < 0.5) {
    circle(ctx, 0, -100, 46, '#4fb35a', 6);
    ctx.beginPath(); ctx.arc(-14, -114, 16, 0, TAU); ctx.fillStyle = 'rgba(255,255,255,.25)'; ctx.fill();
  } else {
    ctx.beginPath(); ctx.moveTo(0, -170); ctx.lineTo(42, -60); ctx.lineTo(-42, -60); ctx.closePath(); blob(ctx, '#3f9f62', 6);
    ctx.beginPath(); ctx.moveTo(0, -170); ctx.lineTo(14, -130); ctx.lineTo(-6, -126); ctx.closePath(); ctx.fillStyle = 'rgba(255,255,255,.22)'; ctx.fill();
  }
  ctx.restore();
}

function puff(ctx, x, y, s) {
  const C = [[0, 0, 42], [46, -26, 52], [100, -8, 44], [56, 12, 38], [130, 14, 30], [-30, 16, 28]];
  ctx.save(); ctx.translate(x, y); ctx.scale(s, s);
  ctx.fillStyle = '#d2e4f2';
  for (const [cx, cy, r] of C) { ctx.beginPath(); ctx.arc(cx, cy, r + 5, 0, TAU); ctx.fill(); }
  ctx.fillStyle = '#fff';
  for (const [cx, cy, r] of C) { ctx.beginPath(); ctx.arc(cx, cy, r, 0, TAU); ctx.fill(); }
  ctx.fillStyle = '#eef5fb'; rr(ctx, -40, 18, 196, 22, 11); ctx.fill();
  ctx.restore();
}

function bush(ctx, x, y, s, flower) {
  ctx.save(); ctx.translate(x, y); ctx.scale(s, s);
  ctx.beginPath();
  ctx.arc(-26, -18, 24, Math.PI * 0.9, Math.PI * 1.9); ctx.arc(4, -34, 28, Math.PI * 1.1, Math.PI * 1.95); ctx.arc(30, -16, 22, Math.PI * 1.3, Math.PI * 0.1);
  ctx.lineTo(44, 0); ctx.lineTo(-48, 0); ctx.closePath();
  blob(ctx, '#62bf5a', 5);
  if (flower) for (const [fx, fy] of [[-22, -22], [8, -38], [26, -16]]) { ctx.beginPath(); ctx.arc(fx, fy, 6, 0, TAU); ctx.fillStyle = flower; ctx.fill(); ctx.lineWidth = 2.5; ctx.strokeStyle = OL; ctx.stroke(); }
  ctx.restore();
}

function fence(ctx, x, y) {
  ctx.save(); ctx.translate(x, y);
  rr(ctx, -80, -44, 160, 12, 5); blob(ctx, '#f6e2c0', 4);
  for (let k = -1; k <= 1; k++) { ctx.beginPath(); ctx.moveTo(k * 60 - 8, 0); ctx.lineTo(k * 60 - 8, -56); ctx.lineTo(k * 60, -66); ctx.lineTo(k * 60 + 8, -56); ctx.lineTo(k * 60 + 8, 0); ctx.closePath(); blob(ctx, '#fff3dc', 4); }
  ctx.restore();
}

// ------------------------------------------------------------- obstacles + coins
function drawObstacle(ctx, o, t) {
  const { w, h } = TYPES[o.type];
  if (o.type === 'log') {
    rr(ctx, -w / 2, -h, w, h, h / 2); blob(ctx, '#c98a4b', 7);
    ctx.lineCap = 'round'; ctx.strokeStyle = '#8a5a3b'; ctx.lineWidth = 5;
    for (const [x0, y0, l] of [[-44, -44, 40], [-20, -22, 50], [-50, -16, 18], [6, -46, 30]]) { ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x0 + l, y0); ctx.stroke(); }
    ellipse(ctx, w / 2 - 16, -h / 2, 17, h / 2 - 2, '#f2c98a', 6);
    ctx.beginPath(); ctx.ellipse(w / 2 - 16, -h / 2, 8, 15, 0, 0, TAU); ctx.lineWidth = 3; ctx.strokeStyle = '#c98a4b'; ctx.stroke();
    // sprout
    ctx.beginPath(); ctx.moveTo(-18, -h + 2); ctx.quadraticCurveTo(-20, -h - 18, -10, -h - 26); ctx.lineWidth = 5; ctx.strokeStyle = OL; ctx.stroke();
    ellipse(ctx, -2, -h - 28, 13, 7, '#6cc04a', 4, -0.4);
    ellipse(ctx, -30, -h - 18, 11, 6, '#6cc04a', 4, 0.5);
  } else if (o.type === 'puddle') {
    ellipse(ctx, 0, -4, w / 2, 17, '#5fc4f0', 6);
    ctx.beginPath(); ctx.ellipse(-30, -8, 36, 6, 0, 0, TAU); ctx.fillStyle = 'rgba(255,255,255,.55)'; ctx.fill();
    const rp = (t * 0.8 + o.seed) % 1;
    ctx.globalAlpha = 1 - rp; ctx.beginPath(); ctx.ellipse(34, -4, 10 + rp * 40, 3 + rp * 8, 0, 0, TAU); ctx.lineWidth = 3; ctx.strokeStyle = '#fff'; ctx.stroke(); ctx.globalAlpha = 1;
    // little rubber duck
    const by = Math.sin(t * 3 + o.seed * 9) * 3;
    ctx.save(); ctx.translate(18, -14 + by);
    ellipse(ctx, 0, 0, 20, 13, '#ffd23f', 4);
    circle(ctx, 14, -16, 11, '#ffd23f', 4);
    ctx.beginPath(); ctx.moveTo(23, -16); ctx.lineTo(33, -13); ctx.lineTo(23, -10); ctx.closePath(); blob(ctx, '#ff8a3d', 3);
    ctx.beginPath(); ctx.arc(16, -19, 2.6, 0, TAU); ctx.fillStyle = OL; ctx.fill();
    ctx.restore();
  } else if (o.type === 'hedge') {
    ctx.beginPath();
    ctx.moveTo(-w / 2, 0); ctx.arc(-30, -40, 34, Math.PI * 0.75, Math.PI * 1.55); ctx.arc(4, -60, 32, Math.PI * 1.15, Math.PI * 1.9); ctx.arc(32, -36, 30, Math.PI * 1.4, Math.PI * 0.2);
    ctx.lineTo(w / 2, 0); ctx.closePath(); blob(ctx, '#4fb35a', 7);
    ctx.beginPath(); ctx.arc(-34, -50, 13, 0, TAU); ctx.arc(-2, -72, 11, 0, TAU); ctx.fillStyle = 'rgba(255,255,255,.22)'; ctx.fill();
    for (const [fx, fy, c] of [[-36, -26, '#ff7eb6'], [10, -44, '#fff'], [34, -22, '#ffd23f'], [-8, -16, '#ff7eb6']]) {
      for (let p = 0; p < 5; p++) { ctx.beginPath(); ctx.arc(fx + Math.cos(p * TAU / 5) * 5, fy + Math.sin(p * TAU / 5) * 5, 4, 0, TAU); ctx.fillStyle = c; ctx.fill(); }
      ctx.beginPath(); ctx.arc(fx, fy, 3, 0, TAU); ctx.fillStyle = '#ffb02e'; ctx.fill();
    }
  } else { // sleepy turtle, head toward the runner (right)
    for (const fx of [-36, 30]) ellipse(ctx, fx, -4, 14, 8, '#a8e070', 4);
    // head
    ctx.save(); ctx.translate(58, -22 + Math.sin(t * 1.6 + o.seed) * 2);
    ellipse(ctx, 0, 0, 22, 18, '#a8e070', 5);
    ctx.beginPath(); ctx.arc(6, -4, 6, 0.15 * Math.PI, 0.85 * Math.PI); ctx.lineWidth = 3.5; ctx.strokeStyle = OL; ctx.lineCap = 'round'; ctx.stroke();
    ctx.beginPath(); ctx.arc(12, 7, 5, 0.1 * Math.PI, 0.9 * Math.PI); ctx.lineWidth = 3; ctx.stroke();
    ctx.beginPath(); ctx.ellipse(-2, 6, 5, 3, 0, 0, TAU); ctx.fillStyle = 'rgba(255,110,140,.55)'; ctx.fill();
    ctx.restore();
    // shell
    ctx.beginPath(); ctx.moveTo(-60, -8); ctx.bezierCurveTo(-60, -h - 18, 50, -h - 18, 50, -8); ctx.closePath(); blob(ctx, '#56b04a', 7);
    ctx.fillStyle = '#3f9443';
    for (const [sx, sy, r] of [[-5, -46, 15], [-34, -28, 11], [24, -28, 11]]) { ctx.beginPath(); for (let k = 0; k < 6; k++) { const a = k * TAU / 6; ctx.lineTo(sx + Math.cos(a) * r, sy + Math.sin(a) * r); } ctx.closePath(); ctx.fill(); }
    ctx.beginPath(); ctx.ellipse(-22, -52, 12, 6, -0.5, 0, TAU); ctx.fillStyle = 'rgba(255,255,255,.3)'; ctx.fill();
    rr(ctx, -64, -14, 118, 14, 7); blob(ctx, '#d8e98a', 5);
    // Zzz
    if (!o.hit) for (let k = 0; k < 2; k++) {
      const ph = (t * 0.5 + k * 0.5 + o.seed) % 1;
      ctx.globalAlpha = Math.sin(ph * Math.PI);
      text(ctx, 'z', 80 + ph * 26 + k * 4, -60 - ph * 60, 26 + ph * 14, '#fff', { stroke: OL, lw: 5 });
    }
    ctx.globalAlpha = 1;
  }
}

function drawCoin(ctx, c, t) {
  const bob = Math.sin(t * 4 + c.ph) * 5;
  if (c.star) { star(ctx, 0, bob, 34, '#ffe066', 5, Math.sin(t * 3 + c.ph) * 0.25); return; }
  const sp = Math.cos(t * 4 + c.ph);
  const rx = Math.max(4, 26 * Math.abs(sp));
  ellipse(ctx, 0, bob, rx, 26, sp > 0 ? '#ffd23f' : '#f2b318', 5);
  if (rx > 12) { ctx.beginPath(); ctx.ellipse(0, bob, rx * 0.6, 16, 0, 0, TAU); ctx.lineWidth = 3; ctx.strokeStyle = '#d99a00'; ctx.stroke(); }
  ctx.beginPath(); ctx.ellipse(-rx * 0.35, bob - 10, rx * 0.22, 6, -0.5, 0, TAU); ctx.fillStyle = 'rgba(255,255,255,.7)'; ctx.fill();
}

// ------------------------------------------------------------- game
export default {
  id: 'jump',
  title: 'קפיצות',
  color: '#2ec4b6',
  how: 'קופצים מעל המכשולים ואוספים מטבעות!',
  duration: 70,
  music: 'race',
  icon,
  create(api) {
    const n = api.players.length;
    const easy = api.easy !== false;
    const DUR = 70;
    const JH = easy ? 205 : 190, TAIR = easy ? 0.86 : 0.76;
    const V0 = 4 * JH / TAIR, GRAV = 2 * V0 / TAIR;
    const SP0 = easy ? 330 : 420, SP1 = easy ? 540 : 700;
    const GAP0 = easy ? [1.9, 3.0] : [1.45, 2.5], GAP1 = easy ? [1.4, 2.3] : [1.05, 1.9];
    const SHRINK = easy ? 0.68 : 0.8;
    const tone = api.tone, noise = api.noise;

    const laneH = (H - HUD_H) / n;
    const L = api.players.map((pl, i) => {
      const top = HUD_H + i * laneH, bottom = top + laneH;
      const k = Math.min(laneH / LH0, KMAX);
      const VW = W / k;
      return {
        i, pl, top, clipTop: i === 0 ? 0 : top, bottom, k, VW, groundY: bottom - G * k, CX: VW - (n === 1 ? 230 : 300),
        skyTop: mix('#6fc2ff', pl.color, 0.16), skyBot: mix('#e6f6ff', pl.light, 0.55),
        soil: mix(pl.light, pl.color, 0.45), soilDark: mix(pl.light, pl.dark, 0.55), trips: 0,
        d: rand(0, 3000), slow: 1, y: 0, vy: 0, air: false, hold: false, holdT: 0, buffer: 0,
        state: 'run', tripT: 0, squash: 0, phase: rand(0, 6), lastStep: 0, pressFlash: 0,
        obs: [], coins: [], nextPos: 0, score: 0, cleared: 0, coinsGot: 0, streak: 0, streakT: 0,
        botTarget: null, botOff: 0, botHold: 0,
        fx: particles(), fl: floaters(), shake: 0, lastType: '', sameRun: 0, seed: rand(0, 100),
      };
    });
    let clock = 0, started = false;
    const scoreArr = L.map(() => 0);

    const speedAt = (t) => lerp(SP0, SP1, Math.pow(clamp(t / DUR, 0, 1), 1.15));
    // height of the reference (tap) jump arc at time tau from the apex
    const arcH = (tau) => Math.max(0, JH - GRAV * tau * tau / 2);

    function generate(l, t) {
      const ahead = l.d + l.CX + 600;
      while (l.nextPos < ahead) {
        const pos = l.nextPos;
        const sp = speedAt(t + Math.max(0, pos - l.d) / speedAt(t));
        let type = TYPE_KEYS[Math.floor(Math.random() * TYPE_KEYS.length)];
        if (type === l.lastType && l.sameRun >= 1) type = TYPE_KEYS[(TYPE_KEYS.indexOf(type) + 1 + Math.floor(Math.random() * 3)) % 4];
        l.sameRun = type === l.lastType ? l.sameRun + 1 : 0; l.lastType = type;
        l.obs.push({ type, pos, seed: rand(0, 10), hit: false, done: false, fx: 0, fy: 0, fvx: 0, fvy: 0, rot: 0, vr: 0, life: 0 });
        // coin arc that follows a well-timed jump
        if (Math.random() < 0.75) {
          const tau = 0.2, isStar = Math.random() < 0.15;
          for (const u of [-1, 0, 1]) l.coins.push({ pos: pos + u * tau * sp, h: arcH(Math.abs(u) * tau) + CH * 0.5, ph: rand(0, 6) + u, star: isStar && u === 0, got: false });
        }
        const prog = clamp((t + (pos - l.d) / sp) / DUR, 0, 1);
        const gt = rand(lerp(GAP0[0], GAP1[0], prog), lerp(GAP0[1], GAP1[1], prog));
        // a little row of coins to run through on longer gaps
        if (gt > 2.0 && Math.random() < 0.5) {
          const mid = pos + gt * sp * 0.5;
          for (let k = -1; k <= 1; k++) l.coins.push({ pos: mid + k * 85, h: CH * 0.45, ph: rand(0, 6) + k, star: false, got: false });
        }
        l.nextPos = pos + gt * sp;
      }
    }

    for (const l of L) { l.nextPos = l.d + l.CX + 2.2 * SP0 + rand(0, 0.5) * SP0; generate(l, 0); }

    function jump(l) {
      l.air = true; l.vy = V0; l.hold = true; l.holdT = 0; l.buffer = 0; l.squash = 0;
      l.fx.burst(l.CX + 20, -4, ['#fff', '#f3e3c8'], 6, 220, { gravity: -150, size: 0.7 });
      tone({ f: 420, f2: 840, type: 'sine', dur: 0.16, vol: 0.2 });
      tone({ f: 630, f2: 1260, type: 'triangle', dur: 0.1, vol: 0.06, at: 0.03 });
    }

    function trip(l, o) {
      o.hit = true; o.done = true;
      o.fvx = -rand(380, 520); o.fvy = rand(780, 950); o.vr = -rand(7, 11);
      l.state = 'trip'; l.tripT = 0; l.trips++; l.slow = 0.12; l.streak = 0;
      if (!l.air || l.y < 60) { l.air = true; l.vy = 520; }
      l.hold = false; l.shake = 14;
      const ox = l.CX - (o.pos - l.d);
      l.fx.burst(ox, -40, ['#ffffff', '#efe6d8', '#d9cbb8'], 14, 380, { gravity: -120, size: 1.4 });
      l.fx.burst(ox, -40, ['#ffd23f', '#fff'], 6, 500, { gravity: 600, size: 0.6, shape: 'star' });
      if (o.type === 'puddle') l.fx.burst(ox, -10, ['#5fc4f0', '#bfe8ff', '#fff'], 16, 600, { gravity: 1800, size: 0.7 });
      tone({ f: 520, f2: 160, type: 'triangle', dur: 0.28, vol: 0.26 });
      tone({ f: 260, f2: 520, type: 'sine', dur: 0.18, vol: 0.14, at: 0.22 });
      noise({ dur: 0.18, vol: 0.2, type: 'lowpass', f: 700 });
    }

    function scorePt(l) { l.score++; scoreArr[l.i] = l.score; }

    function updateLane(l, dt, t) {
      generate(l, t);
      // lane speed (slowed after a trip)
      if (l.state === 'run') l.slow = Math.min(1, l.slow + dt * 1.6);
      const sp = speedAt(t) * l.slow;
      l.d += sp * dt;
      l.phase += dt * (sp / 52 + 2);
      l.squash = Math.max(0, l.squash - dt * 5);
      l.pressFlash = Math.max(0, l.pressFlash - dt * 4);
      l.buffer = Math.max(0, l.buffer - dt);
      l.streakT -= dt; if (l.streakT <= 0) l.streak = 0;

      // vertical motion
      if (l.air) {
        let g = GRAV;
        if (l.state === 'run' && l.hold && l.vy > 0 && l.holdT < 0.2) { g *= 0.45; l.holdT += dt; }
        l.vy -= g * dt; l.y += l.vy * dt;
        if (l.y <= 0) {
          l.y = 0; l.vy = 0; l.air = false;
          l.squash = 1;
          l.fx.burst(l.CX, -4, ['#fff', '#f3e3c8'], 7, 260, { gravity: -100, size: 0.8 });
          noise({ dur: 0.08, vol: 0.1, type: 'lowpass', f: 500 });
          if (l.state === 'run' && l.buffer > 0) jump(l);
        }
      }
      if (l.state === 'trip') {
        l.tripT += dt;
        if (l.tripT > 1.05) { l.state = 'run'; l.squash = 0.8; }
      } else if (!l.air) {
        // footsteps dust
        const step = Math.floor(l.phase / Math.PI);
        if (step !== l.lastStep) { l.lastStep = step; if (step % 2 === 0) l.fx.burst(l.CX + 34, -6, ['#ffffff', '#f3e3c8'], 2, 120, { gravity: -60, size: 0.55 }); }
      }

      // obstacles
      for (const o of l.obs) {
        const { w, h } = TYPES[o.type];
        const dist = o.pos - l.d;
        if (o.hit) {
          o.life += dt; o.fvy -= 2400 * dt; o.fx += o.fvx * dt; o.fy += o.fvy * dt; o.rot += o.vr * dt;
          continue;
        }
        if (o.done) continue;
        const reach = (w / 2 + 22) * SHRINK;
        if (l.state === 'run' && Math.abs(dist) < reach && l.y < h * SHRINK) { trip(l, o); continue; }
        if (dist < -reach) {
          o.done = true; l.cleared++; scorePt(l);
          l.fl.add('+1', l.CX - 70, -CH - 40, '#fff', 64);
          l.fx.sparkle(l.CX, -CH * 0.5, '#bff7f0', 6);
          tone({ f: 880, f2: 1320, type: 'sine', dur: 0.12, vol: 0.14 });
        }
      }
      const off = l.VW - l.CX + 400;
      if (l.obs.length > 12 || (l.obs[0] && l.obs[0].pos - l.d < -off)) l.obs = l.obs.filter((o) => o.pos - l.d > -off && (!o.hit || o.life < 1.4));

      // coins
      const bodyY = l.y + CH * 0.5;
      for (const c of l.coins) {
        if (c.got) { c.gt += dt; continue; }
        const dx = c.pos - l.d, dy = c.h - bodyY;
        if (l.state === 'run' && dx * dx + dy * dy < 82 * 82) {
          c.got = true; c.gt = 0; l.coinsGot++; scorePt(l);
          l.streak++; l.streakT = 0.8;
          const sx = l.CX - dx;
          l.fx.sparkle(sx, -c.h, '#ffd23f', 10);
          if (c.star) l.fl.add('+1', sx, -c.h - 50, '#ffd23f', 70);
          const f0 = 988 * Math.pow(1.06, Math.min(8, l.streak - 1));
          tone({ f: f0, type: 'square', dur: 0.06, vol: 0.07 });
          tone({ f: f0 * 1.5, type: 'triangle', dur: 0.18, vol: 0.14, at: 0.05 });
        }
      }
      if (l.coins.length > 40 || (l.coins[0] && l.coins[0].pos - l.d < -off)) l.coins = l.coins.filter((c) => c.pos - l.d > -off && (!c.got || c.gt < 0.5));
      l.shake *= Math.pow(0.004, dt);
    }

    // ------------------------------------------------------------- drawing
    function drawLane(ctx, l, t, dt) {
      const { k, VW, CX, d } = l;
      ctx.save();
      ctx.beginPath(); ctx.rect(0, l.clipTop, W, l.bottom - l.clipTop); ctx.clip();
      // sky
      const g = ctx.createLinearGradient(0, l.clipTop, 0, l.groundY);
      g.addColorStop(0, l.skyTop); g.addColorStop(1, l.skyBot);
      ctx.fillStyle = g; ctx.fillRect(0, l.clipTop, W, l.groundY - l.clipTop + 2);
      if (l.shake > 0.3) ctx.translate((Math.random() - 0.5) * l.shake, (Math.random() - 0.5) * l.shake);
      ctx.translate(0, l.groundY); ctx.scale(k, k);
      const topV = -(l.groundY - l.clipTop) / k;

      // sun (top lane / single player)
      if (n === 1) {
        const sx = 260, sy = Math.max(topV + 150, -560);
        ctx.save(); ctx.translate(sx, sy); ctx.rotate(t * 0.15);
        for (let r = 0; r < 12; r++) { ctx.rotate(TAU / 12); ctx.beginPath(); ctx.moveTo(78, -10); ctx.lineTo(102, 0); ctx.lineTo(78, 10); ctx.fillStyle = '#ffe27a'; ctx.fill(); }
        ctx.restore();
        circle(ctx, sx, sy, 64, '#ffd23f', 7); shine(ctx, sx, sy, 64, 0.45);
      }
      // clouds
      const cf = d * 0.05 + t * 12, CP = 760;
      for (let j = Math.floor((CX + cf - VW - 400) / CP); j <= Math.ceil((CX + cf + 300) / CP); j++) {
        const x = CX - j * CP + cf + hash(j, l.seed) * 300;
        const cy = Math.max(topV + 120, -330) - hash(j, 2 + l.seed) * Math.min(220, -topV - 450 > 0 ? -topV - 450 : 40);
        puff(ctx, x, cy, 0.55 + hash(j, 3) * 0.35);
      }
      // distant mountains (only when there is room)
      if (topV < -470) {
        const f0 = d * 0.04, MP = 520;
        for (let j = Math.floor((CX + f0 - VW - 400) / MP); j <= Math.ceil((CX + f0 + 400) / MP); j++) {
          const x = CX - j * MP + f0 + hash(j, 31) * 160, mh = 180 + hash(j, 32) * 120, mw = 260 + hash(j, 33) * 120;
          ctx.beginPath(); ctx.moveTo(x - mw, -100); ctx.quadraticCurveTo(x - mw * 0.25, -100 - mh * 0.9, x, -100 - mh); ctx.quadraticCurveTo(x + mw * 0.25, -100 - mh * 0.9, x + mw, -100); ctx.closePath();
          ctx.fillStyle = '#c4dcef'; ctx.fill(); ctx.lineWidth = 5; ctx.strokeStyle = 'rgba(59,36,22,.18)'; ctx.stroke();
          ctx.beginPath(); ctx.moveTo(x - mw * 0.22, -100 - mh * 0.78); ctx.quadraticCurveTo(x - mw * 0.08, -100 - mh * 0.98, x, -100 - mh); ctx.quadraticCurveTo(x + mw * 0.08, -100 - mh * 0.98, x + mw * 0.22, -100 - mh * 0.78);
          ctx.lineTo(x + mw * 0.1, -100 - mh * 0.72); ctx.lineTo(x, -100 - mh * 0.8); ctx.lineTo(x - mw * 0.1, -100 - mh * 0.72); ctx.closePath(); ctx.fillStyle = '#fff'; ctx.fill();
        }
      }
      // far hills
      const f1 = d * 0.1;
      hillBand(ctx, -20, VW, -150, 42, 1100, f1 + l.seed * 50, '#b5e3c4', 5);
      // near hills + trees
      const f2 = d * 0.25, TP = 330;
      hillBand(ctx, -20, VW, -70, 34, 760, f2 + l.seed * 30, '#94d67f', 6);
      for (let j = Math.floor((CX + f2 - VW - 200) / TP); j <= Math.ceil((CX + f2 + 200) / TP); j++) {
        if (hash(j, 7 + l.seed) < 0.35) continue;
        const x = CX - j * TP + f2 + hash(j, 8) * 120;
        tree(ctx, x, hillY(x, -70, 34, 760, f2 + l.seed * 30) + 8, 0.7 + hash(j, 9) * 0.35, hash(j, 10));
      }
      // back verge with bushes & fences
      ctx.fillStyle = '#7fd36b'; ctx.fillRect(-10, -30, VW + 20, 40);
      ctx.beginPath(); ctx.moveTo(-10, -30); ctx.lineTo(VW + 10, -30); ctx.lineWidth = 5; ctx.strokeStyle = 'rgba(59,36,22,.35)'; ctx.stroke();
      const f3 = d * 0.55, BP = 290;
      for (let j = Math.floor((CX + f3 - VW - 200) / BP); j <= Math.ceil((CX + f3 + 200) / BP); j++) {
        const hv = hash(j, 11 + l.seed);
        const x = CX - j * BP + f3 + hash(j, 12) * 80;
        if (hv < 0.3) fence(ctx, x, -18);
        else if (hv < 0.85) bush(ctx, x, -16, 0.7 + hash(j, 13) * 0.4, hv < 0.55 ? ['#ff7eb6', '#fff', '#ffd23f'][j & 1 ? 0 : 2] : null);
      }
      // running ground
      ctx.fillStyle = '#6cc75e'; ctx.fillRect(-10, -12, VW + 20, 14);
      ctx.fillStyle = l.soil; ctx.fillRect(-10, 0, VW + 20, G + 10);
      ctx.beginPath(); ctx.moveTo(-10, 0); ctx.lineTo(VW + 10, 0); ctx.lineWidth = 6; ctx.strokeStyle = OL; ctx.stroke();
      ctx.lineCap = 'round';
      const GP = 150;
      for (let j = Math.floor((CX + d - VW - 200) / GP); j <= Math.ceil((CX + d + 200) / GP); j++) {
        const x = CX - j * GP + d;
        const hv = hash(j, 21 + l.seed);
        ctx.strokeStyle = l.soilDark; ctx.lineWidth = 6;
        ctx.beginPath(); ctx.moveTo(x, 22 + hv * 10); ctx.lineTo(x + 40 + hv * 30, 22 + hv * 10); ctx.stroke();
        if (hv > 0.5) { ctx.beginPath(); ctx.ellipse(x + 90, 50, 9, 6, 0, 0, TAU); ctx.fillStyle = l.soilDark; ctx.fill(); }
        // grass tufts on the lip
        ctx.strokeStyle = '#4fa84a'; ctx.lineWidth = 4;
        ctx.beginPath(); ctx.moveTo(x + 20, -2); ctx.lineTo(x + 26, -14); ctx.lineTo(x + 32, -2); ctx.stroke();
      }
      ctx.beginPath(); ctx.moveTo(-10, G); ctx.lineTo(VW + 10, G); ctx.lineWidth = 8; ctx.strokeStyle = OL; ctx.stroke();

      // obstacles (shadows first)
      for (const o of l.obs) {
        if (o.hit) continue;
        const x = CX - (o.pos - d);
        if (x < -200 || x > VW + 200) continue;
        ctx.beginPath(); ctx.ellipse(x, 2, TYPES[o.type].w * 0.55, 9, 0, 0, TAU); ctx.fillStyle = 'rgba(0,0,0,.15)'; ctx.fill();
      }
      for (const o of l.obs) {
        const x = CX - (o.pos - d) + o.fx;
        if (x < -200 || x > VW + 200) continue;
        ctx.save(); ctx.translate(x, -o.fy);
        if (o.hit) { ctx.translate(0, -TYPES[o.type].h / 2); ctx.rotate(o.rot); ctx.translate(0, TYPES[o.type].h / 2); ctx.globalAlpha = clamp(1.4 - o.life, 0, 1); }
        drawObstacle(ctx, o, t);
        ctx.restore();
      }
      // coins
      for (const c of l.coins) {
        const x = CX - (c.pos - d);
        if (x < -60 || x > VW + 60) continue;
        ctx.save(); ctx.translate(x, -c.h);
        if (c.got) { const s = 1 + c.gt * 2; ctx.globalAlpha = Math.max(0, 1 - c.gt * 2); ctx.translate(0, -c.gt * 80); ctx.scale(s, s); }
        drawCoin(ctx, c, t);
        ctx.restore();
      }
      ctx.globalAlpha = 1;

      // the runner
      const tm = started ? l.phase * 0.55 : performance.now() / 1000;
      let jumpPx = l.y, tilt = -0.1, sq = l.squash * 0.55, arms = 'down', headTilt = 0;
      if (l.state === 'trip') {
        const tt = l.tripT;
        if (tt < 0.35) { const u = ease(tt / 0.35); tilt = lerp(0.25, -1.45, u); arms = 'cheer'; jumpPx = Math.max(jumpPx, u * 34); }
        else if (tt < 0.8) { tilt = -1.45 + Math.sin(tt * 30) * 0.03 * (0.8 - tt); arms = 'reach'; sq = 0; jumpPx = Math.max(jumpPx, 34); }
        else { const u = (tt - 0.8) / 0.25; tilt = lerp(-1.45, 0, easeOutBack(u)); arms = 'up'; jumpPx = Math.max(jumpPx, 34 * (1 - u) + Math.sin(clamp(u, 0, 1) * Math.PI) * 40); }
      } else if (l.air) {
        arms = 'up'; tilt = clamp(-l.vy / 4000, -0.25, 0.2) - 0.06;
      } else if (started) {
        const s = Math.sin(l.phase);
        jumpPx = Math.abs(s) * 14;
        sq = Math.max(sq, (1 - Math.abs(s) * 4) * 0.22);
        tilt = -0.1 + s * 0.07;
        headTilt = -s * 0.05;
      }
      critter(ctx, l.pl.chef, CX, 0, CH, { jump: jumpPx, squash: sq, tilt, arms, time: tm, headTilt });
      if (l.state === 'trip' && l.tripT > 0.25 && l.tripT < 0.95) {
        // dizzy stars around the head
        const hx = CX - CH * 0.72 * Math.sin(1.45), hy = -CH * 0.72 * Math.cos(1.45) - 84;
        for (let s = 0; s < 3; s++) { const a = l.tripT * 8 + s * TAU / 3; star(ctx, hx + Math.cos(a) * 46, hy + Math.sin(a) * 14, 14, '#ffd23f', 3, a); }
      }
      // press cue at the start
      if (started && clock < 5) {
        ctx.globalAlpha = clamp(5 - clock, 0, 1);
        pressCue(ctx, CX - 170, -CH - 40, 44, l.pl.color, l.pressFlash, clock * 1.5);
        ctx.globalAlpha = 1;
      }
      l.fx.draw(ctx, dt);
      l.fl.draw(ctx, dt);
      ctx.restore();

      // player flag on the right edge (several players)
      if (n > 1) {
        const r = Math.min(40, laneH * 0.15), fx = W - r - 14, fy = l.top + r + 14;
        circle(ctx, fx, fy, r + 6, l.pl.color, 5);
        face(ctx, l.pl.chef, fx, fy, r);
      }
      // lane separator
      if (l.i < n - 1) { ctx.fillStyle = OL; ctx.fillRect(0, l.bottom - 3, W, 6); }
    }

    return {
      update(dt, t) {
        started = true; clock = t;
        for (const l of L) updateLane(l, dt, t);
      },
      draw(ctx, t, dt = 1 / 60) {
        for (const l of L) drawLane(ctx, l, clock, dt);
      },
      press(i) {
        const l = L[i]; if (!l) return;
        l.pressFlash = 1;
        if (l.state === 'trip') { l.tripT = Math.min(l.tripT + 0.08, 1.05); tone({ f: 700, f2: 500, type: 'sine', dur: 0.06, vol: 0.08 }); return; }
        if (!l.air) jump(l);
        else { l.buffer = 0.16; tone({ f: 1100, type: 'sine', dur: 0.04, vol: 0.06 }); }
      },
      release(i) { const l = L[i]; if (l) l.hold = false; },
      bot(i, t, dt) {
        const l = L[i]; if (!l) return false;
        if (l.botHold > 0) { l.botHold -= dt; return true; }
        if (l.state !== 'run' || l.air) return false;
        let next = null;
        for (const o of l.obs) if (!o.done && o.pos - l.d > -10 && (!next || o.pos < next.pos)) next = o;
        if (!next) return false;
        const sp = speedAt(t) * l.slow;
        if (next !== l.botTarget) {
          l.botTarget = next;
          const late = Math.random() < 0.08;
          l.botOff = late ? -rand(0.3, 0.4) : rand(-0.07, 0.07);
        }
        const want = sp * (TAIR / 2 + 0.02 + l.botOff);
        if (next.pos - l.d <= want) { l.botHold = rand(0.06, 0.18); return true; }
        return false;
      },
      scores() { return scoreArr; },
      phone() { return { label: 'קפיצה', icon: 'wave' }; },
      result() {
        const total = L.reduce((a, l) => a + l.score, 0);
        const ob = L.reduce((a, l) => a + l.cleared, 0), co = L.reduce((a, l) => a + l.coinsGot, 0);
        const per = easy ? 1 : 1.1;
        const base = n === 1 ? 1 : n === 2 ? 1.85 : n === 3 ? 2.6 : 3.3;
        return { stars: starsFrom(total, Math.round(45 * base * per), Math.round(80 * base * per)), line: `קפצתם מעל ${ob} מכשולים ואספתם ${co} מטבעות!` };
      },
      // test hook
      _stats() { return L.map((l) => ({ trips: l.trips, score: l.score, cleared: l.cleared, coins: l.coinsGot, obs: l.obs.length, coinsArr: l.coins.length, fx: l.fx.count })); },
    };
  },
};

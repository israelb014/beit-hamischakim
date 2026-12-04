// דייגים — every player sits in a little boat on a sunset lake. Press = drop the hook; it sinks to the
// bottom and reels back up by itself. If it touches a fish on the way down, the fish bites, is reeled up
// wiggling and flips into the boat: +1, big fish +2, rare golden fish +3. Old boots / cans are +0 (funny).
import { OL, W, H, TAU, rand, pick, clamp, lerp, ease, rr, blob, circle, ellipse, text, critter, nameTag, pressCue, particles, floaters, shaker, shade, star, starsFrom, lanes } from './kit.js';

const SURFACE = 445;          // still-water line
const FLOOR = 1032;           // top of the sand
const MAXD = 990;             // deepest point of the hook
const AIR = 1500;             // px/s the hook falls through the air
const MAX_FX = 60;

const KINDS = {
  small: { size: [27, 33], spd: [215, 285], depth: [510, 690], pts: 1, w: 38 },
  mid:   { size: [38, 45], spd: [145, 205], depth: [580, 880], pts: 1, w: 32 },
  big:   { size: [57, 64], spd: [92, 125],  depth: [760, 945], pts: 2, w: 16 },
  gold:  { size: [35, 39], spd: [290, 350], depth: [540, 900], pts: 3, w: 5 },
  boot:  { size: [40, 44], spd: [48, 70],   depth: [730, 950], pts: 0, w: 4 },
  can:   { size: [30, 34], spd: [52, 78],   depth: [650, 950], pts: 0, w: 4 },
};
const KLIST = Object.keys(KINDS);
const KW = KLIST.reduce((a, k) => a + KINDS[k].w, 0);
const PAL = {
  small: [['#ff8a3d', '#ffe0c2', '#e8483b'], ['#ff7eb6', '#ffe0ee', '#d94a8c'], ['#7fd36b', '#e3f7d6', '#3a9b48'], ['#ffd23f', '#fff4c2', '#ff8a3d']],
  mid:   [['#3c94dd', '#d6ecff', '#ffd23f'], ['#8b5cf6', '#ece2ff', '#ff7eb6'], ['#e8483b', '#ffd9d3', '#fff6e8'], ['#2fc3b2', '#d5f7f2', '#1b7f8f']],
  big:   [['#5a7fd6', '#dfe8ff', '#2d4a8f'], ['#c75f8f', '#ffe1ee', '#7a2f58'], ['#4fae7a', '#ddf5e6', '#2a6b4a']],
  gold:  [['#ffcf2e', '#fff6b8', '#ff9d1c']],
};
const isJunk = (k) => k === 'boot' || k === 'can';

const icon = `<svg viewBox="0 0 200 200">
<circle cx="100" cy="100" r="92" fill="#ffc48a"/>
<path d="M14,64 A92,92 0 0 1 186,64 Z" fill="#ffa47e"/>
<circle cx="146" cy="80" r="24" fill="#ffd23f" stroke="#3b2416" stroke-width="6"/>
<path d="M9,96 Q34,80 62,92 T124,86 T191,94 L191,116 L9,116 Z" fill="#c9799a"/>
<path d="M8.8,112 Q31,102 54,112 T100,112 T146,112 T191.2,112 A92,92 0 0 1 8.8,112 Z" fill="#2fa9c8" stroke="#3b2416" stroke-width="7" stroke-linejoin="round"/>
<path d="M30,150 l40,38 M60,128 l50,58" stroke="#fff" stroke-opacity=".18" stroke-width="16" stroke-linecap="round"/>
<path d="M96,84 L52,22" fill="none" stroke="#3b2416" stroke-width="10" stroke-linecap="round" stroke-linejoin="round"/>
<path d="M96,84 L52,22" fill="none" stroke="#d99a58" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"/>
<path d="M52,22 V126" stroke="#3b2416" stroke-width="3"/>
<path d="M52,124 v12 a8,8 0 0 1 -15,3" fill="none" stroke="#3b2416" stroke-width="5" stroke-linecap="round"/>
<path d="M38,111 a14,14 0 0 1 28,0 Z" fill="#e8483b"/><path d="M38,111 a14,14 0 0 0 28,0 Z" fill="#fffaf2"/>
<circle cx="52" cy="111" r="14" fill="none" stroke="#3b2416" stroke-width="4.5"/>
<path d="M62,84 H170 L152,116 Q110,124 78,116 Z" fill="#e8483b" stroke="#3b2416" stroke-width="8" stroke-linejoin="round"/>
<path d="M70,96 H160" stroke="#fff" stroke-opacity=".75" stroke-width="6" stroke-linecap="round"/>
<path d="M60,84 H172" stroke="#3b2416" stroke-width="12" stroke-linecap="round"/><path d="M60,84 H172" stroke="#c98a4b" stroke-width="6" stroke-linecap="round"/>
<g transform="translate(116 156) rotate(-28)"><path d="M-28,0 L-48,-17 L-48,17Z" fill="#ff9d1c" stroke="#3b2416" stroke-width="6" stroke-linejoin="round"/>
<ellipse cx="0" cy="0" rx="32" ry="20" fill="#ffcf2e" stroke="#3b2416" stroke-width="6"/><ellipse cx="2" cy="7" rx="19" ry="7" fill="#fff6b8"/>
<circle cx="15" cy="-5" r="7" fill="#fff" stroke="#3b2416" stroke-width="3"/><circle cx="17" cy="-5" r="3" fill="#3b2416"/></g>
<path d="M156,132 l4,9 9,4 -9,4 -4,9 -4,-9 -9,-4 9,-4z" fill="#fff" stroke="#3b2416" stroke-width="2.5" stroke-linejoin="round"/>
<circle cx="100" cy="100" r="92" fill="none" stroke="#3b2416" stroke-width="7"/>
</svg>`;

// ------------------------------------------------------------- drawing helpers
function surfY(x, c) {
  return SURFACE + Math.sin(x / 115 + c * 1.7) * 7 + Math.sin(x / 47 - c * 2.5) * 3.5 + Math.sin(x / 260 + c * 0.6) * 4;
}

function sunsetCloud(ctx, x, y, s) {
  ctx.save(); ctx.translate(x, y); ctx.scale(s, s);
  ctx.beginPath();
  ctx.arc(0, 0, 50, Math.PI * 0.5, Math.PI * 1.5); ctx.arc(50, -40, 60, Math.PI, 0); ctx.arc(120, -20, 50, Math.PI * 1.2, Math.PI * 0.2); ctx.arc(70, 10, 40, 0, Math.PI); ctx.closePath();
  ctx.fillStyle = '#fff3e6'; ctx.fill();
  ctx.save(); ctx.clip();
  ctx.fillStyle = 'rgba(255,170,160,.55)'; ctx.fillRect(-60, 8, 240, 60);
  ctx.restore();
  ctx.lineWidth = 6; ctx.strokeStyle = 'rgba(59,36,22,0.25)'; ctx.stroke();
  ctx.restore();
}

function gull(ctx, x, y, s, flap) {
  ctx.save(); ctx.translate(x, y); ctx.scale(s, s);
  ctx.beginPath(); ctx.moveTo(-34, 4 + flap * 6); ctx.quadraticCurveTo(-18, -16 * flap - 4, 0, 4); ctx.quadraticCurveTo(18, -16 * flap - 4, 34, 4 + flap * 6);
  ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  ctx.lineWidth = 11; ctx.strokeStyle = OL; ctx.stroke();
  ctx.lineWidth = 5; ctx.strokeStyle = '#fff'; ctx.stroke();
  ctx.restore();
}

function hillBand(ctx, y, color, amp, wl, off) {
  ctx.beginPath(); ctx.moveTo(0, SURFACE + 30);
  for (let x = 0; x <= W + 20; x += 20) ctx.lineTo(x, y - Math.max(0, Math.sin((x + off) / wl * TAU)) * amp - Math.sin((x + off) / (wl * 0.37) * TAU) * amp * 0.18);
  ctx.lineTo(W, SURFACE + 30); ctx.closePath();
  ctx.fillStyle = color; ctx.fill();
  ctx.lineWidth = 5; ctx.strokeStyle = 'rgba(59,36,22,.3)'; ctx.stroke();
}

// fish / junk at its own (x, y). o.hang: drawn hanging from the hook by the mouth.
function drawFish(ctx, f, c, o = {}) {
  const s = f.size * (o.scale || 1);
  ctx.save();
  ctx.translate(f.x, f.y);
  if (o.rot) ctx.rotate(o.rot);
  if (o.hang) { ctx.rotate(-Math.PI / 2 + Math.sin(c * 22 + f.ph) * 0.38); ctx.translate(-s * 0.95, 0); }
  else if (f.dir < 0 && !o.rot) ctx.scale(-1, 1);
  const wagSpd = o.hang ? 30 : (isJunk(f.kind) ? 0 : 8 + f.speed / 40);
  const wag = Math.sin(c * wagSpd + f.ph) * (o.hang ? 0.5 : 0.28);
  if (f.kind === 'boot') { drawBoot(ctx, s, c, f); ctx.restore(); return; }
  if (f.kind === 'can') { drawCan(ctx, s, f); ctx.restore(); return; }
  const [c0, c1, c2] = f.c;
  const lw = s > 50 ? 6 : 5;
  if (f.kind === 'gold') {
    ctx.globalAlpha = 0.28 + 0.12 * Math.sin(c * 6);
    ctx.beginPath(); ctx.arc(0, 0, s * 1.7, 0, TAU); ctx.fillStyle = '#fff3a0'; ctx.fill();
    ctx.globalAlpha = 1;
  }
  // tail
  ctx.save(); ctx.translate(-s * 0.82, 0); ctx.rotate(wag);
  ctx.beginPath(); ctx.moveTo(s * 0.12, 0); ctx.quadraticCurveTo(-s * 0.3, -s * 0.2, -s * 0.62, -s * 0.58); ctx.quadraticCurveTo(-s * 0.42, 0, -s * 0.62, s * 0.58); ctx.quadraticCurveTo(-s * 0.3, s * 0.2, s * 0.12, 0); ctx.closePath();
  blob(ctx, c2, lw);
  ctx.restore();
  // dorsal fin
  ctx.beginPath(); ctx.moveTo(-s * 0.45, -s * 0.45); ctx.quadraticCurveTo(-s * 0.1, -s * (f.kind === 'big' ? 1.05 : 0.98), s * 0.35, -s * 0.5); ctx.closePath(); blob(ctx, c2, lw - 1);
  // body
  const bh = f.kind === 'big' ? 0.7 : f.kind === 'small' ? 0.58 : 0.62;
  ctx.beginPath(); ctx.ellipse(0, 0, s, s * bh, 0, 0, TAU); blob(ctx, c0, lw);
  ctx.save(); ctx.beginPath(); ctx.ellipse(0, 0, s, s * bh, 0, 0, TAU); ctx.clip();
  ctx.beginPath(); ctx.ellipse(s * 0.1, s * bh * 0.75, s * 0.85, s * bh * 0.55, 0, 0, TAU); ctx.fillStyle = c1; ctx.fill();
  if (f.kind === 'mid') { ctx.lineWidth = s * 0.16; ctx.strokeStyle = c2; for (const k of [-0.35, 0.05]) { ctx.beginPath(); ctx.moveTo(s * k, -s); ctx.quadraticCurveTo(s * (k + 0.12), 0, s * k, s); ctx.stroke(); } }
  if (f.kind === 'big') { ctx.fillStyle = c2; for (const [a, b, r] of [[-0.45, -0.25, 0.1], [-0.15, -0.38, 0.08], [-0.6, 0.05, 0.07], [0.1, -0.2, 0.06]]) { ctx.beginPath(); ctx.arc(s * a, s * b, s * r, 0, TAU); ctx.fill(); } }
  if (f.kind === 'small') { ctx.fillStyle = 'rgba(255,255,255,.35)'; ctx.beginPath(); ctx.ellipse(-s * 0.2, -s * 0.05, s * 0.18, s * 0.4, 0, 0, TAU); ctx.fill(); }
  if (f.kind === 'gold') { ctx.strokeStyle = 'rgba(255,160,20,.6)'; ctx.lineWidth = 3; for (let k = -2; k <= 1; k++) { ctx.beginPath(); ctx.arc(s * k * 0.25, 0, s * 0.2, -1.2, 1.2); ctx.stroke(); } }
  ctx.restore();
  ctx.beginPath(); ctx.ellipse(-s * 0.45 + 0, -s * bh * 0.35, s * 0.22, s * 0.08, -0.4, 0, TAU); ctx.fillStyle = 'rgba(255,255,255,.55)'; ctx.fill();
  // side fin
  ctx.save(); ctx.translate(-s * 0.05, s * 0.12); ctx.rotate(0.5 + Math.sin(c * 9 + f.ph) * 0.35);
  ctx.beginPath(); ctx.ellipse(-s * 0.18, 0, s * 0.24, s * 0.11, 0, 0, TAU); blob(ctx, c2, 3.5);
  ctx.restore();
  // eye + mouth
  const er = s * (f.kind === 'small' ? 0.24 : 0.2);
  const ex = s * 0.5, ey = -s * 0.14;
  circle(ctx, ex, ey, er, '#fff', 4);
  const look = o.hang ? 0.3 : 0;
  ctx.beginPath(); ctx.arc(ex + er * 0.3, ey + er * (0.05 + look), er * 0.55, 0, TAU); ctx.fillStyle = OL; ctx.fill();
  ctx.beginPath(); ctx.arc(ex + er * 0.45, ey - er * 0.2, er * 0.2, 0, TAU); ctx.fillStyle = '#fff'; ctx.fill();
  ctx.lineCap = 'round'; ctx.lineWidth = 4; ctx.strokeStyle = OL;
  if (o.hang) { ctx.beginPath(); ctx.ellipse(s * 0.86, s * 0.16, s * 0.09, s * 0.12, 0, 0, TAU); ctx.fillStyle = shade(c0, -0.45); ctx.fill(); ctx.stroke(); }
  else if (f.kind === 'big') { ctx.beginPath(); ctx.ellipse(s * 0.93, s * 0.16, s * 0.1, s * 0.08, 0, 0, TAU); ctx.fillStyle = '#ff9db0'; ctx.fill(); ctx.stroke(); }
  else { ctx.beginPath(); ctx.arc(s * 0.72, s * 0.14, s * 0.14, 0.2, Math.PI * 0.75); ctx.stroke(); }
  if (f.kind === 'gold') {
    const k = (c * 1.3 + f.ph) % 1;
    star(ctx, -s * 0.2 + Math.cos(f.ph + c) * s * 0.6, -s * 0.9, 9 * Math.sin(k * Math.PI), '#fff', 2.5, c * 3);
    star(ctx, s * 0.6, s * 0.7, 7 * Math.sin(((k + 0.5) % 1) * Math.PI), '#fff', 2.5, -c * 3);
  }
  ctx.restore();
}

function drawBoot(ctx, s, c, f) {
  ctx.rotate(0.15 * Math.sin(c * 1.4 + f.ph));
  const k = s / 42;
  ctx.scale(k, k);
  ctx.beginPath();
  ctx.moveTo(-24, -44); ctx.lineTo(10, -44); ctx.lineTo(12, -4); ctx.quadraticCurveTo(46, 0, 48, 20); ctx.lineTo(48, 30); ctx.lineTo(-26, 30); ctx.closePath();
  blob(ctx, '#9a6b45', 5);
  rr(ctx, -28, 24, 78, 12, 5); blob(ctx, '#4a3326', 4);
  rr(ctx, -27, -50, 40, 12, 5); blob(ctx, '#7a5236', 4);
  ctx.lineWidth = 3.5; ctx.strokeStyle = '#ffe9c9'; ctx.lineCap = 'round';
  for (const y of [-30, -18, -6]) { ctx.beginPath(); ctx.moveTo(-2, y); ctx.lineTo(10, y + 6); ctx.stroke(); }
  ctx.beginPath(); ctx.moveTo(20, 2); ctx.quadraticCurveTo(34, 8, 40, 16); ctx.lineWidth = 3; ctx.strokeStyle = 'rgba(59,36,22,.5)'; ctx.stroke();
  // a little water weed hanging off it
  ctx.beginPath(); ctx.moveTo(-20, -48); ctx.quadraticCurveTo(-34, -30, -26, -12); ctx.lineWidth = 5; ctx.strokeStyle = '#3a9b48'; ctx.stroke();
}

function drawCan(ctx, s, f) {
  ctx.rotate(f.rot || 0);
  const k = s / 32;
  ctx.scale(k, k);
  rr(ctx, -20, -30, 40, 60, 8); blob(ctx, '#c3ccd6', 5);
  ctx.save(); rr(ctx, -20, -30, 40, 60, 8); ctx.clip();
  ctx.fillStyle = '#e8483b'; ctx.fillRect(-22, -14, 44, 28);
  ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(0, 0, 8, 0, TAU); ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,.45)'; ctx.fillRect(-14, -30, 6, 60);
  ctx.restore();
  rr(ctx, -20, -30, 40, 60, 8); ctx.lineWidth = 5; ctx.strokeStyle = OL; ctx.stroke();
  ctx.beginPath(); ctx.ellipse(0, -30, 20, 6, 0, 0, TAU); blob(ctx, '#e3e9ef', 4);
  ctx.beginPath(); ctx.ellipse(6, -32, 6, 3, 0.3, 0, TAU); ctx.lineWidth = 3; ctx.strokeStyle = OL; ctx.stroke();
}

function drawHook(ctx, x, y, s) {
  ctx.save();
  ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  ctx.beginPath(); ctx.moveTo(x, y - 30 * s); ctx.lineTo(x, y); ctx.arc(x - 11 * s, y, 11 * s, 0, Math.PI * 0.95); ctx.lineTo(x - 19 * s, y - 9 * s);
  ctx.lineWidth = 9 * s; ctx.strokeStyle = OL; ctx.stroke();
  ctx.lineWidth = 4.5 * s; ctx.strokeStyle = '#dfe6ee'; ctx.stroke();
  ctx.restore();
}

function drawBobber(ctx, x, y, s) {
  ctx.save(); ctx.translate(x, y);
  ctx.beginPath(); ctx.moveTo(0, -24 * s); ctx.lineTo(0, -14 * s); ctx.lineWidth = 5 * s; ctx.strokeStyle = OL; ctx.lineCap = 'round'; ctx.stroke();
  ctx.beginPath(); ctx.arc(0, 0, 14 * s, Math.PI, 0); ctx.closePath(); ctx.fillStyle = '#e8483b'; ctx.fill();
  ctx.beginPath(); ctx.arc(0, 0, 14 * s, 0, Math.PI); ctx.closePath(); ctx.fillStyle = '#fffaf2'; ctx.fill();
  ctx.beginPath(); ctx.arc(0, 0, 14 * s, 0, TAU); ctx.lineWidth = 4 * s; ctx.strokeStyle = OL; ctx.stroke();
  ctx.beginPath(); ctx.ellipse(-5 * s, -6 * s, 4 * s, 2.5 * s, -0.6, 0, TAU); ctx.fillStyle = 'rgba(255,255,255,.7)'; ctx.fill();
  ctx.restore();
}

// ------------------------------------------------------------- the game
export default {
  id: 'fishing',
  title: 'דייגים',
  desc: 'מורידים חכה ותופסים דגים!',
  how: 'לוחצים כשדג שוחה מתחת לחכה – ותופסים!',
  color: '#2fb5c9',
  duration: 75,
  music: 'sea',
  icon,
  create(api) {
    const n = api.players.length;
    const easy = api.easy !== false;
    const tone = (o) => api.tone && api.tone(o);
    const noise = (o) => api.noise && api.noise(o);
    const sfx = api.sfx || {};
    const S = [1.3, 1.15, 1, 0.95][n - 1] || 0.95;
    const CFG = easy
      ? { count: 8 + 2 * n, spd: 0.72, pad: 16, sink: 760, reel: 840 }
      : { count: 6 + Math.round(1.5 * n), spd: 1, pad: 4, sink: 940, reel: 900 };
    const xs = lanes(n, 110);
    const P = api.players.map((pl, i) => {
      const bx = xs[i] + 55 * S;
      return {
        i, pl, bx, hx: bx - 165 * S, score: 0, caught: 0, pile: [],
        hook: 'idle', hy: SURFACE - 140, hv: 0, rt: 0, retY: 0, fish: null,
        castT: 9, biteT: 9, nudge: 0, kick: 0, react: null, reactT: 0, lastPress: 0, clickT: 0,
        bend: 0, butt: null, bob: rand(0, 6),
        g: null, bot: { hold: 0, wait: rand(0.3, 0.9), err: 0, idle: 0 },
      };
    });
    let fish = [];
    const flips = [];
    const ripples = [];
    const fx = particles(), fl = floaters(), sh = shaker();
    const bubbles = Array.from({ length: 28 }, () => ({ x: rand(0, W), y: rand(SURFACE + 40, FLOOR), r: rand(4, 12), v: rand(35, 85), ph: rand(0, 6) }));
    const trail = [];
    const weeds = [];
    for (let x = 40; x < W; x += rand(150, 230)) {
      const fr = [];
      const m = 2 + Math.floor(Math.random() * 2);
      for (let k = 0; k < m; k++) fr.push({ dx: (k - (m - 1) / 2) * 18, h: rand(90, 170), w: rand(14, 20), ph: rand(0, 6), c: pick(['#3dbb7b', '#2f9e5a', '#5fcf6f']) });
      weeds.push({ x, fr });
    }
    const rocks = Array.from({ length: 7 }, (_, k) => ({ x: 120 + k * 280 + rand(-60, 60), r: rand(18, 34), c: pick(['#b9a48a', '#a08f7a', '#c8b59c']) }));
    const birds = Array.from({ length: 3 }, (_, k) => ({ x0: rand(0, W), y: 160 + k * 55 + rand(-10, 10), v: rand(40, 70), s: rand(0.7, 1), ph: rand(0, 6) }));
    let clk = 0, time = 0;
    let goldAlive = 0, junkAlive = 0;

    // ---------------- fish
    function spawn(atEdge) {
      let r = Math.random() * KW, kind = 'small';
      for (const k of KLIST) { r -= KINDS[k].w; if (r <= 0) { kind = k; break; } }
      if (kind === 'gold' && goldAlive >= 1) kind = 'mid';
      if (isJunk(kind) && junkAlive >= 2) kind = 'small';
      const K = KINDS[kind];
      const dir = Math.random() < 0.5 ? 1 : -1;
      const size = rand(K.size[0], K.size[1]);
      fish.push({
        kind, size, dir, pts: K.pts,
        x: atEdge ? (dir > 0 ? -size * 2 - 20 : W + size * 2 + 20) : rand(120, W - 120),
        y0: rand(K.depth[0], K.depth[1]), y: 0,
        speed: rand(K.spd[0], K.spd[1]) * CFG.spd,
        c: PAL[kind] ? pick(PAL[kind]) : null,
        ph: rand(0, 6), amp: rand(8, 22), rot: rand(-0.5, 0.5), spin: rand(-0.6, 0.6),
        state: 'swim', err: rand(-0.12, 0.12),
      });
      const f = fish[fish.length - 1];
      f.y = f.y0;
      if (kind === 'gold') goldAlive++;
      if (isJunk(kind)) junkAlive++;
    }
    for (let k = 0; k < CFG.count; k++) spawn(false);
    let spawnT = 0;

    // ---------------- boat geometry (recomputed every frame)
    function geo(p) {
      const kick = p.kick;
      const wy = surfY(p.bx, clk);
      const slope = (surfY(p.bx + 90 * S, clk) - surfY(p.bx - 90 * S, clk)) / (180 * S);
      const tilt = Math.atan(slope) * 0.8 + Math.sin(clk * 1.3 + p.bob) * 0.025 + kick * Math.sin(clk * 22) * 0.06;
      const by = wy - 4 * S + kick * 12 * S + Math.sin(clk * 2.1 + p.bob) * 2;
      const cs = Math.cos(tilt), sn = Math.sin(tilt);
      const pt = (lx, ly) => ({ x: p.bx + lx * cs - ly * sn, y: by + lx * sn + ly * cs });
      const ch = 175 * S, sc = ch / 262;
      const cx = -8 * S, cy = -16 * S;
      const reach = p.hook === 'reel' || (p.castT < 0.25);
      const cheer = p.react === 'cheer' && p.reactT > 0;
      const paw = reach ? [22.3, 178.6] : [59, 223];
      let butt = cheer ? pt(-92 * S, -46 * S) : pt(cx + (paw[0] - 110) * sc, cy + (paw[1] - 252) * sc);
      if (p.butt) { const k = 0.35; butt = { x: lerp(p.butt.x, butt.x, k), y: lerp(p.butt.y, butt.y, k) }; }
      p.butt = butt;
      const lift = p.castT < 0.3 ? Math.sin(p.castT / 0.3 * Math.PI) : 0;
      const tip = pt(-165 * S + lift * 40 * S + p.bend * 18 * S, -190 * S - lift * 34 * S + p.bend * 55 * S + p.nudge * 10 * S);
      p.g = { by, tilt, pt, tip, butt, ch, cx, cy };
      return p.g;
    }
    const hangY = (p) => p.g.tip.y + 92 * S;

    // ---------------- effects
    function splash(x, big) {
      const y = surfY(x, clk);
      if (fx.count < MAX_FX * 3) fx.burst(x, y - 6, ['#ffffff', '#c9f1ff', '#8fd8f0'], big ? 18 : 10, big ? 520 : 360, { gravity: 1600, size: big ? 0.6 : 0.45 });
      ripples.push({ x, t: 0, big });
      if (ripples.length > 24) ripples.shift();
      noise({ dur: big ? 0.35 : 0.22, vol: big ? 0.22 : 0.14, type: 'lowpass', f: 2200, f2: 300 });
      tone({ f: big ? 260 : 420, f2: big ? 110 : 180, type: 'sine', dur: 0.14, vol: big ? 0.2 : 0.14 });
    }
    function setReact(p, r, d) { p.react = r; p.reactT = d; }

    function land(fl0) {
      const p = P[fl0.p], f = fl0.f;
      p.score += f.pts;
      if (!isJunk(f.kind)) p.caught++;
      p.pile.push({ kind: f.kind, c: f.c, size: f.size, rot: rand(-0.3, 0.3) });
      if (p.pile.length > 3) p.pile.shift();
      p.kick = 1;
      const top = p.g.pt(105 * S, -p.g.ch * 0.8);
      if (f.kind === 'gold') {
        fl.add('+3', top.x, top.y, '#ffd23f', 110);
        fx.burst(top.x, top.y + 60, ['#ffd23f', '#fff6a8', '#ffffff', '#ff9d1c'], 26, 650, { shape: 'star', gravity: 700, size: 1 });
        sh.kick(10);
        sfx.serve && sfx.serve();
        setReact(p, 'cheer', 1.3);
      } else if (isJunk(f.kind)) {
        fl.add('+0', top.x, top.y, '#e6edf2', 76);
        // wah-wah-waaah + boing
        tone({ f: 392, f2: 370, type: 'sawtooth', dur: 0.2, vol: 0.09 });
        tone({ f: 349, f2: 330, type: 'sawtooth', dur: 0.2, vol: 0.09, at: 0.22 });
        tone({ f: 311, f2: 233, type: 'sawtooth', dur: 0.55, vol: 0.09, at: 0.44 });
        tone({ f: 160, f2: 620, type: 'sine', dur: 0.25, vol: 0.18 });
        setReact(p, 'oops', 1.1);
      } else {
        const big = f.kind === 'big';
        fl.add('+' + f.pts, top.x, top.y, big ? '#ffb13d' : '#ffffff', big ? 96 : 80);
        fx.burst(top.x, top.y + 60, [f.c[0], f.c[1], '#ffffff'], big ? 18 : 12, 500, { shape: 'star', gravity: 900, size: 0.8 });
        if (big) { sh.kick(7); sfx.dish && sfx.dish(); } else { sfx.pop && sfx.pop(); tone({ f: 784, f2: 1175, type: 'triangle', dur: 0.12, vol: 0.18, at: 0.06 }); }
        setReact(p, 'cheer', 0.9);
      }
      tone({ f: 150, f2: 80, type: 'triangle', dur: 0.12, vol: 0.3 });
      noise({ dur: 0.08, vol: 0.18, type: 'lowpass', f: 900 });
    }

    const hitR = (f) => (isJunk(f.kind) ? 0.65 : 0.8) * f.size + CFG.pad * S;
    function fallTime(p, y) {
      const hy = p.g ? hangY(p) : SURFACE - 140;
      return Math.max(0, SURFACE - hy) / AIR + (y - SURFACE) / CFG.sink;
    }

    return {
      update(dt, t) {
        time = t;
        // fish
        spawnT -= dt;
        let free = 0;
        for (const f of fish) if (f.state === 'swim') free++;
        if (free < CFG.count && spawnT <= 0) { spawn(true); spawnT = rand(0.25, 0.7); }
        for (const f of fish) {
          if (f.state !== 'swim') continue;
          f.x += f.dir * f.speed * dt;
          f.y = f.y0 + Math.sin(t * 1.2 + f.ph) * f.amp;
          if (f.kind === 'can') f.rot += f.spin * dt;
        }
        fish = fish.filter((f) => {
          const keep = f.state !== 'swim' || (f.x > -260 && f.x < W + 260);
          if (!keep) { if (f.kind === 'gold') goldAlive--; if (isJunk(f.kind)) junkAlive--; }
          return keep;
        });
        // players
        for (const p of P) {
          if (!p.g) geo(p);
          p.castT += dt; p.biteT += dt;
          p.nudge = Math.max(0, p.nudge - dt * 5);
          p.kick = Math.max(0, p.kick - dt * 2.2);
          p.reactT = Math.max(0, p.reactT - dt);
          p.bend = lerp(p.bend, p.hook === 'reel' ? (p.fish && p.fish.kind === 'big' ? 1 : 0.7) : 0, 1 - Math.exp(-dt * 10));
          if (!(p.hy < MAXD + 40)) { p.hy = MAXD; if (p.hook !== 'reel') p.hook = 'up'; }   // safety net
          if (p.hook === 'cast') {
            p.hy += AIR * dt;
            if (p.hy >= surfY(p.hx, clk)) { splash(p.hx, false); p.hook = 'sink'; }
          } else if (p.hook === 'sink') {
            const prev = p.hy;
            p.hy = Math.min(MAXD, p.hy + CFG.sink * dt);
            if (Math.random() < dt * 14 && trail.length < 30) trail.push({ x: p.hx + rand(-6, 6), y: p.hy - 20, r: rand(3, 7), t: 0 });
            let hit = null;
            for (const f of fish) {
              if (f.state !== 'swim') continue;
              const hr = hitR(f);
              const vr = f.size * 0.6 + CFG.pad * 0.8 * S;
              if (Math.abs(f.x - p.hx) < hr && f.y + vr > prev && f.y - vr < p.hy) { hit = f; break; }
            }
            if (hit) {
              hit.state = 'hooked';
              if (hit.kind === 'gold') goldAlive--;
              if (isJunk(hit.kind)) junkAlive--;
              p.fish = hit; p.hook = 'reel'; p.biteT = 0; p.hy = clamp(hit.y, SURFACE + 20, MAXD);
              hit.x = p.hx; hit.y = p.hy;
              if (fx.count < MAX_FX * 3) fx.burst(p.hx, p.hy, ['#e9fbff', '#bfeeff'], 8, 260, { gravity: -300, size: 0.5 });
              tone({ f: 380, f2: 880, type: 'sine', dur: 0.14, vol: 0.26 });
              tone({ f: 1320, type: 'triangle', dur: 0.08, vol: 0.12, at: 0.06 });
              noise({ dur: 0.18, vol: 0.14, type: 'lowpass', f: 1500, f2: 400 });
              ripples.push({ x: p.hx, t: 0, big: true });
              sh.kick(hit.kind === 'big' ? 6 : 3);
            } else if (p.hy >= MAXD) {
              p.hook = 'up';
              if (fx.count < MAX_FX * 3) fx.burst(p.hx, MAXD + 26, ['#f2d38b', '#e5c072', '#fff1c9'], 8, 220, { gravity: 300, size: 0.55 });
              tone({ f: 330, f2: 660, type: 'triangle', dur: 0.25, vol: 0.12 });
              setReact(p, 'oops', 0.55);
            }
          } else if (p.hook === 'reel') {
            const spd = CFG.reel * (p.fish.kind === 'big' ? 0.72 : 1);
            p.hy -= spd * dt;
            p.clickT -= dt;
            if (p.clickT <= 0) { p.clickT = 0.07; tone({ f: 1900, type: 'square', dur: 0.025, vol: 0.035 }); }
            p.fish.x = p.hx; p.fish.y = p.hy;
            if (Math.random() < dt * 10 && trail.length < 30) trail.push({ x: p.hx + rand(-20, 20), y: p.hy + rand(10, 40), r: rand(4, 8), t: 0 });
            const sy = surfY(p.hx, clk);
            if (p.hy <= sy + 6) {
              const f = p.fish;
              p.fish = null;
              f.state = 'flip';
              splash(p.hx, true);
              const big = f.kind === 'big';
              flips.push({ p: p.i, f, t: 0, x0: p.hx, y0: sy, dur: big ? 0.8 : 0.68, spin: (Math.random() < 0.5 ? 1 : -1) * (big ? 1 : 2) });
              noise({ dur: 0.25, vol: 0.12, type: 'bandpass', f: 900, f2: 2600 });
              p.hook = 'ret'; p.rt = 0; p.retY = p.hy;
            }
          } else if (p.hook === 'up') {
            p.hy -= 1100 * dt;
            const sy = surfY(p.hx, clk);
            if (p.hy <= sy) { p.hook = 'ret'; p.rt = 0; p.retY = p.hy; noise({ dur: 0.12, vol: 0.08, type: 'highpass', f: 2500 }); }
          } else if (p.hook === 'ret') {
            p.rt += dt / 0.22;
            p.hy = lerp(p.retY, hangY(p), ease(p.rt));
            if (p.rt >= 1) p.hook = 'idle';
          } else {
            p.hy = hangY(p);
          }
        }
        // fish flying into the boats
        for (let k = flips.length - 1; k >= 0; k--) {
          const fl0 = flips[k];
          fl0.t += dt / fl0.dur;
          if (fl0.t >= 1) { flips.splice(k, 1); fish = fish.filter((f) => f !== fl0.f); land(fl0); }
        }
      },

      draw(ctx, t, dt = 1 / 60) {
        dt = Math.min(dt || 0, 0.05);
        clk += dt;
        const c = clk;
        for (const p of P) { geo(p); if (p.hook === 'idle') p.hy = hangY(p); }
        ctx.save();
        sh.apply(ctx, dt);
        // ---- sky
        const sg = ctx.createLinearGradient(0, 0, 0, SURFACE);
        sg.addColorStop(0, '#ff8f74'); sg.addColorStop(0.5, '#ffb57f'); sg.addColorStop(1, '#ffe4a6');
        ctx.fillStyle = sg; ctx.fillRect(-20, -20, W + 40, SURFACE + 60);
        // sun with soft glow
        const sx = 1440, sy = SURFACE - 120;
        for (let k = 3; k >= 1; k--) { ctx.beginPath(); ctx.arc(sx, sy, 95 + k * 38 + Math.sin(c * 1.5 + k) * 5, 0, TAU); ctx.fillStyle = `rgba(255,236,170,${0.13})`; ctx.fill(); }
        circle(ctx, sx, sy, 95, '#ffd23f', 7);
        ctx.beginPath(); ctx.arc(sx, sy, 72, 0, TAU); ctx.fillStyle = 'rgba(255,240,170,.45)'; ctx.fill();
        // clouds + birds
        sunsetCloud(ctx, ((c * 16 + 300) % (W + 500)) - 250, 210, 0.95);
        sunsetCloud(ctx, ((c * 10 + 1300) % (W + 500)) - 250, 300, 0.65);
        sunsetCloud(ctx, ((c * 22 + 900) % (W + 500)) - 250, 165, 0.55);
        for (const b of birds) {
          const bx = W + 100 - ((b.x0 + c * b.v) % (W + 200));
          gull(ctx, bx, b.y + Math.sin(c * 0.9 + b.ph) * 12, b.s, Math.sin(c * 7 + b.ph));
        }
        // far shore
        hillBand(ctx, SURFACE - 40, '#d58aa3', 46, 700, 120);
        hillBand(ctx, SURFACE - 10, '#b56c92', 28, 430, 430);
        ctx.fillStyle = '#8c4f7a';
        for (let x = 70; x < W; x += 233) {
          const h = 34 + (x % 5) * 6, y = SURFACE - 14 - Math.max(0, Math.sin((x + 430) / 430 * TAU)) * 26;
          ctx.beginPath(); ctx.moveTo(x - 14, y); ctx.lineTo(x, y - h); ctx.lineTo(x + 14, y); ctx.closePath(); ctx.fill();
        }
        // ---- water body
        ctx.beginPath(); ctx.moveTo(0, surfY(0, c));
        for (let x = 0; x <= W; x += 24) ctx.lineTo(x, surfY(x, c));
        ctx.lineTo(W, H + 20); ctx.lineTo(0, H + 20); ctx.closePath();
        const wg = ctx.createLinearGradient(0, SURFACE, 0, H);
        wg.addColorStop(0, '#4fc6cf'); wg.addColorStop(0.35, '#2b9fc2'); wg.addColorStop(1, '#17518c');
        ctx.fillStyle = wg; ctx.fill();
        const glow = ctx.createLinearGradient(0, SURFACE, 0, SURFACE + 110);
        glow.addColorStop(0, 'rgba(255,215,150,.38)'); glow.addColorStop(1, 'rgba(255,215,150,0)');
        ctx.fillStyle = glow; ctx.fillRect(0, SURFACE - 15, W, 125);
        // light rays
        ctx.save();
        for (let k = 0; k < 6; k++) {
          const x = 140 + k * 330 + Math.sin(c * 0.35 + k * 1.7) * 50;
          const w = 46 + (k % 3) * 16;
          const rg = ctx.createLinearGradient(0, SURFACE, 0, FLOOR);
          const a = 0.13 + 0.06 * Math.sin(c * 0.8 + k * 2.3);
          rg.addColorStop(0, `rgba(255,250,220,${a})`); rg.addColorStop(1, 'rgba(255,250,220,0)');
          ctx.beginPath(); ctx.moveTo(x - w, SURFACE); ctx.lineTo(x + w, SURFACE); ctx.lineTo(x + w * 2.4 + 170, FLOOR); ctx.lineTo(x - w * 0.6 + 170, FLOOR); ctx.closePath();
          ctx.fillStyle = rg; ctx.fill();
        }
        ctx.restore();
        // floor
        ctx.beginPath(); ctx.moveTo(0, H + 20);
        for (let x = 0; x <= W; x += 40) ctx.lineTo(x, FLOOR + Math.sin(x / 140) * 10 + Math.sin(x / 53) * 4);
        ctx.lineTo(W, H + 20); ctx.closePath();
        blob(ctx, '#f0cf88', 6);
        for (const r of rocks) { ctx.beginPath(); ctx.ellipse(r.x, FLOOR + 22, r.r * 1.3, r.r, 0, Math.PI, 0); ctx.closePath(); blob(ctx, r.c, 4); }
        star(ctx, 520, FLOOR + 30, 20, '#ff7a5c', 4, 0.2);
        star(ctx, 1630, FLOOR + 28, 17, '#ffb13d', 4, -0.3);
        // seaweed
        for (const wd of weeds) {
          for (const fr of wd.fr) {
            const bx = wd.x + fr.dx, base = FLOOR + 12;
            const pts = [];
            for (let k = 0; k <= 6; k++) { const u = k / 6; pts.push([bx + Math.sin(c * 1.6 + fr.ph + u * 2.4) * 22 * u, base - fr.h * u]); }
            ctx.beginPath();
            for (let k = 0; k <= 6; k++) { const w = fr.w * (1 - k / 7); ctx.lineTo(pts[k][0] - w / 2, pts[k][1]); }
            for (let k = 6; k >= 0; k--) { const w = fr.w * (1 - k / 7); ctx.lineTo(pts[k][0] + w / 2, pts[k][1]); }
            ctx.closePath(); blob(ctx, fr.c, 4);
          }
        }
        // bubbles
        ctx.lineWidth = 3;
        for (const b of bubbles) {
          b.y -= b.v * dt;
          if (b.y < SURFACE + 20) { b.y = FLOOR + 10; b.x = rand(0, W); }
          const bx = b.x + Math.sin(c * 2 + b.ph) * 6;
          ctx.beginPath(); ctx.arc(bx, b.y, b.r, 0, TAU); ctx.strokeStyle = 'rgba(230,250,255,.6)'; ctx.stroke();
          ctx.beginPath(); ctx.arc(bx - b.r * 0.35, b.y - b.r * 0.35, b.r * 0.25, 0, TAU); ctx.fillStyle = 'rgba(255,255,255,.7)'; ctx.fill();
        }
        for (let k = trail.length - 1; k >= 0; k--) {
          const b = trail[k];
          b.t += dt; b.y -= 120 * dt;
          if (b.t > 1.2 || b.y < SURFACE + 10) { trail.splice(k, 1); continue; }
          ctx.globalAlpha = 1 - b.t / 1.2;
          ctx.beginPath(); ctx.arc(b.x + Math.sin(b.t * 9) * 3, b.y, b.r, 0, TAU); ctx.strokeStyle = '#effbff'; ctx.stroke();
        }
        ctx.globalAlpha = 1;
        // ---- fish
        for (const f of fish) if (f.state === 'swim') drawFish(ctx, f, c);
        // ---- lines + hooks
        for (const p of P) {
          const g = p.g, s = S;
          const under = p.hook === 'sink' || p.hook === 'reel' || p.hook === 'up';
          const hx = (p.hook === 'idle' || p.hook === 'ret') ? lerp(g.tip.x, p.hx, p.hook === 'ret' ? 1 - ease(p.rt) : 0) + Math.sin(c * 2.2 + p.bob) * 5 : p.hx;
          const bobY = surfY(p.hx, c) + (p.biteT < 0.35 ? Math.sin(p.biteT / 0.35 * Math.PI) * 26 : 0) + (p.hook === 'reel' ? Math.sin(c * 30) * 3 : 0);
          ctx.lineCap = 'round';
          ctx.beginPath(); ctx.moveTo(g.tip.x, g.tip.y);
          if (under) { ctx.quadraticCurveTo(lerp(g.tip.x, p.hx, 0.5), lerp(g.tip.y, bobY, 0.6) + (p.hook === 'reel' ? 0 : 18), p.hx, bobY); ctx.lineTo(p.hx, p.hy - 28 * s); }
          else ctx.lineTo(hx, p.hy - 28 * s);
          ctx.lineWidth = 3.5; ctx.strokeStyle = OL; ctx.stroke();
          ctx.lineWidth = 1.5; ctx.strokeStyle = 'rgba(255,255,255,.7)'; ctx.stroke();
          drawHook(ctx, hx, p.hy, s);
          if (p.fish) { p.fish.x = p.hx - 11 * s; p.fish.y = p.hy + 9 * s; drawFish(ctx, p.fish, c, { hang: true }); }
          if (!under) drawBobber(ctx, hx, p.hy - 70 * s, s);
          p.bobX = p.hx; p.bobY = bobY; p.under = under;
        }
        // ---- boats
        for (const p of P) {
          const g = p.g, s = S, pl = p.pl;
          // rod (behind the critter's paw)
          const bendC = { x: lerp(g.butt.x, g.tip.x, 0.55), y: lerp(g.butt.y, g.tip.y, 0.55) - 30 * s + p.bend * 40 * s };
          ctx.lineCap = 'round';
          ctx.beginPath(); ctx.moveTo(g.butt.x, g.butt.y); ctx.quadraticCurveTo(bendC.x, bendC.y, g.tip.x, g.tip.y);
          ctx.lineWidth = 13 * s; ctx.strokeStyle = OL; ctx.stroke();
          ctx.lineWidth = 6 * s; ctx.strokeStyle = '#d99a58'; ctx.stroke();
          circle(ctx, g.tip.x, g.tip.y, 5 * s, '#e8483b', 3);
          // reel on the rod
          const rp = { x: lerp(g.butt.x, bendC.x, 0.3), y: lerp(g.butt.y, bendC.y, 0.3) };
          circle(ctx, rp.x, rp.y + 8 * s, 11 * s, '#9aa6b2', 4);
          ctx.save(); ctx.translate(rp.x, rp.y + 8 * s); ctx.rotate(p.hook === 'reel' || p.hook === 'up' ? c * 25 : p.hook === 'sink' || p.hook === 'cast' ? -c * 20 : 0);
          ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(9 * s, 0); ctx.lineWidth = 4; ctx.strokeStyle = OL; ctx.stroke(); ctx.restore();
          // critter
          const cp = g.pt(g.cx, g.cy);
          const cheer = p.react === 'cheer' && p.reactT > 0;
          const oops = p.react === 'oops' && p.reactT > 0;
          const reach = p.hook === 'reel' || p.castT < 0.25;
          critter(ctx, pl.chef, cp.x, cp.y, g.ch, {
            time: c, tilt: g.tilt + (oops ? Math.sin(p.reactT * 14) * 0.06 : 0),
            arms: cheer ? 'cheer' : reach ? 'reach' : 'down',
            squash: Math.max(p.nudge * 0.5, p.castT < 0.15 ? 0.5 * (1 - p.castT / 0.15) : 0, p.hook === 'reel' ? 0.15 + Math.sin(c * 18) * 0.08 : 0),
            jump: cheer ? Math.abs(Math.sin(p.reactT * 9)) * 26 * s : 0,
            headTilt: oops ? 0.22 : p.hook === 'sink' ? -0.08 : 0,
          });
          // fish pile in the boat
          p.pile.forEach((it, k) => {
            const q = g.pt(52 * s + k * 26 * s, -50 * s - (k % 2) * 6 * s);
            const f = { kind: it.kind, c: it.c, size: (isJunk(it.kind) ? 22 : 19) * s * (it.kind === 'big' ? 1.2 : 1), x: q.x, y: q.y, dir: 1, ph: k, speed: 0, rot: 0 };
            drawFish(ctx, f, c * 0.3, { rot: -Math.PI / 2 + it.rot + g.tilt });
          });
          // hull
          ctx.save(); ctx.translate(g.pt(0, 0).x, g.pt(0, 0).y); ctx.rotate(g.tilt);
          const hw = 128 * s;
          ctx.beginPath();
          ctx.moveTo(-hw - 14 * s, -52 * s);
          ctx.quadraticCurveTo(-hw + 10 * s, -40 * s, 0, -40 * s);
          ctx.quadraticCurveTo(hw - 10 * s, -40 * s, hw + 10 * s, -50 * s);
          ctx.quadraticCurveTo(hw - 12 * s, 30 * s, hw - 50 * s, 34 * s);
          ctx.lineTo(-hw + 50 * s, 34 * s);
          ctx.quadraticCurveTo(-hw + 12 * s, 30 * s, -hw - 14 * s, -52 * s);
          ctx.closePath();
          blob(ctx, pl.color, 8);
          ctx.save(); ctx.clip();
          ctx.fillStyle = shade(pl.color, -0.25); ctx.fillRect(-hw - 30 * s, 6 * s, hw * 2 + 60 * s, 40 * s);
          ctx.fillStyle = 'rgba(255,255,255,.85)'; ctx.fillRect(-hw - 30 * s, -16 * s, hw * 2 + 60 * s, 9 * s);
          ctx.restore();
          ctx.beginPath(); ctx.moveTo(-hw - 12 * s, -50 * s); ctx.quadraticCurveTo(-hw + 10 * s, -40 * s, 0, -40 * s); ctx.quadraticCurveTo(hw - 10 * s, -40 * s, hw + 8 * s, -48 * s);
          ctx.lineCap = 'round'; ctx.lineWidth = 16 * s; ctx.strokeStyle = OL; ctx.stroke(); ctx.lineWidth = 9 * s; ctx.strokeStyle = '#c98a4b'; ctx.stroke();
          // porthole
          circle(ctx, 70 * s, -20 * s + 6 * s, 9 * s, '#ffe9a8', 4);
          ctx.restore();
        }
        // ---- surface in front of the hulls
        ctx.beginPath(); ctx.moveTo(0, surfY(0, c));
        for (let x = 0; x <= W; x += 24) ctx.lineTo(x, surfY(x, c));
        for (let x = W; x >= 0; x -= 48) ctx.lineTo(x, surfY(x, c) + 30);
        ctx.closePath();
        ctx.fillStyle = 'rgba(70,190,205,.62)'; ctx.fill();
        ctx.beginPath(); ctx.moveTo(0, surfY(0, c));
        for (let x = 0; x <= W; x += 24) ctx.lineTo(x, surfY(x, c));
        ctx.lineWidth = 7; ctx.strokeStyle = OL; ctx.lineJoin = 'round'; ctx.stroke();
        ctx.lineWidth = 3; ctx.strokeStyle = 'rgba(255,255,255,.75)';
        for (let x = 30; x < W; x += 150) {
          const ox = x + ((c * 30) % 150);
          ctx.beginPath(); ctx.moveTo(ox, surfY(ox, c) + 9); ctx.quadraticCurveTo(ox + 22, surfY(ox + 22, c) + 5, ox + 44, surfY(ox + 44, c) + 9); ctx.stroke();
        }
        // ripples
        for (let k = ripples.length - 1; k >= 0; k--) {
          const r = ripples[k];
          r.t += dt;
          const life = r.big ? 1 : 0.7;
          if (r.t > life) { ripples.splice(k, 1); continue; }
          const u = r.t / life;
          ctx.globalAlpha = 1 - u;
          ctx.beginPath(); ctx.ellipse(r.x, surfY(r.x, c) + 3, 20 + u * (r.big ? 110 : 70), 6 + u * 10, 0, 0, TAU);
          ctx.lineWidth = 5; ctx.strokeStyle = '#ffffff'; ctx.stroke();
        }
        ctx.globalAlpha = 1;
        // bobbers on the surface
        for (const p of P) if (p.under) drawBobber(ctx, p.bobX, p.bobY, S);
        // fish flipping into the boats
        for (const fl0 of flips) {
          const p = P[fl0.p];
          const end = p.g.pt(70 * S, -60 * S);
          const u = clamp(fl0.t, 0, 1);
          const x = lerp(fl0.x0, end.x, u);
          const y = lerp(fl0.y0, end.y, u) - Math.sin(u * Math.PI) * 230 * S;
          const f = fl0.f;
          const sc = lerp(1, 0.55, u * u);
          const fake = Object.assign({}, f, { x, y, dir: 1 });
          drawFish(ctx, fake, c * 1.6, { rot: -Math.PI / 2 + fl0.spin * u * TAU, scale: sc });
        }
        fx.draw(ctx, dt);
        fl.draw(ctx, dt);
        // name tags + press cues
        for (const p of P) {
          const g = p.g;
          if (n > 1) { const top = g.pt(g.cx, g.cy - g.ch - 22 * S); nameTag(ctx, p.pl.name, top.x, Math.max(top.y, 140), p.pl.color, 28); }
          const idleFor = time - p.lastPress;
          if (p.hook === 'idle' && !api.demo && (idleFor > 2.5 || time < 3)) {
            ctx.globalAlpha = clamp((idleFor - 2.5) * 2, time < 3 ? 1 : 0, 1);
            pressCue(ctx, p.hx, SURFACE + 105, 34 * S, p.pl.color, 0, c * 1.2);
            ctx.beginPath(); const ay = SURFACE + 160 + Math.sin(c * 5) * 8;
            ctx.moveTo(p.hx - 18, ay); ctx.lineTo(p.hx + 18, ay); ctx.lineTo(p.hx, ay + 22); ctx.closePath(); blob(ctx, '#fff', 4);
            ctx.globalAlpha = 1;
          }
        }
        ctx.restore();
      },

      press(i) {
        const p = P[i];
        if (!p) return;
        p.lastPress = time;
        if (p.hook !== 'idle') { p.nudge = 1; tone({ f: 700, f2: 520, type: 'triangle', dur: 0.06, vol: 0.12 }); return; }
        p.hook = 'cast'; p.castT = 0;
        if (p.g) p.hy = hangY(p);
        noise({ dur: 0.28, vol: 0.2, type: 'bandpass', f: 500, f2: 2600, q: 1.4 });
        tone({ f: 1100, f2: 420, type: 'sine', dur: 0.22, vol: 0.12 });
      },
      release() {},
      bot(i, t, dt) {
        const p = P[i];
        if (!p) return false;
        const b = p.bot;
        if (b.hold > 0) { b.hold -= dt; return true; }
        if (p.hook !== 'idle') { b.wait = rand(0.1, 0.45); b.err = rand(-0.24, 0.24); b.junk = Math.random() < 0.12; return false; }
        if (b.wait > 0) { b.wait -= dt; return false; }
        b.idle += dt;
        let fire = false;
        for (const f of fish) {
          if (f.state !== 'swim') continue;
          if (isJunk(f.kind) && !b.junk) continue;
          const dx = p.hx - f.x;
          if (dx * f.dir < -20) continue;           // swimming away
          const v = f.speed * (1 + f.err);          // its guess of the fish speed (a bit off)
          const tx = Math.abs(dx) / v;
          const win = (hitR(f) / v) * 0.55;          // how long the fish stays under the hook
          const d = tx - fallTime(p, f.y) - b.err;
          if (d > -win && d < win) { fire = true; break; }
        }
        if (!fire && b.idle > 3) fire = Math.random() < dt * 1.5;
        if (fire) { b.hold = 0.08; b.idle = 0; return true; }
        return false;
      },
      scores() { return P.map((p) => p.score); },
      phone(i) { return { label: 'לדוג', icon: 'hands', active: P[i] && P[i].hook === 'idle' }; },
      result() {
        const total = P.reduce((a, p) => a + p.score, 0);
        const scale = Math.pow(n, 0.9);   // 1p: 10/20 · 2p: 19/37 · 3p: 27/54 · 4p: 35/70
        return { stars: starsFrom(total, Math.round(10 * scale), Math.round(20 * scale)), line: total > 0 ? `דגתם יחד ${total} נקודות של דגים!` : 'איזה כיף לדוג ביחד!' };
      },
      destroy() { fish.length = 0; },
    };
  },
};

// בלונים — mash race: every press pumps your balloon until it pops (+1). Now and then everyone gets a
// golden balloon (+2). Each popped balloon drops a little gift into the player's basket (visible progress).
import {
  OL, W, TAU, rand, randi, pick, clamp, lerp, ease, easeOutBack, rr, blob, circle, ellipse, text,
  critter, nameTag, pressCue, sky, sun, cloud, hills, grass, particles, floaters, shaker, star, shade, starsFrom,
} from './kit.js';
import { CHEFS } from '../mitbach/game/data.js';
import { FUR } from '../common/chefs.js';

const GROUND = 972;
const COLORS = ['#e8483b', '#ff8a3d', '#9bd34a', '#3dbb7b', '#3c94dd', '#8b5cf6', '#ff7eb6', '#2ec4c4'];
const SHAPES = ['round', 'heart', 'star', 'animal'];
const PATTERNS = ['plain', 'dots', 'stripes', 'stars'];
const EARS = ['bear', 'bunny', 'cat'];
const GOLD = '#ffc61a';
// lane layout in local units (origin = the critter's feet), scaled per player count
const NOZ_Y = -226, KNOT = 14;
const R0 = 24, RMAX = 136;
const CH = 250, SC = CH / 262; // critter height
const BOTTOM = { round: 1.1, heart: 0.98, star: 0.56, animal: 1 };
const GIFTS = ['candy', 'lolly', 'box', 'candy', 'lolly', 'box', 'cookie'];

// pile slots inside / above the basket (relative to the basket's foot)
const SLOTS = (() => {
  const out = [];
  [5, 4, 4, 4, 3, 3, 2, 2, 1].forEach((c, ri) => {
    for (let k = 0; k < c; k++) {
      out.push({ x: (k - (c - 1) / 2) * 27 + (((ri * 7 + k * 13) % 7) - 3), y: -66 - ri * 18 + (((k * 5 + ri * 3) % 5) - 2), rot: (((k * 37 + ri * 53) % 100) / 100 - 0.5) * 1.2 });
    }
  });
  return out;
})();

// hose from the pump barrel along the grass and up the nozzle post
function makeHose(POST_X) {
  const pts = [], P0 = [18, -20], C1 = [74, 12], C2 = [POST_X + 46, 12], P3 = [POST_X + 22, -40];
  for (let k = 0; k <= 16; k++) {
    const u = k / 16, a = (1 - u) ** 3, b = 3 * (1 - u) ** 2 * u, c = 3 * (1 - u) * u * u, d = u ** 3;
    pts.push([a * P0[0] + b * C1[0] + c * C2[0] + d * P3[0], a * P0[1] + b * C1[1] + c * C2[1] + d * P3[1]]);
  }
  for (let k = 1; k <= 6; k++) pts.push([POST_X + 22, -40 + (NOZ_Y + 44 + 40) * k / 6]);
  pts.push([POST_X + 13, NOZ_Y + 20]);
  return pts;
}

// ---------------------------------------------------------------- drawing helpers
function shapePath(ctx, b, r) {
  ctx.beginPath();
  if (b.shape === 'heart') {
    ctx.moveTo(0, 0.98 * r);
    ctx.bezierCurveTo(-0.35 * r, 0.72 * r, -1.18 * r, 0.28 * r, -1.12 * r, -0.3 * r);
    ctx.bezierCurveTo(-1.06 * r, -0.98 * r, -0.22 * r, -1.08 * r, 0, -0.56 * r);
    ctx.bezierCurveTo(0.22 * r, -1.08 * r, 1.06 * r, -0.98 * r, 1.12 * r, -0.3 * r);
    ctx.bezierCurveTo(1.18 * r, 0.28 * r, 0.35 * r, 0.72 * r, 0, 0.98 * r);
    ctx.closePath();
  } else if (b.shape === 'star') {
    const ri = 0.56 * r, ro = 1.16 * r;
    const P = (a, rad) => [Math.cos(a) * rad, Math.sin(a) * rad];
    for (let k = 0; k < 5; k++) {
      const at = -Math.PI / 2 + k * TAU / 5, a0 = at - TAU / 10, a1 = at + TAU / 10;
      const i0 = P(a0, ri), tip = P(at, ro), i1 = P(a1, ri);
      if (k === 0) ctx.moveTo(i0[0], i0[1]);
      ctx.lineTo(lerp(i0[0], tip[0], 0.78), lerp(i0[1], tip[1], 0.78));
      ctx.quadraticCurveTo(tip[0], tip[1], lerp(i1[0], tip[0], 0.78), lerp(i1[1], tip[1], 0.78));
      ctx.lineTo(i1[0], i1[1]);
    }
    ctx.closePath();
  } else if (b.shape === 'animal') {
    ctx.arc(0, 0, r, 0, TAU);
  } else {
    ctx.ellipse(0, 0, r, r * 1.1, 0, 0, TAU);
  }
}

function drawEars(ctx, b, r, fill) {
  const inner = shade(fill, 0.4);
  for (const sd of [-1, 1]) {
    if (b.ears === 'bear') {
      circle(ctx, sd * 0.7 * r, -0.7 * r, 0.33 * r, fill, 7);
      circle(ctx, sd * 0.7 * r, -0.7 * r, 0.17 * r, inner, 0);
    } else if (b.ears === 'bunny') {
      ellipse(ctx, sd * 0.4 * r, -1.12 * r, 0.21 * r, 0.52 * r, fill, 7, sd * 0.18);
      ellipse(ctx, sd * 0.4 * r, -1.08 * r, 0.1 * r, 0.36 * r, inner, 0, sd * 0.18);
    } else {
      ctx.beginPath(); ctx.moveTo(sd * 0.28 * r, -0.88 * r); ctx.lineTo(sd * 0.74 * r, -1.32 * r); ctx.lineTo(sd * 0.94 * r, -0.42 * r); ctx.closePath();
      blob(ctx, fill, 7);
      ctx.beginPath(); ctx.moveTo(sd * 0.44 * r, -0.86 * r); ctx.lineTo(sd * 0.71 * r, -1.12 * r); ctx.lineTo(sd * 0.82 * r, -0.62 * r); ctx.closePath();
      ctx.fillStyle = inner; ctx.fill();
    }
  }
}

function drawPattern(ctx, b, r) {
  ctx.fillStyle = b.patC;
  if (b.pat === 'dots') {
    const g = 0.46 * r;
    for (let row = -3; row <= 3; row++) for (let col = -3; col <= 3; col++) {
      const x = col * g + (row & 1 ? g / 2 : 0), y = row * g;
      ctx.beginPath(); ctx.arc(x, y, 0.11 * r, 0, TAU); ctx.fill();
    }
  } else if (b.pat === 'stripes') {
    ctx.save(); ctx.rotate(-0.55);
    for (let k = -4; k <= 4; k++) ctx.fillRect(k * 0.5 * r - 0.1 * r, -2 * r, 0.2 * r, 4 * r);
    ctx.restore();
  } else if (b.pat === 'stars') {
    for (const [x, y, s] of [[-0.5, -0.4, 0.16], [0.35, -0.55, 0.12], [0.55, 0.2, 0.15], [-0.15, 0.1, 0.11], [-0.55, 0.45, 0.12], [0.15, 0.62, 0.13], [0.05, -0.85, 0.1]]) {
      star(ctx, x * r, y * r, s * r, b.patC, 0, 0.3);
    }
  }
}

function drawFace(ctx, b, r, frac, alpha) {
  if (alpha <= 0) return;
  ctx.save();
  ctx.globalAlpha *= alpha;
  const cy = b.shape === 'heart' ? -0.12 * r : b.shape === 'star' ? 0.02 * r : 0;
  const k = b.shape === 'star' ? 0.75 * r : r;
  const strain = frac > 0.8;
  ctx.strokeStyle = OL; ctx.fillStyle = OL; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  ctx.lineWidth = Math.max(3, 0.06 * k);
  for (const sd of [-1, 1]) {
    const ex = sd * 0.32 * k, ey = cy - 0.1 * k;
    if (strain) {
      ctx.beginPath(); ctx.moveTo(ex + sd * 0.08 * k, ey - 0.09 * k); ctx.lineTo(ex - sd * 0.08 * k, ey); ctx.lineTo(ex + sd * 0.08 * k, ey + 0.09 * k); ctx.stroke();
    } else {
      ctx.beginPath(); ctx.ellipse(ex, ey, 0.085 * k, 0.11 * k, 0, 0, TAU); ctx.fill();
      ctx.beginPath(); ctx.arc(ex + 0.03 * k, ey - 0.04 * k, 0.032 * k, 0, TAU); ctx.fillStyle = '#fff'; ctx.fill(); ctx.fillStyle = OL;
    }
    ctx.beginPath(); ctx.ellipse(sd * 0.52 * k, cy + 0.12 * k, 0.11 * k, 0.065 * k, 0, 0, TAU); ctx.fillStyle = 'rgba(255,90,110,.45)'; ctx.fill(); ctx.fillStyle = OL;
  }
  if (b.shape === 'animal') {
    ctx.beginPath(); ctx.ellipse(0, cy + 0.08 * k, 0.09 * k, 0.065 * k, 0, 0, TAU); ctx.fill();
    if (b.ears === 'cat') {
      ctx.lineWidth = Math.max(2, 0.03 * k);
      for (const sd of [-1, 1]) for (const dy of [-0.04, 0.06]) { ctx.beginPath(); ctx.moveTo(sd * 0.2 * k, cy + 0.14 * k + dy * k); ctx.lineTo(sd * 0.5 * k, cy + 0.1 * k + dy * 2 * k); ctx.stroke(); }
      ctx.lineWidth = Math.max(3, 0.06 * k);
    }
  }
  if (strain) {
    ctx.beginPath(); ctx.ellipse(0, cy + 0.26 * k, 0.08 * k, 0.1 * k, 0, 0, TAU); ctx.fill();
  } else {
    ctx.beginPath(); ctx.arc(0, cy + 0.1 * k, 0.2 * k, 0.18 * Math.PI, 0.82 * Math.PI); ctx.stroke();
  }
  ctx.restore();
}

function drawGift(ctx, type, x, y, s, color, rot = 0) {
  ctx.save(); ctx.translate(x, y); ctx.rotate(rot);
  const lw = Math.max(2.5, s * 0.22);
  if (type === 'coin') {
    circle(ctx, 0, 0, s, GOLD, lw);
    circle(ctx, 0, 0, s * 0.68, '#ffe066', 0);
    star(ctx, 0, 0, s * 0.45, '#ffb400', 0);
    ctx.beginPath(); ctx.arc(-s * 0.35, -s * 0.35, s * 0.18, 0, TAU); ctx.fillStyle = 'rgba(255,255,255,.8)'; ctx.fill();
  } else if (type === 'lolly') {
    ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(0, s * 1.6); ctx.lineCap = 'round'; ctx.lineWidth = s * 0.34 + lw; ctx.strokeStyle = OL; ctx.stroke(); ctx.lineWidth = s * 0.34; ctx.strokeStyle = '#fffaf2'; ctx.stroke();
    circle(ctx, 0, 0, s, color, lw);
    ctx.beginPath(); for (let a = 0; a < TAU * 1.6; a += 0.3) { const rr2 = s * 0.8 * a / (TAU * 1.6); ctx.lineTo(Math.cos(a) * rr2, Math.sin(a) * rr2); }
    ctx.lineWidth = s * 0.2; ctx.strokeStyle = '#fff'; ctx.stroke();
  } else if (type === 'box') {
    rr(ctx, -s, -s * 0.85, s * 2, s * 1.7, s * 0.25); blob(ctx, color, lw);
    ctx.fillStyle = '#fff'; ctx.fillRect(-s * 0.18, -s * 0.85, s * 0.36, s * 1.7); ctx.fillRect(-s, -s * 0.18, s * 2, s * 0.36);
    ellipse(ctx, -s * 0.32, -s * 1.02, s * 0.32, s * 0.2, '#fff', lw * 0.7, -0.4);
    ellipse(ctx, s * 0.32, -s * 1.02, s * 0.32, s * 0.2, '#fff', lw * 0.7, 0.4);
  } else if (type === 'cookie') {
    star(ctx, 0, 0, s * 1.15, '#e0a35a', lw);
    for (const [px, py] of [[-0.25, -0.15], [0.25, 0.05], [0, 0.35]]) { ctx.beginPath(); ctx.arc(px * s, py * s, s * 0.1, 0, TAU); ctx.fillStyle = '#7a4420'; ctx.fill(); }
  } else {
    for (const sd of [-1, 1]) { ctx.beginPath(); ctx.moveTo(sd * s * 0.8, 0); ctx.lineTo(sd * s * 1.55, -s * 0.55); ctx.lineTo(sd * s * 1.55, s * 0.55); ctx.closePath(); blob(ctx, shade(color, 0.25), lw); }
    ellipse(ctx, 0, 0, s, s * 0.75, color, lw);
    ctx.beginPath(); ctx.ellipse(-s * 0.35, -s * 0.28, s * 0.25, s * 0.13, -0.5, 0, TAU); ctx.fillStyle = 'rgba(255,255,255,.7)'; ctx.fill();
  }
  ctx.restore();
}

function balloonSvg(cx, cy, rx, ry, fill, rot = 0) {
  return `<g transform="rotate(${rot} ${cx} ${cy + ry})"><path d="M${cx},${cy + ry + 6} Q${cx - 10},${cy + ry + 30} ${cx + 4},${cy + ry + 54}" fill="none" stroke="#3b2416" stroke-width="5" stroke-linecap="round"/><ellipse cx="${cx}" cy="${cy}" rx="${rx}" ry="${ry}" fill="${fill}" stroke="#3b2416" stroke-width="8"/><path d="M${cx - 8},${cy + ry + 10} L${cx},${cy + ry - 2} L${cx + 8},${cy + ry + 10} Z" fill="${fill}" stroke="#3b2416" stroke-width="5" stroke-linejoin="round"/></g>`;
}

export default {
  id: 'balloons',
  title: 'בלונים',
  desc: 'לוחצים מהר מהר ומנפחים בלון עד שהוא מתפוצץ!',
  how: 'לוחצים מהר מהר — עד שהבלון מתפוצץ!',
  color: '#e8483b',
  duration: 60,
  music: 'bouncy',
  icon: `<svg viewBox="0 0 200 200">
    <rect x="18" y="44" width="18" height="10" rx="3" fill="#3c94dd" stroke="#3b2416" stroke-width="3.5" transform="rotate(-28 27 49)"/>
    <rect x="160" y="150" width="18" height="10" rx="3" fill="#3dbb7b" stroke="#3b2416" stroke-width="3.5" transform="rotate(24 169 155)"/>
    <circle cx="30" cy="150" r="7" fill="#ff7eb6" stroke="#3b2416" stroke-width="3.5"/>
    <path d="M150,96 Q144,130 154,166" fill="none" stroke="#3b2416" stroke-width="5" stroke-linecap="round"/>
    <path d="M152,94 C140,84 112,72 114,50 C116,32 140,28 150,44 C160,28 184,32 186,50 C188,72 162,84 152,94 Z" fill="#ffd23f" stroke="#3b2416" stroke-width="7" stroke-linejoin="round"/>
    <ellipse cx="130" cy="48" rx="6" ry="10" fill="#fff" opacity=".7" transform="rotate(30 130 48)"/>
    ${balloonSvg(84, 92, 56, 62, '#e8483b', -6)}
    <circle cx="66" cy="72" r="7" fill="#ff9d94"/><circle cx="98" cy="64" r="7" fill="#ff9d94"/><circle cx="110" cy="100" r="7" fill="#ff9d94"/><circle cx="76" cy="112" r="7" fill="#ff9d94"/><circle cx="56" cy="100" r="6" fill="#ff9d94"/>
    <ellipse cx="62" cy="58" rx="10" ry="18" fill="#fff" opacity=".75" transform="rotate(30 62 58)"/>
    <path d="M166,12 L172,28 L188,24 L178,36 L192,46 L174,46 L170,62 L162,48 L148,54 L156,40 L144,30 L160,30 Z" fill="#fff" stroke="#3b2416" stroke-width="4" stroke-linejoin="round" transform="translate(-6 0) scale(1)"/>
  </svg>`,

  create(api) {
    const n = api.players.length;
    const easy = api.easy !== false;
    const POP = easy ? 9 : 14;           // presses per balloon
    const GPOP = Math.round(POP * 1.6);  // golden balloons are bigger: more presses, worth 2
    const need = (s) => (s.b.gold ? GPOP : POP);
    const tone = api.tone || (() => {}), noise = api.noise || (() => {});
    // lane layout (local units): basket on the left, critter+pump at 0, balloon post on the right.
    // 1 player gets a wider spread; lanes fit in 1880px, RTL (player 1 on the right)
    const BASKET_X = n === 1 ? -250 : -192, POST_X = n === 1 ? 190 : 134;
    const HOSE = makeHose(POST_X);
    const left = BASKET_X - 80, right = POST_X + 142, span = right - left;
    const S = Math.min(1.36, 1880 / ((n - 1) * 412 + span));
    const D = n > 1 ? Math.min(W / n, (1880 - span * S) / (n - 1)) : 0;
    const x0 = W / 2 + ((n - 1) * D) / 2 - ((left + right) / 2) * S;
    const xs = api.players.map((_, i) => x0 - i * D);
    const fx = particles();
    const fl = floaters();
    const sh = shaker();
    const conf = [];
    const bursts = [];
    const gifts = [];
    const clouds = [[220, 300, 1.05], [820, 240, 0.75], [1420, 330, 0.95], [1800, 210, 0.6], [520, 420, 0.55]];
    const skyBalloons = Array.from({ length: 7 }, (_, k) => ({ x: 120 + k * 270 + rand(-60, 60), y: rand(300, 820), r: rand(16, 26), c: COLORS[k % COLORS.length], sp: rand(22, 40), ph: rand(0, TAU) }));
    const flowers = Array.from({ length: 16 }, (_, k) => ({ x: 40 + k * 122 + rand(-30, 30), y: rand(1010, 1062), c: pick(['#ff7eb6', '#fff', '#ffd23f', '#8b5cf6']), s: rand(0.8, 1.2) }));
    const goldTimes = api.demo ? [7, 21] : [16, 39];
    let goldIdx = 0, goldT = 9;
    let time = 0;

    function newBalloon(prev) {
      let b;
      do {
        b = { shape: pick(SHAPES), color: pick(COLORS), pat: pick(PATTERNS), ears: pick(EARS), gold: false };
      } while (prev && (b.shape === prev.shape || b.color === prev.color));
      if (b.shape === 'animal' && b.pat === 'stripes') b.pat = 'plain';
      b.patC = b.color === '#ffd23f' ? '#fff3a6' : shade(b.color, 0.42);
      return b;
    }

    const P = api.players.map((p, i) => ({
      i, chef: p.chef, name: p.name, color: p.color, x: xs[i],
      score: 0, pops: 0, air: 0, b: newBalloon(), r: R0, rv: 0, tilt: 0, tv: 0, st: 0, sv: 0,
      pt: 9, popAge: 9, tie: 9, idle: 0, pile: [], pileRes: 0, bb: 0, glow: 0,
    }));
    const B = P.map(() => ({ ph: rand(0, 1), hz: rand(6, 9), left: randi(8, 24), pause: rand(0, 0.3) }));

    const toWorld = (s, lx, ly) => [s.x + lx * S, GROUND + ly * S];
    const centerLocal = (s) => [POST_X, NOZ_Y - KNOT - BOTTOM[s.b.shape] * s.r];

    function confetti(x, y, k, colors) {
      for (let j = 0; j < k; j++) {
        const a = rand(0, TAU), v = rand(200, 900);
        conf.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 380, rot: rand(0, TAU), vr: rand(-10, 10), w: rand(12, 20), h: rand(7, 11), c: pick(colors), life: 0, max: rand(1.3, 2.1), ph: rand(0, TAU) });
      }
      if (conf.length > 520) conf.splice(0, conf.length - 520);
    }

    function pop(s) {
      const b = s.b;
      const pts = b.gold ? 2 : 1;
      const [lx, ly] = centerLocal(s);
      const [wx, wy] = toWorld(s, lx, ly);
      const R = s.r * S;
      const cols = b.gold ? [GOLD, '#fff3a6', '#fff', '#ffb400'] : [b.color, b.patC, '#ffd23f', '#3dbb7b', '#3c94dd', '#ff7eb6', '#fff'];
      bursts.push({ x: wx, y: wy, R: R * 1.2, t: 0, c: b.gold ? '#fff3a6' : '#fff' });
      if (bursts.length > 12) bursts.shift();
      if (b.gold) fx.sparkle(wx, wy, GOLD, 10);
      confetti(wx, wy, b.gold ? 64 : (n > 2 ? 26 : 34), cols);
      fl.add(pts === 2 ? '+2' : '+1', wx, wy - R * 0.2, b.gold ? GOLD : '#ffd23f', (n === 1 ? 120 : 96) * Math.min(1, S));
      sh.kick(b.gold ? 12 : 5);
      // sound: snap + thump + happy sparkle
      noise({ dur: 0.22, vol: 0.55, type: 'highpass', f: 900 });
      noise({ dur: 0.12, vol: 0.4, type: 'lowpass', f: 600 });
      tone({ f: 170, f2: 55, type: 'sine', dur: 0.18, vol: 0.45 });
      const arp = b.gold ? [1319, 1568, 2093, 2637] : [1047, 1319, 1568];
      arp.forEach((f, j) => tone({ f, type: 'triangle', dur: 0.15, vol: 0.12, at: 0.06 + j * 0.05 }));
      tone({ f: 240, f2: 620, type: 'sine', dur: 0.12, vol: 0.1, at: 0.24 }); // new balloon ties on
      // gifts fly into the basket
      for (let j = 0; j < pts; j++) {
        const slot = Math.min(s.pileRes, SLOTS.length - 1), over = s.pileRes >= SLOTS.length;
        s.pileRes++;
        gifts.push({ s, slot, over, type: b.gold ? 'coin' : pick(GIFTS), color: b.color, x0: wx, y0: wy, t: -j * 0.14, dur: 0.72, rot: rand(0, TAU) });
      }
      if (gifts.length > 40) gifts.splice(0, gifts.length - 40);
      s.score += pts; s.pops++;
      s.air = 0; s.popAge = 0; s.tie = 0; s.r = R0 * 0.5; s.rv = 0; s.tilt = 0; s.tv = 0; s.st = 0; s.sv = 0;
      s.b = newBalloon(b);
    }

    function goldEvent() {
      goldT = 0;
      for (const s of P) {
        s.air = Math.round(s.air * GPOP / POP); s.b.gold = true; s.b.pat = 'stars'; s.b.patC = '#fff3a6'; s.glow = 1;
        const [lx, ly] = centerLocal(s);
        const [wx, wy] = toWorld(s, lx, ly);
        fx.sparkle(wx, wy, GOLD, 14);
      }
      [1319, 1568, 1976, 2637].forEach((f, j) => tone({ f, type: 'sine', dur: 0.35, vol: 0.16, at: j * 0.08 }));
      tone({ f: 659, type: 'triangle', dur: 0.6, vol: 0.12 });
    }

    // ---------------------------------------------------------------- scene drawing
    function drawBackground(ctx, t) {
      sky(ctx, '#7cc8ff', '#e6f7ff');
      sun(ctx, 1690, 250, 70, t);
      for (const c of clouds) cloud(ctx, c[0], c[1], c[2]);
      for (const b of skyBalloons) {
        const x = b.x + Math.sin(t * 0.9 + b.ph) * 14;
        ctx.beginPath(); ctx.moveTo(x, b.y + b.r * 1.1); ctx.quadraticCurveTo(x - 8, b.y + b.r * 2, x + 2, b.y + b.r * 3); ctx.lineWidth = 2.5; ctx.strokeStyle = 'rgba(59,36,22,.6)'; ctx.stroke();
        ellipse(ctx, x, b.y, b.r, b.r * 1.15, b.c, 4);
        ctx.beginPath(); ctx.ellipse(x - b.r * 0.35, b.y - b.r * 0.45, b.r * 0.15, b.r * 0.28, 0.5, 0, TAU); ctx.fillStyle = 'rgba(255,255,255,.6)'; ctx.fill();
      }
      hills(ctx, 780, '#b4e8a6', 46, 760, 120, 5);
      hills(ctx, 860, '#92d87f', 34, 520, 380, 5);
      // bunting across the field
      ctx.beginPath();
      const by = (x) => 132 + Math.sin((x / W) * Math.PI) * 46;
      for (let x = 0; x <= W; x += 40) ctx.lineTo(x, by(x));
      ctx.lineWidth = 4; ctx.strokeStyle = OL; ctx.stroke();
      for (let k = 0, x = 30; x < W; x += 76, k++) {
        const y0 = by(x), y1 = by(x + 52), sw = Math.sin(t * 2 + k) * 4;
        ctx.beginPath(); ctx.moveTo(x, y0); ctx.lineTo(x + 52, y1); ctx.lineTo(x + 26 + sw, (y0 + y1) / 2 + 46); ctx.closePath();
        blob(ctx, COLORS[k % COLORS.length], 4);
      }
      grass(ctx, GROUND - 20, '#7fd36b', '#4fa84a');
      for (const f of flowers) {
        ctx.save(); ctx.translate(f.x, f.y); ctx.scale(f.s, f.s);
        for (let k = 0; k < 5; k++) { const a = k * TAU / 5 + 0.3; circle(ctx, Math.cos(a) * 10, Math.sin(a) * 10, 8, f.c, 3); }
        circle(ctx, 0, 0, 7, '#ffb400', 3);
        ctx.restore();
      }
    }

    function drawBasket(ctx, s) {
      ctx.save();
      ctx.translate(BASKET_X, 0);
      const k = s.bb * Math.sin(s.bb * 12);
      ctx.scale(1 + 0.06 * k, 1 - 0.06 * k);
      ctx.beginPath(); ctx.ellipse(0, 2, 78, 12, 0, 0, TAU); ctx.fillStyle = 'rgba(0,0,0,.18)'; ctx.fill();
      // back rim
      ctx.beginPath(); ctx.ellipse(0, -52, 70, 15, 0, Math.PI, TAU); ctx.lineWidth = 6; ctx.strokeStyle = OL; ctx.stroke();
      ctx.beginPath(); ctx.ellipse(0, -52, 66, 12, 0, 0, TAU); ctx.fillStyle = '#8a5a3b'; ctx.fill();
      // pile
      for (const it of s.pile) {
        const sl = SLOTS[it.slot];
        drawGift(ctx, it.type, sl.x, sl.y, 15, it.color, sl.rot);
      }
      // front
      ctx.beginPath(); ctx.moveTo(-70, -52); ctx.quadraticCurveTo(0, -38, 70, -52); ctx.lineTo(54, -6); ctx.quadraticCurveTo(0, 6, -54, -6); ctx.closePath();
      blob(ctx, '#d9a066', 6);
      ctx.save(); ctx.clip();
      ctx.strokeStyle = '#a8703f'; ctx.lineWidth = 5;
      for (let y = -40; y < 0; y += 14) { ctx.beginPath(); ctx.moveTo(-72, y); ctx.quadraticCurveTo(0, y + 12, 72, y); ctx.stroke(); }
      for (let x = -60; x <= 60; x += 20) { ctx.beginPath(); ctx.moveTo(x, -52); ctx.lineTo(x * 0.8, 4); ctx.stroke(); }
      ctx.restore();
      rr(ctx, -74, -59, 148, 15, 7); blob(ctx, '#c98a4b', 5);
      ctx.restore();
    }

    function drawPost(ctx, s) {
      // pole + base
      ellipse(ctx, POST_X, -2, 34, 9, '#8a5a3b', 5);
      rr(ctx, POST_X - 9, NOZ_Y + 20, 18, -NOZ_Y - 20, 6); blob(ctx, '#c98a4b', 5);
      // hose (with an air bulge travelling up after each press)
      ctx.beginPath(); HOSE.forEach(([x, y], k) => (k ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
      ctx.lineCap = 'round'; ctx.lineJoin = 'round';
      ctx.lineWidth = 14; ctx.strokeStyle = OL; ctx.stroke();
      ctx.lineWidth = 7; ctx.strokeStyle = '#57606e'; ctx.stroke();
      if (s.pt < 0.2) {
        const u = clamp(s.pt / 0.2, 0, 1) * (HOSE.length - 1), k = Math.min(HOSE.length - 2, Math.floor(u)), f = u - k;
        const x = lerp(HOSE[k][0], HOSE[k + 1][0], f), y = lerp(HOSE[k][1], HOSE[k + 1][1], f);
        circle(ctx, x, y, 10, '#6d7686', 4);
      }
      // valve + nozzle
      rr(ctx, POST_X - 24, NOZ_Y + 6, 48, 28, 10); blob(ctx, '#b8c0cc', 5);
      ctx.beginPath(); ctx.ellipse(POST_X - 10, NOZ_Y + 14, 8, 4, 0, 0, TAU); ctx.fillStyle = 'rgba(255,255,255,.7)'; ctx.fill();
      rr(ctx, POST_X - 8, NOZ_Y - 4, 16, 14, 4); blob(ctx, '#6d7686', 4);
    }

    function drawCritterAndPump(ctx, s, t) {
      const pt = s.pt;
      let sq = pt < 0.045 ? pt / 0.045 : clamp(1 - (pt - 0.045) / 0.17, 0, 1);
      sq = sq * sq * (3 - 2 * sq);
      const cheer = s.popAge < 0.5;
      const hop = cheer ? Math.sin(clamp(s.popAge / 0.5, 0, 1) * Math.PI) * 34
        : pt > 0.045 && pt < 0.3 ? Math.sin(((pt - 0.045) / 0.255) * Math.PI) * 13 : 0;
      const tt = t + s.i * 0.7;
      const ox = 1 + 0.08 * sq, oy = 1 - 0.22 * sq;
      ctx.save();
      ctx.scale(ox, oy);
      const idleLook = s.idle > 2.5 ? Math.sin(t * 2) * 0.08 : 0;
      critter(ctx, s.chef, 0, 0, CH, { squash: sq, jump: hop, arms: cheer ? 'cheer' : 'reach', time: tt, headTilt: sq * 0.09 + idleLook, blink: sq > 0.85 });
      ctx.restore();
      // where critter()'s paws are (mirrors its maths) — the handle follows them
      const id = s.chef % 4;
      const syK = 1 + 0.02 * Math.sin(tt * 3.2 + id) - 0.16 * (cheer ? 0 : sq);
      const sxK = 1 - 0.012 * Math.sin(tt * 3.2 + id) + 0.1 * sq;
      const hy = cheer ? -(74 * SC * syK) : -(hop + 74 * SC * syK) * oy;
      const px = 88 * SC * sxK * ox;
      // pump: foot plate, barrel, shaft, T-handle
      rr(ctx, -50, -12, 100, 16, 8); blob(ctx, '#5b5b66', 5);
      ctx.beginPath(); ctx.moveTo(0, -40); ctx.lineTo(0, hy); ctx.lineCap = 'round'; ctx.lineWidth = 13; ctx.strokeStyle = OL; ctx.stroke(); ctx.lineWidth = 6; ctx.strokeStyle = '#e3e7ee'; ctx.stroke();
      rr(ctx, -19, -40, 38, 32, 10); blob(ctx, s.color, 5);
      ctx.fillStyle = 'rgba(255,255,255,.4)'; ctx.fillRect(-11, -34, 6, 20);
      rr(ctx, -22, -46, 44, 10, 5); blob(ctx, '#5b5b66', 4);
      rr(ctx, -px - 6, hy - 8, px * 2 + 12, 16, 8); blob(ctx, '#ffd23f', 5);
      for (const sd of [-1, 1]) { rr(ctx, sd * px - 15, hy - 11, 30, 22, 10); blob(ctx, '#2d2a30', 4); }
      if (!cheer) {
        const paw = FUR[CHEFS[id].kind].paw;
        for (const sd of [-1, 1]) circle(ctx, sd * px, hy - 2, 13 * SC + 1, paw, 4.5);
      }
    }

    function drawBalloon(ctx, s, t) {
      const b = s.b;
      const frac = s.air / need(s);
      const tieK = s.tie < 0.42 ? easeOutBack(s.tie / 0.42) : 1;
      if (tieK <= 0.01) return;
      const r = Math.max(6, s.r);
      const fill = b.gold ? GOLD : b.color;
      ctx.save();
      ctx.translate(POST_X, NOZ_Y);
      if (frac > 0.7) { const a = (frac - 0.7) * 16; ctx.translate((Math.random() - 0.5) * a, (Math.random() - 0.5) * a * 0.6); }
      ctx.rotate(s.tilt + Math.sin(t * 1.7 + s.i * 2) * 0.05 + (s.tie < 0.42 ? Math.sin(s.tie * 30) * 0.2 * (1 - s.tie / 0.42) : 0));
      ctx.scale(tieK * (1 - s.st * 0.45), tieK * (1 + s.st));
      ctx.save();
      ctx.translate(0, -KNOT - BOTTOM[b.shape] * r);
      if (b.gold) {
        const g = 1.32 + Math.sin(t * 6) * 0.06;
        ctx.beginPath(); ctx.arc(0, 0, r * g, 0, TAU); ctx.fillStyle = 'rgba(255,226,110,.35)'; ctx.fill();
      }
      if (b.shape === 'animal') drawEars(ctx, b, r, fill);
      shapePath(ctx, b, r);
      ctx.fillStyle = fill; ctx.fill();
      ctx.save(); ctx.clip();
      drawPattern(ctx, b, r);
      ctx.beginPath(); ctx.arc(r * 0.45, r * 0.5, r * 1.05, 0, TAU); ctx.arc(-r * 0.2, -r * 0.2, r * 1.25, 0, TAU, true);
      ctx.fillStyle = 'rgba(0,0,0,.12)'; ctx.fill('evenodd');
      ctx.restore();
      shapePath(ctx, b, r);
      ctx.lineWidth = 8; ctx.strokeStyle = OL; ctx.lineJoin = 'round'; ctx.stroke();
      const sk = b.shape === 'star' ? 0.62 : 1;
      ctx.beginPath(); ctx.ellipse(-0.42 * r * sk, -0.46 * r * sk, 0.12 * r, 0.25 * r, 0.6, 0, TAU); ctx.fillStyle = 'rgba(255,255,255,.65)'; ctx.fill();
      ctx.beginPath(); ctx.arc(-0.2 * r * sk, -0.74 * r * sk, 0.05 * r, 0, TAU); ctx.fill();
      if (b.gold) {
        if (r > 40) text(ctx, '×2', 0, 0.05 * r, Math.max(28, r * 0.62), '#fff', { lw: Math.max(5, r * 0.08) });
      } else {
        drawFace(ctx, b, r, frac, b.shape === 'animal' ? 1 : clamp((frac - 0.45) / 0.12, 0, 1));
      }
      ctx.restore();
      // knot
      ctx.beginPath(); ctx.moveTo(-10, 0); ctx.lineTo(0, -KNOT - 4); ctx.lineTo(10, 0); ctx.closePath(); blob(ctx, fill, 5);
      ctx.restore();
      if (b.gold && r > 30) {
        for (let k = 0; k < 3; k++) {
          const a = t * 2.4 + k * TAU / 3, cy = NOZ_Y - KNOT - BOTTOM[b.shape] * r;
          star(ctx, POST_X + Math.cos(a) * r * 1.3, cy + Math.sin(a) * r * 1.3, 11 + Math.sin(t * 8 + k) * 3, '#fff6c2', 3, a);
        }
      }
    }

    function drawBurst(ctx, bu) {
      const u = bu.t / 0.22;
      const R = bu.R * (0.7 + ease(u) * 0.45);
      ctx.save(); ctx.globalAlpha = 1 - u * u;
      ctx.beginPath();
      for (let k = 0; k < 24; k++) { const a = (k / 24) * TAU, rad = k % 2 ? R * 0.68 : R; ctx.lineTo(bu.x + Math.cos(a) * rad, bu.y + Math.sin(a) * rad); }
      ctx.closePath(); blob(ctx, bu.c, 6);
      ctx.restore();
    }

    return {
      update(dt, t) {
        time = t;
        if (goldIdx < goldTimes.length && t >= goldTimes[goldIdx]) { goldIdx++; goldEvent(); }
        goldT += dt;
        for (const s of P) {
          s.pt += dt; s.popAge += dt; s.tie += dt; s.idle += dt;
          s.bb = Math.max(0, s.bb - dt * 2.5);
          s.glow = Math.max(0, s.glow - dt);
          const target = (R0 + (RMAX - R0) * Math.pow(s.air / need(s), 0.85)) * (s.b.gold ? 1.12 : 1);
          s.rv += ((target - s.r) * 170 - s.rv * 13) * dt; s.r += s.rv * dt;
          s.tv += (-s.tilt * 34 - s.tv * 5) * dt; s.tilt += s.tv * dt;
          s.sv += (-s.st * 240 - s.sv * 11) * dt; s.st += s.sv * dt;
          s.st = clamp(s.st, -0.35, 0.35);
        }
        for (let k = gifts.length - 1; k >= 0; k--) {
          const g = gifts[k];
          g.t += dt; g.rot += dt * 8;
          if (g.t >= g.dur) {
            const s = g.s;
            if (!g.over) s.pile.push({ slot: g.slot, type: g.type, color: g.color });
            s.bb = 1;
            tone({ f: 700 + rand(-80, 120), f2: 420, type: 'triangle', dur: 0.07, vol: 0.09 });
            gifts.splice(k, 1);
          }
        }
        for (let k = conf.length - 1; k >= 0; k--) {
          const c = conf[k];
          c.life += dt;
          if (c.life >= c.max) { conf.splice(k, 1); continue; }
          c.vx *= Math.pow(0.12, dt); c.vy = Math.min(c.vy + 1100 * dt, 240);
          c.x += (c.vx + Math.sin(c.life * 7 + c.ph) * 70) * dt; c.y += c.vy * dt; c.rot += c.vr * dt;
        }
        for (let k = bursts.length - 1; k >= 0; k--) if ((bursts[k].t += dt) > 0.22) bursts.splice(k, 1);
        for (const c of clouds) { c[0] -= dt * 22 * c[2]; if (c[0] < -260) c[0] = W + 120; }
        for (const b of skyBalloons) { b.y -= b.sp * dt; if (b.y < 120) { b.y = 860; b.c = pick(COLORS); } }
      },

      draw(ctx, t, dt = 1 / 60) {
        drawBackground(ctx, t);
        ctx.save();
        sh.apply(ctx, dt);
        for (const s of P) {
          ctx.save();
          ctx.translate(s.x, GROUND);
          ctx.scale(S, S);
          drawBasket(ctx, s);
          drawPost(ctx, s);
          drawCritterAndPump(ctx, s, t);
          drawBalloon(ctx, s, t);
          if (n > 1) nameTag(ctx, s.name, 0, 44, s.color, 28);
          ctx.restore();
        }
        // gifts in flight
        for (const g of gifts) {
          if (g.t < 0) continue;
          const u = clamp(g.t / g.dur, 0, 1), sl = SLOTS[g.slot];
          const [tx, ty] = toWorld(g.s, BASKET_X + sl.x, sl.y);
          const x = lerp(g.x0, tx, u), y = lerp(g.y0, ty, u) - Math.sin(u * Math.PI) * 170 * S;
          drawGift(ctx, g.type, x, y, 15 * S * (1 + 0.5 * (1 - u)), g.color, g.rot);
        }
        for (const bu of bursts) drawBurst(ctx, bu);
        for (const c of conf) {
          ctx.save(); ctx.translate(c.x, c.y); ctx.rotate(c.rot);
          ctx.globalAlpha = Math.min(1, (c.max - c.life) * 2.5);
          const w = c.w * Math.cos(c.life * 9 + c.ph);
          ctx.fillStyle = c.c; ctx.fillRect(-w / 2, -c.h / 2, w, c.h);
          ctx.lineWidth = 2; ctx.strokeStyle = OL; ctx.strokeRect(-w / 2, -c.h / 2, w, c.h);
          ctx.restore();
        }
        fx.draw(ctx, dt);
        fl.draw(ctx, dt);
        // press cue over a player who hasn't pressed yet / for a while
        for (const s of P) {
          if (!(t < 3.5 || s.idle > 2.5)) continue;
          const [cx, cy] = toWorld(s, -8, -335);
          pressCue(ctx, cx, cy + Math.sin(t * 5 + s.i) * 6, 40 * Math.min(1.15, S), s.color, Math.sin(t * 7) > 0.4 ? 1 : 0, t * 0.8);
        }
        ctx.restore();
        // golden balloon banner
        if (goldT < 1.9) {
          const k = goldT < 0.4 ? easeOutBack(goldT / 0.4) : goldT > 1.5 ? 1 - (goldT - 1.5) / 0.4 : 1;
          ctx.save(); ctx.translate(W / 2, 215); ctx.scale(k, k);
          ctx.globalAlpha = clamp(k, 0, 1);
          star(ctx, -250, 0, 42, GOLD, 6, t * 2);
          star(ctx, 250, 0, 42, GOLD, 6, -t * 2);
          text(ctx, 'בלון זהב!', 0, 4, 92, GOLD, { lw: 13 });
          ctx.restore();
        }
      },

      press(i) {
        const s = P[i];
        if (!s) return;
        s.pt = 0; s.idle = 0;
        s.air++;
        const k = clamp(s.air / need(s), 0, 1);
        s.rv += 170 + 90 * k;
        s.tv += rand(-0.7, 0.7) * (0.4 + k);
        s.sv += 2.6;
        noise({ dur: 0.07, vol: 0.1, type: 'bandpass', f: 700 + k * 600, f2: 1800 + k * 900, q: 1.5 });
        tone({ f: 320 + k * 820, f2: 430 + k * 1050, type: 'triangle', dur: 0.08, vol: 0.13 });
        if (k > 0.6) tone({ f: 900 + k * 900, f2: 1300 + k * 1100, type: 'sine', dur: 0.05, vol: 0.06, at: 0.03 });
        if (s.air >= need(s)) pop(s);
      },
      release() {},

      bot(i, t, dt) {
        const b = B[i];
        if (!b) return false;
        if (b.pause > 0) { b.pause -= dt; return false; }
        b.ph += dt * b.hz;
        if (b.ph >= 1) {
          b.ph -= 1;
          if (--b.left <= 0) { b.left = randi(8, 26); b.pause = rand(0.25, 1.0); b.hz = rand(6, 9); }
          else if (Math.random() < 0.12) b.hz = clamp(b.hz + rand(-1, 1), 6, 9);
        }
        return b.ph < 0.5;
      },

      scores() { return P.map((s) => s.score); },
      result() {
        const total = P.reduce((a, s) => a + s.score, 0);
        const pops = P.reduce((a, s) => a + s.pops, 0);
        const k = easy ? 1 : 9 / 14;
        return { stars: starsFrom(total, Math.round(8 * n * k), Math.round(16 * n * k)), line: `פוצצתם ${pops} בלונים!` };
      },
      phone() { return { label: 'לנפח', icon: 'hands' }; },
    };
  },
};

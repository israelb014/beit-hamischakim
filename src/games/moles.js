// חפרפרות — each player guards a garden plot. A cute mole (sunglasses, hats…) pops out of the hole:
// press = your critter swings its squeaky rubber hammer, BONK! Dizzy mole, circling stars, +1.
// Golden mole = +2. Sometimes a sneaky flower or bunny pops up instead: bonking it just goes "boing" (no point,
// never a minus). With 1 player the plot has 3 holes and the critter hops to whichever hole is busy.
import { OL, W, H, TAU, rand, pick, clamp, lerp, ease, easeOutBack, rr, blob, circle, ellipse, shadow, critter, nameTag, pressCue, sky, sun, hills, grass, particles, floaters, shaker, star, shade, starsFrom, lanes } from './kit.js';

const HOLE_Y = 856;
const LAYOUT = { 1: { s: 1.28, holes: 3, gap: 565, off: -90 }, 2: { s: 1.3, holes: 1 }, 3: { s: 1.05, holes: 1 }, 4: { s: 0.98, holes: 1 } };
const UP_H = 215;                       // how far a mole rises (unit scale)
const HOLE_RX = 120, HOLE_RY = 38;
const CRIT_DX = 222, CRIT_DY = 45, CRIT_H = 290;
const REST = -0.35, BACK = -1.15;       // hammer angles (0 = straight up, + = toward the hole)
const T_WIND = 0.055, T_IMP = 0.11, T_HOLD = 0.26, T_REC = 0.48, T_READY = 0.24;
const PER_PLAYER_2 = 13, PER_PLAYER_3 = 20;  // stars: team total ≥ n × this
const ACCS = ['shades', 'cap', 'party', 'bow', 'flower', 'shades', 'cap', 'none'];
const CAP_COLS = ['#3c94dd', '#e8483b', '#3dbb7b', '#8b5cf6', '#ff8a3d'];
const DIRT = ['#8a5a35', '#a8703f', '#6b4226', '#c08a55'];

const icon = `<svg viewBox="0 0 200 200"><rect x="4" y="4" width="192" height="192" rx="34" fill="#8fd3ff"/>
<path d="M4,104 Q100,88 196,104 V162 Q196,196 162,196 H38 Q4,196 4,162 Z" fill="#7fd36b" stroke="#3b2416" stroke-width="7"/>
<g fill="#fffaf2" stroke="#3b2416" stroke-width="4"><path d="M14,104 V80 l8,-8 8,8 V104Z"/><path d="M164,104 V80 l8,-8 8,8 V104Z"/></g>
<ellipse cx="88" cy="160" rx="66" ry="24" fill="#8a5a35" stroke="#3b2416" stroke-width="7"/>
<ellipse cx="88" cy="156" rx="46" ry="14" fill="#3d2414"/>
<path d="M50,160 V96 A38,38 0 0 1 126,96 V160 Z" fill="#9b6a43" stroke="#3b2416" stroke-width="7"/>
<ellipse cx="88" cy="128" rx="24" ry="22" fill="#d9b08c"/>
<rect x="58" y="80" width="26" height="18" rx="7" fill="#2d2a30" stroke="#3b2416" stroke-width="4"/><rect x="92" y="80" width="26" height="18" rx="7" fill="#2d2a30" stroke="#3b2416" stroke-width="4"/>
<path d="M84,86 H92" stroke="#3b2416" stroke-width="4"/><path d="M62,84 l8,0" stroke="#fff" stroke-width="3" stroke-linecap="round"/>
<ellipse cx="88" cy="108" rx="10" ry="8" fill="#ff8fa3" stroke="#3b2416" stroke-width="4"/>
<rect x="83" y="116" width="10" height="9" rx="2" fill="#fff" stroke="#3b2416" stroke-width="3"/>
<path d="M48,166 Q60,158 72,166 M104,166 Q116,158 128,166" stroke="#3b2416" stroke-width="5" fill="#9b6a43"/>
<g transform="rotate(38 150 120)"><rect x="143" y="40" width="14" height="88" rx="6" fill="#c98a4b" stroke="#3b2416" stroke-width="5"/>
<rect x="114" y="18" width="72" height="40" rx="14" fill="#e8483b" stroke="#3b2416" stroke-width="6"/>
<rect x="124" y="18" width="10" height="40" fill="#fff" stroke="#3b2416" stroke-width="3"/><rect x="166" y="18" width="10" height="40" fill="#fff" stroke="#3b2416" stroke-width="3"/></g>
<path d="M58,40 l5,10 11,2 -8,8 2,11 -10,-5 -10,5 2,-11 -8,-8 11,-2 Z" fill="#ffd23f" stroke="#3b2416" stroke-width="5" stroke-linejoin="round"/>
<path d="M30,62 l3,6 7,1 -5,5 1,7 -6,-3 -6,3 1,-7 -5,-5 7,-1 Z" fill="#ffd23f" stroke="#3b2416" stroke-width="4" stroke-linejoin="round"/></svg>`;

// --- replicate critter()'s arm maths so the hammer sits exactly in the left paw ---
function pawPos(chef, x, y, h, o) {
  const id = chef % 4, sc = h / 262, t = o.time || 0;
  const sq = clamp(o.squash || 0, 0, 1);
  const sy = 1 + 0.02 * Math.sin(t * 3.2 + id) - 0.16 * sq;
  const sx = 1 - 0.012 * Math.sin(t * 3.2 + id) + 0.1 * sq;
  const arms = o.arms || 'down';
  const sw = Math.sin(t * 3 + id) * 0.05;
  const a = arms === 'up' ? 2.6 : arms === 'wave' ? 0.3 : arms === 'reach' ? 1.45 : arms === 'cheer' ? 2.3 + Math.sin(t * 12) * 0.3 : 0.32 + sw;
  const ex = 76 - Math.sin(a) * 54, ey = 172 + Math.cos(a) * 54;
  const lx = (ex - 110) * sx, ly = (ey - 252) * sy;
  const tl = o.tilt || 0, c = Math.cos(tl), s = Math.sin(tl);
  return { x: x + sc * (lx * c - ly * s), y: y + sc * (lx * s + ly * c) - (o.jump || 0) };
}

// squeaky rubber mallet; pivot at the paw, a = swing angle, q = head squash 0..1
function drawHammer(ctx, px, py, a, L, s, color, q = 0, alpha = 1) {
  ctx.save();
  ctx.globalAlpha *= alpha;
  ctx.translate(px, py); ctx.rotate(-a); ctx.scale(s, s);
  const len = L / s;
  rr(ctx, -9, -len + 20, 18, len + 4, 9); blob(ctx, '#c98a4b', 5);
  ctx.beginPath(); ctx.moveTo(-3, -len + 34); ctx.lineTo(-3, 10); ctx.lineWidth = 3; ctx.strokeStyle = 'rgba(255,255,255,.35)'; ctx.stroke();
  ctx.translate(0, -len);
  ctx.scale(1 - q * 0.28, 1 + q * 0.22);
  rr(ctx, -64, -38, 128, 76, 30); blob(ctx, color, 7);
  ctx.save(); rr(ctx, -64, -38, 128, 76, 30); ctx.clip();
  ctx.fillStyle = '#fffaf2'; ctx.fillRect(-46, -40, 15, 80); ctx.fillRect(31, -40, 15, 80);
  ctx.fillStyle = 'rgba(0,0,0,.14)'; ctx.fillRect(-70, 16, 140, 30);
  ctx.restore();
  rr(ctx, -64, -38, 128, 76, 30); ctx.lineWidth = 7; ctx.strokeStyle = OL; ctx.stroke();
  ctx.beginPath(); ctx.ellipse(-12, -22, 26, 7, 0, 0, TAU); ctx.fillStyle = 'rgba(255,255,255,.55)'; ctx.fill();
  ctx.restore();
}

function eyesNormal(ctx, fy, look, blink) {
  for (const sx of [-1, 1]) {
    const ex = sx * 28 + look * 7, ey = fy - 8;
    if (blink) { ctx.beginPath(); ctx.moveTo(ex - 11, ey); ctx.quadraticCurveTo(ex, ey + 6, ex + 11, ey); ctx.lineWidth = 5; ctx.strokeStyle = OL; ctx.lineCap = 'round'; ctx.stroke(); continue; }
    ctx.beginPath(); ctx.ellipse(ex, ey, 11, 14, 0, 0, TAU); ctx.fillStyle = OL; ctx.fill();
    ctx.beginPath(); ctx.arc(ex - 3, ey - 5, 4.5, 0, TAU); ctx.fillStyle = '#fff'; ctx.fill();
  }
}

function eyesDizzy(ctx, fy, t) {
  ctx.lineWidth = 4.5; ctx.strokeStyle = OL; ctx.lineCap = 'round';
  for (const sx of [-1, 1]) {
    const ex = sx * 28, ey = fy - 8;
    ctx.beginPath();
    for (let k = 0; k <= 26; k++) {
      const a = k * 0.55 + t * 9 * sx, r = 1 + k * 0.5;
      ctx.lineTo(ex + Math.cos(a) * r, ey + Math.sin(a) * r);
    }
    ctx.stroke();
  }
}

// a real mole (or golden one), origin = hole centre, already scaled. top = y of the head top.
function drawMoleBody(ctx, m, top, t) {
  const gold = m.kind === 'gold';
  const body = gold ? '#ffc21a' : '#9b6a43', belly = gold ? '#fff0a0' : '#d9b08c', dark = gold ? '#e09a00' : '#7a4f30';
  ctx.beginPath(); ctx.moveTo(-76, 70); ctx.lineTo(-76, top + 76); ctx.arc(0, top + 76, 76, Math.PI, 0); ctx.lineTo(76, 70); ctx.closePath();
  blob(ctx, body, 7);
  ctx.beginPath(); ctx.ellipse(0, top + 128, 50, 48, 0, 0, TAU); ctx.fillStyle = belly; ctx.fill();
  ctx.beginPath(); ctx.ellipse(-30, top + 26, 22, 9, -0.5, 0, TAU); ctx.fillStyle = 'rgba(255,255,255,.35)'; ctx.fill();
  // ears
  for (const sx of [-1, 1]) { ctx.beginPath(); ctx.arc(sx * 60, top + 30, 14, 0, TAU); blob(ctx, dark, 5); }
  const fy = top + 64;
  const dizzy = m.phase === 'hit';
  // blush + whiskers
  ctx.fillStyle = 'rgba(255,110,140,.5)';
  for (const sx of [-1, 1]) { ctx.beginPath(); ctx.ellipse(sx * 50, fy + 14, 13, 8, 0, 0, TAU); ctx.fill(); }
  ctx.lineWidth = 3; ctx.strokeStyle = 'rgba(59,36,22,.7)'; ctx.lineCap = 'round';
  for (const sx of [-1, 1]) for (let k = -1; k <= 1; k++) { ctx.beginPath(); ctx.moveTo(sx * 30, fy + 18 + k * 6); ctx.lineTo(sx * 66, fy + 14 + k * 11); ctx.stroke(); }
  // eyes
  if (dizzy) eyesDizzy(ctx, fy, t);
  else if (m.acc !== 'shades') eyesNormal(ctx, fy, m.phase === 'peek' ? Math.sin(m.t * 9) : 0, Math.sin(t * 1.4 + m.seed * 5) > 0.985);
  // mouth
  if (dizzy) {
    ctx.beginPath(); ctx.ellipse(0, fy + 36, 15, 12, 0, 0, TAU); blob(ctx, '#7a2a2a', 4);
    ctx.beginPath(); ctx.ellipse(6, fy + 46 + Math.sin(t * 10) * 2, 9, 11, 0.3, 0, TAU); blob(ctx, '#ff7a90', 3.5);
  } else {
    ctx.beginPath(); rr(ctx, -10, fy + 26, 20, 16, 4); blob(ctx, '#fff', 3.5);
    ctx.beginPath(); ctx.moveTo(0, fy + 27); ctx.lineTo(0, fy + 40); ctx.lineWidth = 2.5; ctx.strokeStyle = OL; ctx.stroke();
    ctx.beginPath(); ctx.moveTo(-18, fy + 22); ctx.quadraticCurveTo(-9, fy + 31, 0, fy + 24); ctx.quadraticCurveTo(9, fy + 31, 18, fy + 22);
    ctx.lineWidth = 4; ctx.strokeStyle = OL; ctx.stroke();
  }
  ctx.beginPath(); ctx.ellipse(0, fy + 14, 17, 12, 0, 0, TAU); blob(ctx, '#ff8fa3', 4.5);
  ctx.beginPath(); ctx.ellipse(-5, fy + 10, 6, 3, 0, 0, TAU); ctx.fillStyle = 'rgba(255,255,255,.7)'; ctx.fill();
  // accessories
  const acc = gold ? 'crown' : m.acc;
  if (acc === 'shades' && !dizzy) {
    for (const sx of [-1, 1]) { rr(ctx, sx * 29 - 23, fy - 24, 46, 30, 11); blob(ctx, '#2d2a30', 5); }
    ctx.beginPath(); ctx.moveTo(-8, fy - 14); ctx.lineTo(8, fy - 14); ctx.lineWidth = 5; ctx.strokeStyle = OL; ctx.stroke();
    ctx.lineWidth = 4; ctx.strokeStyle = 'rgba(255,255,255,.7)'; ctx.lineCap = 'round';
    for (const sx of [-1, 1]) { ctx.beginPath(); ctx.moveTo(sx * 29 - 14, fy - 16); ctx.lineTo(sx * 29 - 4, fy - 16); ctx.stroke(); }
  } else if (acc === 'shades' && dizzy) {
    ctx.save(); ctx.translate(34, top + 4); ctx.rotate(0.5);
    for (const sx of [-1, 1]) { rr(ctx, sx * 26 - 20, -12, 40, 24, 9); blob(ctx, '#2d2a30', 4); }
    ctx.restore();
  } else if (acc === 'cap') {
    const c = CAP_COLS[m.seed * 97 % CAP_COLS.length | 0];
    ctx.beginPath(); ctx.moveTo(-64, top + 34); ctx.quadraticCurveTo(-60, top - 18, 0, top - 18); ctx.quadraticCurveTo(60, top - 18, 64, top + 34); ctx.closePath(); blob(ctx, c, 6);
    ctx.beginPath(); ctx.ellipse(-62, top + 34, 50, 13, -0.08, 0, TAU); blob(ctx, shade(c, -0.25), 6);
    circle(ctx, 0, top - 18, 8, shade(c, 0.3), 4);
    ctx.beginPath(); ctx.ellipse(-22, top + 4, 16, 7, -0.4, 0, TAU); ctx.fillStyle = 'rgba(255,255,255,.45)'; ctx.fill();
  } else if (acc === 'party') {
    ctx.save(); ctx.translate(14, top + 6); ctx.rotate(0.22);
    ctx.beginPath(); ctx.moveTo(-36, 0); ctx.lineTo(0, -96); ctx.lineTo(36, 0); ctx.closePath(); blob(ctx, '#8b5cf6', 6);
    ctx.save(); ctx.beginPath(); ctx.moveTo(-36, 0); ctx.lineTo(0, -96); ctx.lineTo(36, 0); ctx.closePath(); ctx.clip();
    ctx.fillStyle = '#ffd23f'; for (let k = 0; k < 4; k++) { ctx.beginPath(); ctx.rect(-40, -20 - k * 26, 80, 10); ctx.fill(); }
    ctx.restore();
    ctx.beginPath(); ctx.moveTo(-36, 0); ctx.lineTo(0, -96); ctx.lineTo(36, 0); ctx.closePath(); ctx.lineWidth = 6; ctx.strokeStyle = OL; ctx.stroke();
    circle(ctx, 0, -98, 13, '#ff7eb6', 5);
    ctx.restore();
  } else if (acc === 'bow') {
    ctx.save(); ctx.translate(36, top + 14); ctx.rotate(0.3);
    for (const sx of [-1, 1]) { ctx.beginPath(); ctx.moveTo(0, 0); ctx.quadraticCurveTo(sx * 34, -30, sx * 38, 0); ctx.quadraticCurveTo(sx * 34, 30, 0, 0); blob(ctx, '#ff7eb6', 5); }
    circle(ctx, 0, 0, 10, '#ff4f9a', 4);
    ctx.restore();
  } else if (acc === 'flower') {
    ctx.save(); ctx.translate(-40, top + 16);
    for (let k = 0; k < 5; k++) { const a = k * TAU / 5 + 0.3; circle(ctx, Math.cos(a) * 15, Math.sin(a) * 15, 11, '#fff', 3.5); }
    circle(ctx, 0, 0, 10, '#ffd23f', 3.5);
    ctx.restore();
  } else if (acc === 'crown') {
    ctx.save(); ctx.translate(0, top + 8);
    ctx.beginPath(); ctx.moveTo(-42, 0); ctx.lineTo(-48, -50); ctx.lineTo(-22, -26); ctx.lineTo(0, -62); ctx.lineTo(22, -26); ctx.lineTo(48, -50); ctx.lineTo(42, 0); ctx.closePath(); blob(ctx, '#ffd23f', 6);
    circle(ctx, 0, -14, 8, '#e8483b', 3.5); circle(ctx, -26, -12, 6, '#3c94dd', 3); circle(ctx, 26, -12, 6, '#3dbb7b', 3);
    ctx.restore();
  }
}

// the sneaky ones: a smiling sunflower or a bunny
function drawFake(ctx, m, top, t) {
  const wob = m.wob * Math.sin(m.t * 26) * Math.exp(-m.t * 3) * 0.35;
  ctx.save(); ctx.rotate(wob + Math.sin(t * 2.4 + m.seed * 9) * 0.04);
  if (m.kind === 'flower') {
    ctx.beginPath(); ctx.moveTo(0, 60); ctx.quadraticCurveTo(10, top + 120, 0, top + 70); ctx.lineWidth = 22; ctx.strokeStyle = OL; ctx.lineCap = 'round'; ctx.stroke();
    ctx.lineWidth = 13; ctx.strokeStyle = '#3dbb7b'; ctx.stroke();
    for (const sx of [-1, 1]) { ctx.beginPath(); ctx.ellipse(sx * 36, top + 150, 34, 15, sx * -0.5, 0, TAU); blob(ctx, '#5fcf6b', 5); }
    const cy = top + 66, spin = m.phase === 'boing' ? m.t * 8 : 0;
    for (let k = 0; k < 10; k++) {
      const a = k * TAU / 10 + spin;
      ctx.beginPath(); ctx.ellipse(Math.cos(a) * 52, cy + Math.sin(a) * 52, 30, 17, a, 0, TAU); blob(ctx, k % 2 ? '#ffd23f' : '#ffbf1f', 5);
    }
    circle(ctx, 0, cy, 42, '#a8642c', 6);
    ctx.fillStyle = 'rgba(255,110,140,.55)';
    for (const sx of [-1, 1]) { ctx.beginPath(); ctx.ellipse(sx * 24, cy + 10, 9, 6, 0, 0, TAU); ctx.fill(); }
    ctx.lineWidth = 4.5; ctx.strokeStyle = OL; ctx.lineCap = 'round';
    for (const sx of [-1, 1]) { ctx.beginPath(); ctx.arc(sx * 14, cy - 6, 7, Math.PI * 1.1, Math.PI * 1.9); ctx.stroke(); }
    ctx.beginPath(); ctx.arc(0, cy + 6, 15, 0.2, Math.PI - 0.2); ctx.stroke();
  } else { // bunny
    const hy = top + 112;
    for (const sx of [-1, 1]) {
      ctx.save(); ctx.translate(sx * 24, hy - 46); ctx.rotate(sx * (0.18 + Math.sin(t * 5 + sx) * 0.05));
      ctx.beginPath(); ctx.ellipse(0, -42, 20, 50, 0, 0, TAU); blob(ctx, '#fffaf2', 6);
      ctx.beginPath(); ctx.ellipse(0, -38, 9, 36, 0, 0, TAU); ctx.fillStyle = '#ffb3c6'; ctx.fill();
      ctx.restore();
    }
    ctx.beginPath(); ctx.moveTo(-62, 70); ctx.lineTo(-62, hy); ctx.arc(0, hy, 62, Math.PI, 0); ctx.lineTo(62, 70); ctx.closePath(); blob(ctx, '#fffaf2', 7);
    ctx.fillStyle = 'rgba(255,110,140,.45)';
    for (const sx of [-1, 1]) { ctx.beginPath(); ctx.ellipse(sx * 40, hy + 16, 12, 8, 0, 0, TAU); ctx.fill(); }
    const wink = m.phase === 'boing';
    for (const sx of [-1, 1]) {
      const ex = sx * 22, ey = hy - 4;
      if (wink && sx > 0) { ctx.beginPath(); ctx.moveTo(ex - 9, ey); ctx.lineTo(ex + 9, ey); ctx.lineWidth = 5; ctx.strokeStyle = OL; ctx.lineCap = 'round'; ctx.stroke(); continue; }
      ctx.beginPath(); ctx.ellipse(ex, ey, 9, 12, 0, 0, TAU); ctx.fillStyle = OL; ctx.fill();
      ctx.beginPath(); ctx.arc(ex - 3, ey - 4, 3.5, 0, TAU); ctx.fillStyle = '#fff'; ctx.fill();
    }
    ctx.beginPath(); ctx.moveTo(-8, hy + 10); ctx.lineTo(8, hy + 10); ctx.lineTo(0, hy + 18); ctx.closePath(); blob(ctx, '#ff8fa3', 3.5);
    ctx.beginPath(); rr(ctx, -9, hy + 24, 18, 15, 3); blob(ctx, '#fff', 3);
    ctx.beginPath(); ctx.moveTo(0, hy + 18); ctx.lineTo(0, hy + 24); ctx.lineWidth = 3; ctx.strokeStyle = OL; ctx.stroke();
    if (wink) { ctx.beginPath(); ctx.ellipse(10, hy + 44, 7, 9, 0.2, 0, TAU); blob(ctx, '#ff7a90', 3); }
  }
  ctx.restore();
}

// soft puffy cloud (local: kit's cloud() shows notches where its arcs overlap)
function puff(ctx, x, y, s) {
  const P = [[0, 0, 48], [52, -30, 58], [112, -12, 50], [150, 14, 36], [70, 14, 44], [-36, 16, 32]];
  ctx.save(); ctx.translate(x, y); ctx.scale(s, s);
  ctx.lineWidth = 12; ctx.strokeStyle = 'rgba(59,36,22,.16)';
  for (const [cx, cy, r] of P) { ctx.beginPath(); ctx.arc(cx, cy, r, 0, TAU); ctx.stroke(); }
  ctx.fillStyle = '#fff';
  for (const [cx, cy, r] of P) { ctx.beginPath(); ctx.arc(cx, cy, r, 0, TAU); ctx.fill(); }
  ctx.fillStyle = 'rgba(143,211,255,.22)';
  ctx.beginPath(); ctx.ellipse(60, 34, 100, 14, 0, 0, TAU); ctx.fill();
  ctx.restore();
}

function drawButterfly(ctx, b, t) {
  const x = b.x, y = b.y + Math.sin(t * 2 + b.ph) * 26;
  const flap = 0.25 + 0.75 * Math.abs(Math.sin(t * 13 + b.ph));
  ctx.save(); ctx.translate(x, y); ctx.rotate(Math.sin(t * 1.3 + b.ph) * 0.25 + (b.vx < 0 ? -0.2 : 0.2)); ctx.scale(b.s, b.s);
  for (const sx of [-1, 1]) {
    ctx.save(); ctx.scale(sx * flap, 1);
    ctx.beginPath(); ctx.ellipse(16, -10, 18, 14, -0.4, 0, TAU); blob(ctx, b.c, 4);
    ctx.beginPath(); ctx.ellipse(12, 10, 11, 9, 0.4, 0, TAU); blob(ctx, b.c2, 4);
    ctx.beginPath(); ctx.arc(17, -11, 5, 0, TAU); ctx.fillStyle = 'rgba(255,255,255,.75)'; ctx.fill();
    ctx.restore();
  }
  ctx.beginPath(); ctx.ellipse(0, 0, 4.5, 15, 0, 0, TAU); blob(ctx, '#3b2416', 0);
  ctx.beginPath(); ctx.moveTo(-2, -13); ctx.quadraticCurveTo(-8, -26, -12, -26); ctx.moveTo(2, -13); ctx.quadraticCurveTo(8, -26, 12, -26);
  ctx.lineWidth = 2.5; ctx.strokeStyle = OL; ctx.stroke();
  ctx.restore();
}

function tulip(ctx, x, y, c, s = 1) {
  ctx.save(); ctx.translate(x, y); ctx.scale(s, s);
  ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(0, -46); ctx.lineWidth = 9; ctx.strokeStyle = OL; ctx.stroke(); ctx.lineWidth = 5; ctx.strokeStyle = '#3dbb7b'; ctx.stroke();
  ctx.beginPath(); ctx.ellipse(-10, -16, 12, 6, -0.6, 0, TAU); blob(ctx, '#5fcf6b', 3);
  ctx.beginPath(); ctx.moveTo(-15, -58); ctx.lineTo(-15, -76); ctx.lineTo(-7, -66); ctx.lineTo(0, -78); ctx.lineTo(7, -66); ctx.lineTo(15, -76); ctx.lineTo(15, -58); ctx.quadraticCurveTo(15, -42, 0, -42); ctx.quadraticCurveTo(-15, -42, -15, -58); ctx.closePath(); blob(ctx, c, 4);
  ctx.restore();
}

function daisy(ctx, x, y, c, s = 1) {
  ctx.save(); ctx.translate(x, y); ctx.scale(s, s);
  ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(0, -34); ctx.lineWidth = 8; ctx.strokeStyle = OL; ctx.stroke(); ctx.lineWidth = 4; ctx.strokeStyle = '#3dbb7b'; ctx.stroke();
  for (let k = 0; k < 6; k++) { const a = k * TAU / 6; circle(ctx, Math.cos(a) * 12, -40 + Math.sin(a) * 12, 9, c, 3); }
  circle(ctx, 0, -40, 8, '#ffd23f', 3);
  ctx.restore();
}

export default {
  id: 'moles',
  title: 'חפרפרות',
  desc: 'חפרפרת קופצת? לוחצים ומכים!',
  color: '#3dbb7b',
  how: 'מכים בחפרפרת – לא בפרח ולא בארנב!',
  duration: 75,
  music: 'sunny',
  icon,
  create(api) {
    const n = api.players.length;
    const L0 = LAYOUT[Math.min(4, Math.max(1, n))];
    const s = L0.s, CH = CRIT_H * s;
    const easy = api.easy !== false;
    const centres = n === 1 ? [W / 2] : lanes(n, 40);
    const plotW = n === 1 ? 1840 : (W - 80) / n;
    const fx = particles(), fl = floaters(), sh = shaker();
    let clock = 0, lastT = null;

    // hammer geometry: aim the strike pose at the head of a fully-risen mole
    const impPose = () => ({ arms: 'up', jump: 46 * s, tilt: -0.12, squash: 0, time: 0 });
    const P0 = pawPos(0, 0, 0, CH, impPose());
    const tgx = -CRIT_DX * s, tgy = -CRIT_DY * s - UP_H * s - 46 * s;   // relative to the critter's feet
    const HL = Math.hypot(tgx - P0.x, tgy - P0.y);
    const A_HIT = Math.atan2(-(tgx - P0.x), -(tgy - P0.y));
    const A_WHIFF = Math.atan2(-(tgx - P0.x), -(-CRIT_DY * s - 30 * s - P0.y)) + 0.1;

    const plots = api.players.map((pl, i) => {
      const c = centres[i];
      const holes = n === 1 ? [-1, 0, 1].map((k) => c + L0.off + k * L0.gap) : [c - 100 * s];
      return {
        i, pl, c, holes, hole: holes.length === 1 ? 0 : 1,
        critX: holes[holes.length === 1 ? 0 : 1] + CRIT_DX * s, hop: 0,
        mole: null, next: rand(0.5, 1.1) + i * 0.15, lastKind: 'mole', lastHole: -1,
        swing: null, cheer: 0, oops: 0, score: 0, botFire: 0, flash: 0, sinceReal: 0,
      };
    });

    const clouds = Array.from({ length: 4 }, (_, k) => ({ x: k * 520 + rand(0, 200), y: rand(170, 300), s: rand(0.7, 1.05), v: rand(10, 22) }));
    const flies = Array.from({ length: n === 1 ? 4 : 5 }, (_, k) => ({ x: rand(0, W), y: rand(170, 470), vx: (Math.random() < 0.5 ? -1 : 1) * rand(50, 95), ph: rand(0, TAU), s: rand(0.9, 1.3), c: pick(['#ff7eb6', '#ffd23f', '#8b5cf6', '#3c94dd', '#ff8a3d']), c2: pick(['#fff', '#ffe27a', '#ffb3c6']) }));

    // ---------- static garden backdrop (cached) ----------
    let bg = null;
    function paintBg(g) {
      sky(g, '#7fcbff', '#dff5ff');
      hills(g, 470, '#bfe8a4', 34, 820, 90);
      hills(g, 520, '#9adb84', 24, 560, 380);
      // bushes behind the fence
      for (let x = -40; x < W + 80; x += 230) {
        const y = 520 + Math.sin(x * 0.7) * 6;
        g.beginPath(); g.arc(x, y, 62, Math.PI, 0); g.arc(x + 80, y - 10, 70, Math.PI, 0); g.arc(x + 150, y, 54, Math.PI, 0); g.closePath(); blob(g, '#5cbf5a', 6);
      }
      // picket fence
      g.save();
      const fy = 588;
      for (const ry of [fy - 82, fy - 36]) { rr(g, -10, ry, W + 20, 18, 6); blob(g, '#f4e9d8', 5); }
      for (let x = 14; x < W; x += 58) {
        g.beginPath(); g.moveTo(x, fy); g.lineTo(x, fy - 104); g.lineTo(x + 18, fy - 124); g.lineTo(x + 36, fy - 104); g.lineTo(x + 36, fy); g.closePath(); blob(g, '#fffaf2', 5);
      }
      g.restore();
      grass(g, 586, '#86d870', '#5fb352');
      // flowers along the fence
      const cols = ['#ff7eb6', '#e8483b', '#ffd23f', '#8b5cf6', '#ff8a3d', '#fff'];
      for (let k = 0, x = 26; x < W; k++, x += 68 + (k * 37 % 40)) {
        if (k % 3 === 0) daisy(g, x, 612 + (k % 2) * 8, cols[k % cols.length], 0.95);
        else tulip(g, x, 616 + (k % 2) * 6, cols[(k * 5) % cols.length], 0.85);
      }
      // front lawn stripes
      g.fillStyle = 'rgba(255,255,255,.07)';
      for (let y = 660; y < H; y += 80) g.fillRect(0, y, W, 40);
      // plots
      for (const p of plots) {
        const x0 = p.c - plotW / 2 + 14, w = plotW - 28, y0 = HOLE_Y - 160 * s, h = 1056 - y0;
        if (n > 1) {
          rr(g, x0, y0, w, h, 40); g.fillStyle = 'rgba(60,110,40,.16)'; g.fill();
          g.setLineDash([26, 18]); g.lineWidth = 8; g.strokeStyle = shade(p.pl.color, 0.15); g.lineCap = 'round'; g.stroke(); g.setLineDash([]);
        }
        // little garden decorations (avoid the hole + critter zone)
        const dec = n === 1 ? [x0 + 70, x0 + w - 90] : [x0 + 46];
        const dy = Math.min(1030, HOLE_Y + 130 * s);
        if (n < 4) { // a cabbage in the far corner
          const cx = n === 1 ? W / 2 + 80 : x0 + w - 60;
          ellipse(g, cx, dy - 14, 40, 30, '#8fdc6a', 5);
          for (const k of [-1, 1]) { g.beginPath(); g.ellipse(cx + k * 20, dy - 18, 22, 26, k * 0.5, 0, TAU); blob(g, '#6cc552', 4); }
          ellipse(g, cx, dy - 22, 18, 16, '#b6ec8c', 4);
        }
        for (const dx of dec) {
          for (let k = 0; k < 3; k++) {
            g.save(); g.translate(dx + (k - 1) * 22 * s, dy); g.rotate((k - 1) * 0.35);
            g.beginPath(); g.ellipse(0, -18 * s, 8 * s, 22 * s, 0, 0, TAU); blob(g, '#4fbf5a', 4);
            g.restore();
          }
          ellipse(g, dx, dy + 6 * s, 26 * s, 10 * s, '#ff8a3d', 4);
        }
      }
      // mounds + dark holes (front lips are drawn live over the moles)
      for (const p of plots) for (const hx of p.holes) {
        shadow(g, hx, HOLE_Y + 30 * s, (HOLE_RX + 60) * s, 26 * s, 0.15);
        ellipse(g, hx, HOLE_Y + 6 * s, (HOLE_RX + 46) * s, (HOLE_RY + 30) * s, '#9a6a3f', 7);
        g.beginPath(); g.ellipse(hx - 30 * s, HOLE_Y - 30 * s, 44 * s, 9 * s, -0.1, 0, TAU); g.fillStyle = 'rgba(255,255,255,.18)'; g.fill();
        for (let k = 0; k < 6; k++) { const a = k * 1.1 + hx; circle(g, hx + Math.cos(a) * (HOLE_RX + 22) * s, HOLE_Y + 6 * s + Math.sin(a) * (HOLE_RY + 16) * s, 6 * s, '#7a4f30', 0); }
        ellipse(g, hx, HOLE_Y, HOLE_RX * s, HOLE_RY * s, '#3d2414', 7);
        g.beginPath(); g.ellipse(hx, HOLE_Y + 8 * s, (HOLE_RX - 16) * s, (HOLE_RY - 14) * s, 0, 0, TAU); g.fillStyle = '#24140a'; g.fill();
      }
    }
    function ensureBg() {
      if (bg !== null) return bg;
      try {
        const cv = document.createElement('canvas'); cv.width = W; cv.height = H;
        paintBg(cv.getContext('2d')); bg = cv;
      } catch { bg = false; }
      return bg;
    }

    // ---------- sounds ----------
    const snd = {
      pop() { api.tone({ f: 260, f2: 640, type: 'sine', dur: 0.09, vol: 0.12 }); api.noise({ dur: 0.08, vol: 0.06, type: 'lowpass', f: 700 }); },
      peek() { api.tone({ f: 900, f2: 1200, type: 'sine', dur: 0.05, vol: 0.05 }); },
      swing() { api.noise({ dur: 0.1, vol: 0.09, type: 'bandpass', f: 700, f2: 2400, q: 1.5 }); },
      bonk(gold) {
        api.tone({ f: 240, f2: 80, type: 'triangle', dur: 0.14, vol: 0.32 });
        api.noise({ dur: 0.06, vol: 0.16, type: 'lowpass', f: 1200 });
        api.tone({ f: 1250, f2: 2100, type: 'sine', dur: 0.06, vol: 0.16, at: 0.02 });
        api.tone({ f: 2100, f2: 1150, type: 'sine', dur: 0.1, vol: 0.14, at: 0.08 });
        [1760, 2093, 1760].forEach((f, k) => api.tone({ f, type: 'sine', dur: 0.06, vol: 0.06, at: 0.24 + k * 0.1 }));
        if (gold) { api.sfx.star(2); [1318, 1568, 2093].forEach((f, k) => api.tone({ f, type: 'triangle', dur: 0.14, vol: 0.12, at: 0.1 + k * 0.07 })); }
      },
      boing() {
        api.tone({ f: 110, f2: 520, type: 'sine', dur: 0.12, vol: 0.28 });
        api.tone({ f: 520, f2: 170, type: 'sine', dur: 0.18, vol: 0.22, at: 0.11 });
        api.tone({ f: 170, f2: 380, type: 'sine', dur: 0.1, vol: 0.14, at: 0.28 });
        api.tone({ f: 380, f2: 220, type: 'sine', dur: 0.12, vol: 0.1, at: 0.37 });
      },
      thud() { api.tone({ f: 150, f2: 70, type: 'triangle', dur: 0.09, vol: 0.2 }); api.noise({ dur: 0.1, vol: 0.12, type: 'lowpass', f: 500 }); },
      hide() { api.tone({ f: 620, f2: 300, type: 'sine', dur: 0.09, vol: 0.05 }); },
    };

    function spawn(p) {
      let kind = 'mole';
      const fakeP = easy ? 0.12 : 0.22;
      if (clock > 5 && p.lastKind !== 'fake' && p.sinceReal >= 2 && Math.random() < fakeP) kind = Math.random() < 0.5 ? 'flower' : 'bunny';
      else if (Math.random() < 0.11) kind = 'gold';
      const fake = kind === 'flower' || kind === 'bunny';
      p.lastKind = fake ? 'fake' : 'mole';
      p.sinceReal = fake ? 0 : p.sinceReal + 1;
      let hole = 0;
      if (p.holes.length > 1) { hole = Math.floor(Math.random() * p.holes.length); if (hole === p.lastHole && Math.random() < 0.7) hole = (hole + 1 + Math.floor(Math.random() * 2)) % p.holes.length; }
      p.lastHole = hole;
      const stay = fake ? (easy ? 1.25 : 1.0) : (easy ? rand(1.55, 2.0) : rand(0.95, 1.25)) * (kind === 'gold' ? 0.9 : 1);
      p.mole = { kind, fake, hole, acc: pick(ACCS), seed: Math.random(), up: 0, phase: !fake && kind !== 'gold' && Math.random() < 0.3 ? 'peek' : 'rise', t: 0, stay, k: 0, v: 0, wob: 0, botSeen: false, botAt: 0 };
      if (p.mole.phase === 'rise') popFx(p);
      else snd.peek();
    }

    function popFx(p) {
      const m = p.mole, hx = p.holes[m.hole];
      m.k = 0.26; m.v = 0;
      fx.burst(hx, HOLE_Y - 10 * s, DIRT, 9, 520 * s, { gravity: 1700, size: 0.55 * s });
      snd.pop();
    }

    function holeGap() { return easy ? rand(0.45, 1.15) : rand(0.3, 0.85); }

    function updateMole(p, dt) {
      const m = p.mole;
      m.t += dt;
      m.v += (-260 * m.k - 11 * m.v) * dt; m.k += m.v * dt;
      if (m.phase === 'peek') {
        m.up = m.t < 0.2 ? 0.4 * ease(m.t / 0.2) : m.t < 0.85 ? 0.4 : lerp(0.4, 0.15, ease((m.t - 0.85) / 0.15));
        if (m.t >= 1.0) { m.phase = 'rise'; m.t = 0; m.base = 0.15; popFx(p); }
      } else if (m.phase === 'rise') {
        m.up = lerp(m.base || 0, 1, easeOutBack(m.t / 0.2));
        if (m.t >= 0.2) { m.phase = 'up'; m.t = 0; m.up = 1; }
      } else if (m.phase === 'up') {
        m.up = 1;
        if (m.t >= m.stay) { m.phase = 'hide'; m.t = 0; m.from = 1; snd.hide(); }
      } else if (m.phase === 'hide') {
        m.up = (m.from ?? 1) * (1 - ease(m.t / 0.22));
        if (m.t >= 0.22) { p.mole = null; p.next = holeGap(); }
      } else if (m.phase === 'caught') {
        m.up = Math.min(1, m.up + dt * 16);   // startled: pops right up into the hammer
        if (m.t > 0.6) { m.phase = 'hide'; m.t = 0; m.from = m.up; }
      } else if (m.phase === 'hit') {
        m.up = m.t < 0.75 ? lerp(m.from, 0.78, ease(m.t / 0.2)) : 0.78 * (1 - ease((m.t - 0.75) / 0.32));
        if (m.t >= 1.07) { p.mole = null; p.next = holeGap() * 0.7; }
      } else if (m.phase === 'boing') {
        if (m.t >= 0.7) { m.phase = 'hide'; m.t = 0; m.from = m.up; }
      }
    }

    function pressable(m) { return m && (m.phase === 'peek' || m.phase === 'rise' || m.phase === 'up' || m.phase === 'hide') && m.up >= (easy ? 0.22 : 0.3); }

    function impact(p) {
      const sw = p.swing, m = p.mole, hx = p.holes[sw.hole];
      if (sw.kind === 'hit' && m) {
        const pts = m.kind === 'gold' ? 2 : 1;
        p.score += pts;
        m.phase = 'hit'; m.t = 0; m.from = m.up; m.k = -0.42; m.v = 0;
        const hy = HOLE_Y - m.up * UP_H * s;
        fx.burst(hx, hy, m.kind === 'gold' ? ['#ffd23f', '#fff', '#ffb000'] : ['#ffd23f', '#fff', p.pl.color], m.kind === 'gold' ? 22 : 12, 560 * s, { gravity: 300, size: 0.8 * s, shape: 'star' });
        fl.add('+' + pts, hx, hy - 120 * s, m.kind === 'gold' ? '#ffd23f' : shade(p.pl.color, 0.15), (m.kind === 'gold' ? 104 : 88) * s);
        sh.kick(m.kind === 'gold' ? 12 : 6);
        snd.bonk(m.kind === 'gold');
        p.cheer = 0.9; p.flash = 1;
      } else if (sw.kind === 'boing' && m) {
        m.phase = 'boing'; m.t = 0; m.wob = 1; m.k = -0.25; m.v = 0;
        snd.boing();
        p.oops = 0.9;
      } else {
        fx.burst(hx, HOLE_Y - 6 * s, DIRT, 8, 380 * s, { gravity: 1600, size: 0.5 * s });
        snd.thud();
      }
    }

    function hammerAngle(sw) {
      if (!sw) return REST;
      const t = sw.t, aT = sw.kind === 'whiff' ? A_WHIFF : A_HIT;
      if (t < T_WIND) return lerp(REST, BACK, ease(t / T_WIND));
      if (t < T_IMP) { const u = (t - T_WIND) / (T_IMP - T_WIND); return lerp(BACK, aT, u * u); }
      if (sw.kind === 'boing') {
        const tb = t - T_IMP;
        if (t < T_HOLD + 0.12) return aT - 0.9 * Math.abs(Math.sin(tb * 18)) * Math.exp(-tb * 6);
        return lerp(aT - 0.9 * Math.abs(Math.sin((T_HOLD + 0.12 - T_IMP) * 18)) * Math.exp(-(T_HOLD + 0.12 - T_IMP) * 6), REST, easeOutBack((t - T_HOLD - 0.12) / (T_REC - T_HOLD)));
      }
      if (t < T_HOLD) return aT;
      return lerp(aT, REST, easeOutBack((t - T_HOLD) / (T_REC - T_HOLD)));
    }
    const swingEnd = (sw) => T_REC + (sw.kind === 'boing' ? 0.12 : 0);

    function critterPose(p, t) {
      const sw = p.swing;
      const o = { arms: 'up', time: t, squash: 0, jump: 0, tilt: 0, headTilt: 0 };
      if (sw) {
        const u = sw.t;
        if (u < T_WIND) { o.squash = 0.75 * ease(u / T_WIND); o.tilt = 0.06 * (u / T_WIND); }
        else if (u < T_IMP) { const k = (u - T_WIND) / (T_IMP - T_WIND); o.jump = 46 * s * ease(k); o.tilt = lerp(0.06, -0.12, k); }
        else if (u < T_HOLD) { const k = (u - T_IMP) / (T_HOLD - T_IMP); o.jump = 46 * s * (1 - ease(k)); o.tilt = -0.12; o.squash = k > 0.6 ? 0.4 * (1 - k) / 0.4 : 0; }
        else { const k = clamp((u - T_HOLD) / (swingEnd(sw) - T_HOLD), 0, 1); o.tilt = -0.12 * (1 - ease(k)); }
      } else if (p.cheer > 0 && p.cheer < 0.6) {
        o.arms = 'cheer'; o.jump = Math.abs(Math.sin(p.cheer * 10)) * 18 * s;
      }
      if (p.oops > 0) { o.headTilt = Math.sin(p.oops * 14) * 0.18 * p.oops; }
      if (p.hop > 0) o.jump += Math.sin(p.hop * Math.PI) * 34 * s;
      return o;
    }

    return {
      update(dt, t) {
        dt = Math.min(dt, 0.05);
        clock += dt;
        for (const p of plots) {
          p.cheer = Math.max(0, p.cheer - dt); p.oops = Math.max(0, p.oops - dt); p.flash = Math.max(0, p.flash - dt * 3);
          if (p.swing) {
            const before = p.swing.t;
            p.swing.t += dt;
            if (before < T_IMP && p.swing.t >= T_IMP) impact(p);
            if (p.swing.t >= swingEnd(p.swing)) p.swing = null;
          }
          if (p.mole) updateMole(p, dt);
          else { p.next -= dt; if (p.next <= 0) spawn(p); }
          // critter glides to the busy hole (3-hole plot)
          if (p.holes.length > 1) {
            if (p.mole && !p.swing) p.hole = p.mole.hole;
            const tx = p.holes[p.hole] + CRIT_DX * s;
            const d = tx - p.critX;
            if (Math.abs(d) > 2) { p.critX += d * Math.min(1, dt * 14); if (Math.abs(d) > 60 && p.hop <= 0) p.hop = 1; }
            else p.critX = tx;
          }
          if (p.hop > 0) p.hop = Math.max(0, p.hop - dt * 3.2);
        }
        for (const c of clouds) { c.x -= c.v * dt; if (c.x < -260) c.x = W + 60; }
        for (const b of flies) { b.x += b.vx * dt; if (b.x < -60) { b.x = W + 50; b.y = rand(170, 470); } else if (b.x > W + 60) { b.x = -50; b.y = rand(170, 470); } }
      },

      draw(ctx, t, dt) {
        if (!ctx) return;
        dt = Math.min(0.05, dt ?? (lastT == null ? 0 : t - lastT)); lastT = t;
        ctx.save();
        sh.apply(ctx, dt);
        const b = ensureBg();
        if (b) ctx.drawImage(b, 0, 0, W, H); else paintBg(ctx);
        sun(ctx, 1730, 230, 66, t);
        for (const c of clouds) puff(ctx, c.x, c.y, c.s);
        for (const fb of flies) drawButterfly(ctx, fb, t);

        for (const p of plots) {
          const m = p.mole;
          // mole in its hole (clipped to the opening)
          if (m && m.up > 0.01) {
            const hx = p.holes[m.hole];
            ctx.save();
            ctx.translate(hx, HOLE_Y);
            ctx.scale(s, s);
            ctx.beginPath(); ctx.rect(-230, -520, 460, 520); ctx.ellipse(0, 0, HOLE_RX - 5, HOLE_RY - 5, 0, 0, TAU); ctx.clip();
            const sy = 1 + m.k, sx = 1 - m.k * 0.55;
            const wobble = m.phase === 'hit' ? Math.sin(m.t * 16) * 0.1 * Math.max(0, 1 - m.t) : 0;
            ctx.scale(sx, sy); ctx.rotate(wobble);
            const top = HOLE_RY * 0.6 - m.up * UP_H;
            if (m.fake) drawFake(ctx, m, top, t); else drawMoleBody(ctx, m, top, t);
            ctx.restore();
            // front lip of the mound
            ctx.save(); ctx.translate(hx, HOLE_Y); ctx.scale(s, s);
            ctx.beginPath(); ctx.ellipse(0, 0, HOLE_RX, HOLE_RY, 0, 0, Math.PI); ctx.ellipse(0, 6, HOLE_RX + 46, HOLE_RY + 30, 0, Math.PI, 0, true); ctx.closePath();
            ctx.fillStyle = '#9a6a3f'; ctx.fill();
            ctx.beginPath(); ctx.ellipse(0, 0, HOLE_RX, HOLE_RY, 0, 0.05, Math.PI - 0.05); ctx.lineWidth = 7; ctx.strokeStyle = OL; ctx.stroke();
            // little paws on the rim
            if (!m.fake && m.up > 0.7 && m.phase !== 'hit') {
              for (const sxp of [-1, 1]) {
                ctx.beginPath(); ctx.ellipse(sxp * 50, HOLE_RY - 4, 22, 14, 0, 0, TAU); blob(ctx, m.kind === 'gold' ? '#ffd56a' : '#f0b9a0', 5);
                ctx.lineWidth = 3; ctx.strokeStyle = OL;
                for (let k = -1; k <= 1; k++) { ctx.beginPath(); ctx.moveTo(sxp * 50 + k * 8, HOLE_RY + 2); ctx.lineTo(sxp * 50 + k * 8, HOLE_RY + 9); ctx.stroke(); }
              }
            }
            ctx.restore();
            // dizzy stars circling the bonked mole
            if (m.phase === 'hit' && m.t < 0.95) {
              const cy = HOLE_Y + (HOLE_RY * 0.6 - m.up * UP_H) * s * (1 + m.k) - 10 * s;
              const al = Math.min(1, (0.95 - m.t) * 5);
              ctx.save(); ctx.globalAlpha = al;
              for (let k = 0; k < 4; k++) {
                const a = m.t * 9 + k * TAU / 4;
                star(ctx, hx + Math.cos(a) * 82 * s, cy + Math.sin(a) * 22 * s, (Math.sin(a) > 0 ? 22 : 17) * s, k % 2 ? '#fff38a' : '#ffd23f', 4, a);
              }
              ctx.restore();
            }
            if (m.phase === 'boing' && m.t < 0.5) { // springy "boing" lines
              ctx.save(); ctx.globalAlpha = 1 - m.t * 2; ctx.lineWidth = 6 * s; ctx.strokeStyle = '#fff'; ctx.lineCap = 'round';
              const cy = HOLE_Y - m.up * UP_H * s;
              for (const sxp of [-1, 1]) for (let k = 0; k < 3; k++) {
                const r = (90 + k * 24 + m.t * 120) * s;
                ctx.beginPath(); ctx.arc(hx, cy, r, sxp > 0 ? -0.5 : Math.PI - 0.3, sxp > 0 ? 0.3 : Math.PI + 0.5); ctx.stroke();
              }
              ctx.restore();
            }
          } else {
            // empty hole: draw just the lip so it matches
            for (const hx of p.holes) {
              ctx.save(); ctx.translate(hx, HOLE_Y); ctx.scale(s, s);
              ctx.beginPath(); ctx.ellipse(0, 0, HOLE_RX, HOLE_RY, 0, 0, Math.PI); ctx.ellipse(0, 6, HOLE_RX + 46, HOLE_RY + 30, 0, Math.PI, 0, true); ctx.closePath();
              ctx.fillStyle = '#9a6a3f'; ctx.fill();
              ctx.beginPath(); ctx.ellipse(0, 0, HOLE_RX, HOLE_RY, 0, 0.05, Math.PI - 0.05); ctx.lineWidth = 7; ctx.strokeStyle = OL; ctx.stroke();
              ctx.restore();
            }
          }
          if (m && p.holes.length > 1) {
            // lips of the other (empty) holes
            p.holes.forEach((hx, k) => {
              if (k === m.hole) return;
              ctx.save(); ctx.translate(hx, HOLE_Y); ctx.scale(s, s);
              ctx.beginPath(); ctx.ellipse(0, 0, HOLE_RX, HOLE_RY, 0, 0, Math.PI); ctx.ellipse(0, 6, HOLE_RX + 46, HOLE_RY + 30, 0, Math.PI, 0, true); ctx.closePath();
              ctx.fillStyle = '#9a6a3f'; ctx.fill();
              ctx.beginPath(); ctx.ellipse(0, 0, HOLE_RX, HOLE_RY, 0, 0.05, Math.PI - 0.05); ctx.lineWidth = 7; ctx.strokeStyle = OL; ctx.stroke();
              ctx.restore();
            });
          }

          // critter + hammer
          const feetY = HOLE_Y + CRIT_DY * s;
          const o = critterPose(p, t);
          let a = hammerAngle(p.swing);
          if (!p.swing && o.arms === 'cheer') a = REST + Math.sin(t * 12) * 0.3;
          else if (!p.swing) a = REST + Math.sin(t * 2.4 + p.i) * 0.05;
          const pp = pawPos(p.pl.chef, p.critX, feetY, CH, o);
          const q = p.swing && p.swing.kind !== 'boing' && p.swing.t >= T_IMP ? Math.max(0, 1 - (p.swing.t - T_IMP) / 0.14) * Math.sin(Math.min(1, (p.swing.t - T_IMP) / 0.03) * Math.PI / 2) : 0;
          critter(ctx, p.pl.chef, p.critX, feetY, CH, o);
          if (p.swing && p.swing.t > T_WIND && p.swing.t < T_IMP + 0.02) { // motion smear
            const prev = hammerAngle({ ...p.swing, t: p.swing.t - 0.025 });
            drawHammer(ctx, pp.x, pp.y, lerp(prev, a, 0.3), HL, s, p.pl.color, 0, 0.25);
            drawHammer(ctx, pp.x, pp.y, lerp(prev, a, 0.65), HL, s, p.pl.color, 0, 0.4);
          }
          drawHammer(ctx, pp.x, pp.y, a, HL, s, p.pl.color, q);
          // paw on top of the handle
          circle(ctx, pp.x, pp.y, 14 * CH / 262, '#fffaf2', 4.5);

          // cue: press now!
          if (m && !m.fake && pressable(m) && m.phase !== 'peek' && !p.swing) {
            const r = 48 * s;
            pressCue(ctx, p.holes[m.hole], HOLE_Y - (UP_H * m.up + 120) * s + Math.sin(t * 6) * 6, r, p.pl.color, Math.sin(t * 9) > 0.4 ? 1 : 0, t * 1.2);
          }
          if (n > 1) nameTag(ctx, p.pl.name, p.c, 1032, p.pl.color, 30);
        }
        fx.draw(ctx, dt);
        fl.draw(ctx, dt);
        ctx.restore();
      },

      press(i) {
        const p = plots[i];
        if (!p) return;
        if (p.swing && p.swing.t < T_READY) return;
        const m = p.mole;
        let kind = 'whiff';
        if (pressable(m)) {
          kind = m.fake ? 'boing' : 'hit';
          m.phase = 'caught'; m.t = 0;
          if (p.holes.length > 1) { p.hole = m.hole; p.critX = p.holes[m.hole] + CRIT_DX * s; p.hop = 0; }
        } else {
          if (!m) p.next = Math.min(p.next + 0.3, 2.2);   // banging empty ground makes moles a bit shy
        }
        p.swing = { t: 0, kind, hole: m && kind !== 'whiff' ? m.hole : p.hole };
        p.cheer = 0;
        snd.swing();
      },
      release() {},

      bot(i) {
        const p = plots[i];
        if (!p) return false;
        if (p.botFire > 0) { p.botFire--; return true; }
        const m = p.mole;
        if (!m) return false;
        if (!m.botSeen && m.up >= 0.3) {
          m.botSeen = true;
          const skill = api.demo ? 1 : 0.92;
          if (m.fake) m.botAt = Math.random() < 0.06 ? clock + rand(0.3, 0.5) : 0;
          else m.botAt = Math.random() < skill ? clock + rand(0.25, 0.55) : 0;
        }
        if (m.botAt && clock >= m.botAt && pressable(m) && (!p.swing || p.swing.t >= T_READY)) {
          m.botAt = 0; p.botFire = 2; return true;
        }
        return false;
      },
      scores() { return plots.map((p) => p.score); },
      result() {
        const total = plots.reduce((a, p) => a + p.score, 0);
        const k = easy ? 1 : 1.2;
        const stars = starsFrom(total, Math.round(PER_PLAYER_2 * n * k), Math.round(PER_PLAYER_3 * n * k));
        return { stars, line: total === 1 ? 'בונק! הכיתם חפרפרת אחת!' : `בונק! הכיתם ${total} חפרפרות!` };
      },
      phone() { return { label: 'בונק!', icon: 'hands' }; },
    };
  },
};

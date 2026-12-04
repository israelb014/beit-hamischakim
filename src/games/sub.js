// צוללת — hold to rise, release to sink. Fly your little submarine through the reef and collect
// pearls, shells and starfish. Jellyfish and pufferfish only make you dizzy for a moment.
import { OL, W, H, HUD_H, TAU, rand, randi, pick, clamp, lerp, ease, circle, ellipse, blob, shine, face, star, shade, hills, pressCue, particles, floaters, starsFrom } from './kit.js';

const FLOOR = 990;          // sand line
const TOP = HUD_H + 22;     // highest the hull may go
const NOTES = [523, 587, 659, 784, 880, 1046, 1175, 1318, 1568, 1760];
const hash = (j) => { const s = Math.sin(j * 127.1 + 311.7) * 43758.5453; return s - Math.floor(s); };

const icon = `<svg viewBox="0 0 200 200"><circle cx="100" cy="100" r="92" fill="#3fb3e4"/>
<path d="M18.2,58 Q59,50 100,58 T181.8,58 A92,92 0 0 0 18.2,58 Z" fill="#9be4f7"/>
<path d="M60,62 L80,62 L112,160 L82,160 Z M128,62 L142,62 L160,140 L146,146 Z" fill="#fff" opacity=".18"/>
<path d="M32,162 Q66,151 100,159 T168,162 A92,92 0 0 1 32,162 Z" fill="#f4d58d"/>
<path d="M32,162 Q66,151 100,159 T168,162" fill="none" stroke="#3b2416" stroke-width="6" stroke-linecap="round"/>
<path d="M50,164 Q40,146 52,130 Q62,116 54,102" fill="none" stroke="#3b2416" stroke-width="13" stroke-linecap="round"/><path d="M50,164 Q40,146 52,130 Q62,116 54,102" fill="none" stroke="#3dbb7b" stroke-width="7" stroke-linecap="round"/>
<circle cx="170" cy="80" r="8" fill="#cfefff" stroke="#3b2416" stroke-width="4"/><circle cx="164" cy="56" r="5.5" fill="#cfefff" stroke="#3b2416" stroke-width="3.5"/>
<circle cx="34" cy="82" r="11" fill="#fff6fb" stroke="#3b2416" stroke-width="4.5"/><ellipse cx="30" cy="78" rx="4" ry="2.5" fill="#fff"/>
<g transform="translate(94 106) scale(0.96) translate(-100 -100)">

<rect x="150" y="94" width="18" height="12" fill="#9aa7b8" stroke="#3b2416" stroke-width="4"/><ellipse cx="170" cy="100" rx="7" ry="21" fill="#ffd23f" stroke="#3b2416" stroke-width="5"/>
<path d="M136,72 L154,62 L150,86 Z M136,128 L154,138 L150,114 Z" fill="#c9302a" stroke="#3b2416" stroke-width="5" stroke-linejoin="round"/>
<path d="M84,62 V42 H64" fill="none" stroke="#3b2416" stroke-width="12" stroke-linecap="round" stroke-linejoin="round"/><path d="M84,62 V42 H64" fill="none" stroke="#c8d3df" stroke-width="6" stroke-linecap="round" stroke-linejoin="round"/>
<rect x="76" y="56" width="42" height="26" rx="10" fill="#e8483b" stroke="#3b2416" stroke-width="6"/>
<ellipse cx="96" cy="102" rx="60" ry="42" fill="#e8483b" stroke="#3b2416" stroke-width="7"/>
<path d="M44,116 Q96,150 150,116" fill="none" stroke="#c9302a" stroke-width="8" stroke-linecap="round"/>
<circle cx="40" cy="108" r="6" fill="#fff3a8" stroke="#3b2416" stroke-width="3.5"/>
<circle cx="84" cy="100" r="28" fill="#ffc94a" stroke="#3b2416" stroke-width="6"/><circle cx="84" cy="100" r="20" fill="#bfeaff" stroke="#3b2416" stroke-width="4"/>
<circle cx="77.5" cy="97" r="3.5" fill="#3b2416"/><circle cx="90.5" cy="97" r="3.5" fill="#3b2416"/><path d="M78,105 Q84.5,111 91,105" fill="none" stroke="#3b2416" stroke-width="3.5" stroke-linecap="round"/>
<ellipse cx="72" cy="86" rx="7" ry="3.5" fill="#fff" opacity=".8" transform="rotate(-35 72 86)"/>
<ellipse cx="62" cy="80" rx="12" ry="5" fill="#fff" opacity=".5" transform="rotate(-25 62 80)"/></g>
<circle cx="100" cy="100" r="92" fill="none" stroke="#3b2416" stroke-width="7"/></svg>`;

// --------------------------------------------------------------------------------- art helpers
// soft glow discs are pre-rendered once (radial gradients every frame are costly on TV boxes)
const GLOWS = {};
function glow(ctx, rgb, x, y, R, a0 = 0.5) {
  const key = rgb + a0;
  let c = GLOWS[key];
  if (!c) {
    c = GLOWS[key] = document.createElement('canvas');
    c.width = c.height = 128;
    const g2 = c.getContext('2d');
    const g = g2.createRadialGradient(64, 64, 12, 64, 64, 64);
    g.addColorStop(0, `rgba(${rgb},${a0})`); g.addColorStop(1, `rgba(${rgb},0)`);
    g2.fillStyle = g; g2.fillRect(0, 0, 128, 128);
  }
  ctx.drawImage(c, x - R, y - R, R * 2, R * 2);
}
function strokeTwice(ctx, w, color) {
  ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  ctx.lineWidth = w + 8; ctx.strokeStyle = OL; ctx.stroke();
  ctx.lineWidth = w; ctx.strokeStyle = color; ctx.stroke();
}

function seaweed(ctx, x, y, h, color, clock, ph, lw = 14, outline = true) {
  for (let k = 0; k < 3; k++) {
    const ox = (k - 1) * lw * 1.1, hh = h * (k === 1 ? 1 : 0.72);
    ctx.beginPath(); ctx.moveTo(x + ox, y);
    const seg = 5;
    for (let s = 1; s <= seg; s++) {
      const u = s / seg;
      const sw = Math.sin(clock * 1.6 + ph + u * 3 + k) * 18 * u;
      ctx.lineTo(x + ox + sw + Math.sin(u * 7 + k) * 8, y - hh * u);
    }
    if (outline) strokeTwice(ctx, lw, color);
    else { ctx.lineCap = 'round'; ctx.lineJoin = 'round'; ctx.lineWidth = lw; ctx.strokeStyle = color; ctx.stroke(); }
  }
}

function coral(ctx, x, y, h, color, seed, outline = true) {
  const lw = h * 0.13;
  const branch = (bx, by, ang, len, depth) => {
    const ex = bx + Math.sin(ang) * len, ey = by - Math.cos(ang) * len;
    ctx.moveTo(bx, by); ctx.lineTo(ex, ey);
    if (depth > 0) {
      branch(ex, ey, ang - 0.5 - hash(seed + depth) * 0.3, len * 0.66, depth - 1);
      branch(ex, ey, ang + 0.45 + hash(seed + depth * 3) * 0.3, len * 0.62, depth - 1);
    }
  };
  ctx.beginPath(); branch(x, y, 0, h * 0.42, 2);
  if (outline) strokeTwice(ctx, lw, color);
  else { ctx.lineCap = 'round'; ctx.lineWidth = lw; ctx.strokeStyle = color; ctx.stroke(); }
}

function rock(ctx, x, y, r, color) {
  ctx.beginPath();
  ctx.moveTo(x - r, y + 4);
  ctx.quadraticCurveTo(x - r * 1.05, y - r * 0.7, x - r * 0.3, y - r * 0.85);
  ctx.quadraticCurveTo(x + r * 0.5, y - r * 1.05, x + r * 0.95, y - r * 0.35);
  ctx.quadraticCurveTo(x + r * 1.15, y, x + r, y + 4);
  ctx.closePath(); blob(ctx, color, 6);
  ctx.beginPath(); ctx.ellipse(x - r * 0.3, y - r * 0.55, r * 0.3, r * 0.12, -0.3, 0, TAU); ctx.fillStyle = 'rgba(255,255,255,.35)'; ctx.fill();
}

function anemone(ctx, x, y, r, color, clock, ph) {
  for (let k = 0; k < 7; k++) {
    const a = -Math.PI / 2 + (k - 3) * 0.32 + Math.sin(clock * 2 + ph + k) * 0.12;
    ctx.beginPath(); ctx.moveTo(x, y - r * 0.3); ctx.lineTo(x + Math.cos(a) * r * 1.4, y - r * 0.3 + Math.sin(a) * r * 1.4);
    strokeTwice(ctx, r * 0.28, color);
  }
  ctx.beginPath(); ctx.ellipse(x, y - r * 0.2, r * 0.8, r * 0.45, 0, Math.PI, TAU); ctx.lineTo(x + r * 0.8, y + 2); ctx.lineTo(x - r * 0.8, y + 2); ctx.closePath();
  blob(ctx, shade(color, -0.2), 5);
}

function bgFish(ctx, x, y, s, dir, color, clock, ph) {
  ctx.save(); ctx.translate(x, y); ctx.scale(dir * s, s);
  const wig = Math.sin(clock * 9 + ph) * 0.35;
  ctx.beginPath(); ctx.ellipse(0, 0, 18, 10, 0, 0, TAU); ctx.moveTo(14, 0);
  ctx.lineTo(28, -9 + wig * 6); ctx.lineTo(28, 9 + wig * 6); ctx.closePath();
  ctx.fillStyle = color; ctx.fill();
  ctx.restore();
}

function drawPearl(ctx, x, y, r, clock, ph) {
  glow(ctx, '255,255,255', x, y, r * 2.1, 0.55);
  circle(ctx, x, y, r, '#fff4fa', 5);
  ctx.beginPath(); ctx.arc(x, y, r * 0.78, 0.2, Math.PI - 0.2); ctx.lineWidth = r * 0.28; ctx.strokeStyle = 'rgba(232,170,215,.55)'; ctx.stroke();
  shine(ctx, x, y, r, 0.95);
  const tw = Math.max(0, Math.sin(clock * 3 + ph));
  if (tw > 0.6) star(ctx, x + r * 0.6, y - r * 0.7, r * 0.5 * (tw - 0.6) * 2.5, '#fff', 0);
}

function drawShell(ctx, x, y, r, rot) {
  glow(ctx, '255,220,240', x, y, r * 2, 0.45);
  ctx.save(); ctx.translate(x, y); ctx.rotate(rot);
  // little hinge
  ctx.beginPath(); ctx.moveTo(-r * 0.35, r * 0.55); ctx.lineTo(-r * 0.5, r * 0.95); ctx.lineTo(r * 0.5, r * 0.95); ctx.lineTo(r * 0.35, r * 0.55); ctx.closePath();
  blob(ctx, '#ff8fb8', 4);
  // fan with scalloped edge
  ctx.beginPath(); ctx.moveTo(0, r * 0.7);
  const lobes = 5;
  for (let k = 0; k <= lobes; k++) {
    const a0 = Math.PI + 0.25 + (k / lobes) * (Math.PI - 0.5);
    const px = Math.cos(a0) * r, py = Math.sin(a0) * r + r * 0.15;
    if (k === 0) ctx.lineTo(px, py);
    else {
      const am = Math.PI + 0.25 + ((k - 0.5) / lobes) * (Math.PI - 0.5);
      ctx.quadraticCurveTo(Math.cos(am) * r * 1.22, Math.sin(am) * r * 1.22 + r * 0.15, px, py);
    }
  }
  ctx.closePath(); blob(ctx, '#ffb3cf', 5);
  ctx.strokeStyle = '#e06f9b'; ctx.lineWidth = 3.5; ctx.lineCap = 'round';
  for (let k = 1; k < lobes; k++) {
    const a = Math.PI + 0.25 + (k / lobes) * (Math.PI - 0.5);
    ctx.beginPath(); ctx.moveTo(0, r * 0.62); ctx.lineTo(Math.cos(a) * r * 0.85, Math.sin(a) * r * 0.85 + r * 0.15); ctx.stroke();
  }
  ctx.beginPath(); ctx.ellipse(-r * 0.35, -r * 0.35, r * 0.22, r * 0.1, -0.6, 0, TAU); ctx.fillStyle = 'rgba(255,255,255,.7)'; ctx.fill();
  ctx.restore();
}

function drawStarfish(ctx, x, y, r, rot) {
  glow(ctx, '255,230,160', x, y, r * 1.9, 0.5);
  ctx.save(); ctx.translate(x, y); ctx.rotate(rot);
  ctx.beginPath();
  for (let i = 0; i < 10; i++) {
    const a = -Math.PI / 2 + (i * Math.PI) / 5;
    const rr2 = i % 2 ? r * 0.5 : r;
    const px = Math.cos(a) * rr2, py = Math.sin(a) * rr2;
    if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
  }
  ctx.closePath(); ctx.lineJoin = 'round';
  ctx.fillStyle = '#ff9a3d'; ctx.fill(); ctx.lineWidth = 5; ctx.strokeStyle = OL; ctx.stroke();
  ctx.fillStyle = '#ffd08a';
  for (let i = 0; i < 5; i++) { const a = -Math.PI / 2 + (i * TAU) / 5; ctx.beginPath(); ctx.arc(Math.cos(a) * r * 0.62, Math.sin(a) * r * 0.62, r * 0.09, 0, TAU); ctx.fill(); }
  ctx.rotate(-rot);
  ctx.fillStyle = OL;
  ctx.beginPath(); ctx.arc(-r * 0.17, -r * 0.05, r * 0.08, 0, TAU); ctx.arc(r * 0.17, -r * 0.05, r * 0.08, 0, TAU); ctx.fill();
  ctx.beginPath(); ctx.arc(0, r * 0.06, r * 0.13, 0.2, Math.PI - 0.2); ctx.lineWidth = 3; ctx.stroke();
  ctx.restore();
}

function drawJelly(ctx, o, clock) {
  const pulse = Math.sin(clock * 3 + o.ph);
  const r = o.r, sq = o.squish;
  ctx.save(); ctx.translate(o.x, o.yy);
  ctx.scale(1 + pulse * 0.06 + sq * 0.25, 1 - pulse * 0.06 - sq * 0.2);
  // tentacles
  ctx.lineCap = 'round';
  for (let k = 0; k < 5; k++) {
    const tx = (k - 2) * r * 0.36;
    ctx.beginPath(); ctx.moveTo(tx, r * 0.2);
    for (let s = 1; s <= 6; s++) ctx.lineTo(tx + Math.sin(clock * 4 + o.ph + s * 0.9 + k) * 9, r * 0.2 + s * r * 0.2);
    ctx.lineWidth = 11; ctx.strokeStyle = OL; ctx.stroke();
    ctx.lineWidth = 5; ctx.strokeStyle = '#ffc4e4'; ctx.stroke();
  }
  // bell
  ctx.beginPath(); ctx.moveTo(-r, r * 0.25);
  ctx.bezierCurveTo(-r * 1.05, -r * 1.25, r * 1.05, -r * 1.25, r, r * 0.25);
  for (let k = 0; k < 4; k++) ctx.quadraticCurveTo(r - (k + 0.5) * r * 0.5, r * 0.48, r - (k + 1) * r * 0.5, r * 0.25);
  ctx.closePath();
  ctx.globalAlpha = 0.92; blob(ctx, '#ff8fcb', 6); ctx.globalAlpha = 1;
  ctx.beginPath(); ctx.ellipse(-r * 0.4, -r * 0.45, r * 0.25, r * 0.13, -0.6, 0, TAU); ctx.fillStyle = 'rgba(255,255,255,.65)'; ctx.fill();
  ctx.fillStyle = '#ffd1ea';
  ctx.beginPath(); ctx.arc(r * 0.45, -r * 0.5, r * 0.09, 0, TAU); ctx.arc(r * 0.2, -r * 0.75, r * 0.06, 0, TAU); ctx.fill();
  // face
  ctx.fillStyle = OL;
  ctx.beginPath(); ctx.arc(-r * 0.28, -r * 0.08, r * 0.1, 0, TAU); ctx.arc(r * 0.28, -r * 0.08, r * 0.1, 0, TAU); ctx.fill();
  ctx.beginPath(); ctx.arc(0, r * 0.04, r * 0.14, 0.2, Math.PI - 0.2); ctx.lineWidth = 4; ctx.strokeStyle = OL; ctx.stroke();
  ctx.fillStyle = 'rgba(255,90,150,.5)';
  ctx.beginPath(); ctx.ellipse(-r * 0.5, r * 0.06, r * 0.12, r * 0.07, 0, 0, TAU); ctx.ellipse(r * 0.5, r * 0.06, r * 0.12, r * 0.07, 0, 0, TAU); ctx.fill();
  ctx.restore();
}

function drawPuffer(ctx, o, clock) {
  const puff = 0.5 + 0.5 * Math.sin(clock * 1.8 + o.ph);
  const r = o.r * (0.82 + puff * 0.22 + o.squish * 0.3);
  ctx.save(); ctx.translate(o.x, o.yy); ctx.rotate(Math.sin(clock * 2 + o.ph) * 0.08);
  // tail (behind, on the left: it swims to the right towards the subs)
  const wig = Math.sin(clock * 10 + o.ph) * 0.25;
  ctx.beginPath(); ctx.moveTo(-r * 0.8, 0); ctx.lineTo(-r * 1.35, -r * 0.45 + wig * r); ctx.lineTo(-r * 1.35, r * 0.45 + wig * r); ctx.closePath();
  blob(ctx, '#f0a21c', 5);
  // spikes
  ctx.beginPath();
  for (let k = 0; k < 14; k++) {
    const a = (k / 14) * TAU;
    ctx.moveTo(Math.cos(a - 0.12) * r * 0.92, Math.sin(a - 0.12) * r * 0.92);
    ctx.lineTo(Math.cos(a) * r * (1.18 + puff * 0.1), Math.sin(a) * r * (1.18 + puff * 0.1));
    ctx.lineTo(Math.cos(a + 0.12) * r * 0.92, Math.sin(a + 0.12) * r * 0.92);
  }
  ctx.fillStyle = '#fff1b8'; ctx.fill(); ctx.lineWidth = 3.5; ctx.strokeStyle = OL; ctx.lineJoin = 'round'; ctx.stroke();
  circle(ctx, 0, 0, r, '#ffd23f', 6);
  ctx.beginPath(); ctx.ellipse(r * 0.05, r * 0.38, r * 0.62, r * 0.4, 0, 0, TAU); ctx.fillStyle = '#fff4c4'; ctx.fill();
  ctx.fillStyle = '#e9a72a';
  for (const [dx, dy] of [[-0.4, -0.45], [-0.05, -0.62], [-0.55, -0.05]]) { ctx.beginPath(); ctx.arc(dx * r, dy * r, r * 0.09, 0, TAU); ctx.fill(); }
  shine(ctx, 0, 0, r, 0.6);
  // fin
  ctx.beginPath(); ctx.ellipse(-r * 0.1, r * 0.15, r * 0.25, r * 0.14, 0.5 + wig, 0, TAU); blob(ctx, '#f0a21c', 4);
  // face, looking right
  circle(ctx, r * 0.42, -r * 0.2, r * 0.24, '#fff', 4);
  ctx.beginPath(); ctx.arc(r * 0.5, -r * 0.18, r * 0.11, 0, TAU); ctx.fillStyle = OL; ctx.fill();
  ctx.beginPath(); ctx.ellipse(r * 0.82, r * 0.18, r * 0.12, r * 0.1 + puff * r * 0.04, 0, 0, TAU); blob(ctx, '#ff8a6a', 4);
  ctx.restore();
}

// The submarine (faces LEFT). (0,0) = hull centre; s = scale.
function drawSub(ctx, sp, pl, clock) {
  const s = sp.S;
  ctx.save();
  ctx.translate(sp.x, sp.y + Math.sin(clock * 2.2 + sp.ph) * 4);
  const spinA = sp.dizzy > 0 ? ease(1 - sp.dizzy / sp.dizzyMax) * TAU : 0;
  const wob = sp.dizzy > 0 ? Math.sin(clock * 22) * 0.12 * (sp.dizzy / sp.dizzyMax) : 0;
  ctx.rotate(sp.rot + spinA + wob);
  const sq = sp.squash;
  ctx.scale(s * (1 + sq * 0.08), s * (1 - sq * 0.1));
  if (sp.inv > 0 && sp.dizzy <= 0) ctx.globalAlpha = 0.65 + 0.35 * Math.sin(clock * 30);
  const col = pl.color, dark = shade(col, -0.28), light = shade(col, 0.45);
  // headlight cone
  ctx.save();
  const lg = ctx.createLinearGradient(-100, 0, -330, 0);
  lg.addColorStop(0, 'rgba(255,248,200,.38)'); lg.addColorStop(1, 'rgba(255,248,200,0)');
  ctx.beginPath(); ctx.moveTo(-96, 18); ctx.lineTo(-330, -40); ctx.lineTo(-330, 110); ctx.closePath(); ctx.fillStyle = lg; ctx.fill();
  ctx.restore();
  // propeller
  ctx.beginPath(); ctx.rect(92, -9, 26, 18); blob(ctx, '#9aa7b8', 5);
  const c = Math.cos(sp.prop), sn = Math.sin(sp.prop);
  for (const sgn of [1, -1]) {
    const by = sgn * 24 * c;
    ctx.beginPath(); ctx.ellipse(124 + sgn * sn * 3, by, 9, Math.max(3, Math.abs(28 * c)), 0, 0, TAU); blob(ctx, '#ffd23f', 5);
  }
  circle(ctx, 124, 0, 9, '#e0a12a', 4);
  // tail fins
  ctx.beginPath(); ctx.moveTo(48, -52); ctx.lineTo(96, -82); ctx.quadraticCurveTo(108, -60, 98, -30); ctx.closePath(); blob(ctx, dark, 6);
  ctx.beginPath(); ctx.moveTo(48, 52); ctx.lineTo(96, 82); ctx.quadraticCurveTo(108, 60, 98, 30); ctx.closePath(); blob(ctx, dark, 6);
  // periscope + tower
  ctx.beginPath(); ctx.moveTo(26, -84); ctx.lineTo(26, -128); ctx.lineTo(0, -128);
  ctx.lineCap = 'round'; ctx.lineJoin = 'round'; ctx.lineWidth = 18; ctx.strokeStyle = OL; ctx.stroke(); ctx.lineWidth = 9; ctx.strokeStyle = '#c8d3df'; ctx.stroke();
  ctx.beginPath(); ctx.rect(-10, -136, 12, 16); blob(ctx, '#7fd0ff', 4);
  ctx.beginPath(); if (ctx.roundRect) ctx.roundRect(-18, -98, 74, 46, 16); else ctx.rect(-18, -98, 74, 46); blob(ctx, col, 7);
  ctx.beginPath(); if (ctx.roundRect) ctx.roundRect(-8, -90, 54, 8, 4); else ctx.rect(-8, -90, 54, 8); ctx.fillStyle = 'rgba(255,255,255,.4)'; ctx.fill();
  // hull
  ellipse(ctx, 0, 0, 104, 72, col, 8);
  ctx.save();
  ctx.beginPath(); ctx.ellipse(0, 0, 100, 68, 0, 0, TAU); ctx.clip();
  ctx.beginPath(); ctx.ellipse(0, 52, 120, 40, 0, 0, TAU); ctx.fillStyle = dark; ctx.fill();
  ctx.beginPath(); ctx.rect(46, -80, 14, 160); ctx.fillStyle = light; ctx.fill();
  ctx.restore();
  ctx.beginPath(); ctx.ellipse(0, 0, 104, 72, 0, 0, TAU); ctx.lineWidth = 8; ctx.strokeStyle = OL; ctx.stroke();
  ctx.beginPath(); ctx.ellipse(-42, -40, 34, 13, -0.35, 0, TAU); ctx.fillStyle = 'rgba(255,255,255,.55)'; ctx.fill();
  // rivets
  ctx.fillStyle = shade(col, -0.45);
  for (let k = 0; k < 5; k++) { ctx.beginPath(); ctx.arc(53, -46 + k * 23, 3.5, 0, TAU); ctx.fill(); }
  // lamp
  circle(ctx, -100, 18, 11, '#fff3a8', 4);
  // porthole with the player's face
  const px = -26, py = -2;
  circle(ctx, px, py, 52, '#ffc94a', 7);
  ctx.fillStyle = '#c98a1b';
  for (let k = 0; k < 8; k++) { const a = (k / 8) * TAU + 0.2; ctx.beginPath(); ctx.arc(px + Math.cos(a) * 46, py + Math.sin(a) * 46, 3.2, 0, TAU); ctx.fill(); }
  circle(ctx, px, py, 40, '#bfeaff', 5);
  ctx.save(); ctx.beginPath(); ctx.arc(px, py, 37.5, 0, TAU); ctx.clip();
  face(ctx, pl.chef, px, py + 3, 40);
  ctx.beginPath(); ctx.ellipse(px - 14, py - 20, 15, 7, -0.6, 0, TAU); ctx.fillStyle = 'rgba(255,255,255,.55)'; ctx.fill();
  ctx.restore();
  ctx.globalAlpha = 1;
  ctx.restore();
}

// --------------------------------------------------------------------------------------- game
export default {
  id: 'sub',
  title: 'צוללת',
  color: '#3c94dd',
  how: 'מחזיקים לעלות, עוזבים לצלול, אוספים פנינים!',
  duration: 75,
  music: 'sea',
  icon,
  create(api) {
    const n = api.players.length;
    const easy = api.easy !== false;
    const DUR = 75;
    const S = [1.35, 1.15, 1, 1][n - 1] || 1;
    const XS = [[1250], [1460, 1080], [1560, 1270, 980], [1620, 1350, 1080, 810]][n - 1] || [1250];
    const BASE = easy ? 255 : 330;
    const PICK = easy ? 1.2 : 1;
    const MID = (TOP + FLOOR) / 2;
    const topY = TOP + 95 * S, botY = FLOOR - 66 * S;

    const subs = api.players.map((pl, i) => ({
      x: XS[i], y: lerp(topY + 60, botY - 60, n === 1 ? 0.45 : (i % 2 ? 0.7 : 0.3)), vy: 0, hold: false, prop: 0, propSpd: 4,
      score: 0, dizzy: 0, dizzyMax: 1.2, inv: 0, rot: 0, squash: 0, combo: 0, comboT: 0, bubT: 0, ph: i * 1.7, S, first: -1, thud: 0,
    }));
    const bots = subs.map(() => ({ think: 0, hold: false, target: MID, jit: 0, tgt: null }));
    let items = [], obs = [], bubbles = [], rings = [];
    const fx = particles(), fl = floaters();
    let dist = 0, obsT = easy ? 7 : 5, speed = BASE, clock = 0, gt = 0;
    const amb = Array.from({ length: 22 }, () => ({ x: rand(0, W), y: rand(TOP, H), r: rand(4, 11), v: rand(40, 90), ph: rand(0, 6) }));
    const schools = Array.from({ length: 3 }, (_, k) => ({ x: rand(-200, W), y: rand(300, 760), n: randi(5, 9), v: rand(50, 90), ph: rand(0, 6), s: rand(0.8, 1.3), k }));

    // ------------------------------------------------------------ spawning
    function spawnPattern(x0, lo, hi, owner) {
      const kind = pick(['arc', 'arc', 'line', 'wave', 'wave', 'flat']);
      const count = randi(6, 9), gap = 104;
      const span = hi - lo;
      const yc = rand(lo + span * 0.3, hi - span * 0.3);
      const amp = Math.min(span * 0.42, rand(120, 230));
      const up = Math.random() < 0.5 ? -1 : 1;
      const y1 = rand(lo, hi), y2 = clamp(y1 + rand(-1, 1) * Math.min(span, 60 * count), lo, hi);
      const mix = Math.random();
      for (let k = 0; k < count; k++) {
        const u = count > 1 ? k / (count - 1) : 0;
        let y = yc;
        if (kind === 'arc') y = yc - up * amp * (Math.sin(u * Math.PI) - 0.5);
        else if (kind === 'line') y = lerp(y1, y2, u);
        else if (kind === 'wave') y = yc + amp * 0.6 * Math.sin(u * TAU);
        else y = yc + Math.sin(u * TAU * 1.5) * 18;
        let type = mix < 0.45 ? 'pearl' : mix < 0.75 ? 'shell' : 'mix';
        if (type === 'mix') type = k % 3 === 2 ? 'star' : 'pearl';
        if (k === count - 1 && Math.random() < 0.5) type = 'star';
        items.push({ type, owner, x: x0 - k * gap, y: clamp(y, lo, hi), yy: y, ph: rand(0, 6), rot: rand(-0.3, 0.3), born: 0 });
      }
      return count * gap;
    }
    // each player gets their own stream of patterns (in multiplayer the items glow in the owner's colour,
    // so the sub that happens to be furthest left can't eat everybody's pearls)
    function spawnFor(owner, x0) {
      const lo = topY + 10, hi = botY - 10, span = hi - lo;
      let a = lo, b = hi;
      if (n > 1) {
        const h = span * 0.5;
        const taken = items.filter((it) => it.x < 260 && it.x > -1400).map((it) => it.y);
        let bestC = lo + h / 2, bestD = -1;
        for (let k = 0; k < 8; k++) {
          const c = rand(lo + h / 2, hi - h / 2);
          let d = 1e9;
          for (const y of taken) d = Math.min(d, Math.abs(y - c));
          if (d > bestD) { bestD = d; bestC = c; }
        }
        a = bestC - h / 2; b = bestC + h / 2;
      }
      const len = spawnPattern(x0, a, b, owner);
      return len + rand(easy ? 260 : 200, easy ? 520 : 420) * (1 + 0.45 * (n - 1));
    }
    function spawnObstacle() {
      const lo = topY, hi = botY;
      for (let tries = 0; tries < 10; tries++) {
        const y = rand(lo, hi);
        const clash = items.some((it) => it.x > -520 && it.x < 260 && Math.abs(it.y - y) < 170);
        if (clash) continue;
        const jelly = Math.random() < 0.55;
        obs.push({ type: jelly ? 'jelly' : 'puffer', x: -140, y, yy: y, r: jelly ? 52 : 44, vx: jelly ? 0 : 35, ph: rand(0, 6), squish: 0 });
        return true;
      }
      return false;
    }
    const pnext = subs.map((sp, i) => (n === 1 ? spawnFor(0, 620) - 620 : i === 0 ? spawnFor(0, 560) - 560 : i === 1 ? spawnFor(1, 120) - 120 : 250 + i * 380));

    // ------------------------------------------------------------ effects
    function emitBubble(sp, big) {
      if (bubbles.length > 260) bubbles.shift();
      const s = sp.S, a = sp.rot;
      const bx = sp.x + Math.cos(a) * 130 * s, by = sp.y + Math.sin(a) * 130 * s;
      bubbles.push({ x: bx + rand(-6, 6), y: by + rand(-14, 14), vx: rand(60, 160), vy: rand(-70, -20), r: rand(5, big ? 15 : 10) * s, life: 0, max: rand(0.9, 1.6), c: api.players[subs.indexOf(sp)].color });
    }
    function collect(i, it) {
      const sp = subs[i], pl = api.players[i];
      sp.score++;
      sp.combo = sp.comboT > 0 ? sp.combo + 1 : 0; sp.comboT = 1.6;
      const note = NOTES[Math.min(sp.combo, NOTES.length - 1)];
      api.tone({ f: note, type: 'triangle', dur: 0.16, vol: 0.22 });
      api.tone({ f: note * 2, type: 'sine', dur: 0.28, vol: 0.08, at: 0.03 });
      if (it.type === 'star') api.tone({ f: note * 1.5, type: 'sine', dur: 0.2, vol: 0.08, at: 0.07 });
      const cols = it.type === 'pearl' ? ['#ffffff', '#ffe1f2', '#e8f8ff'] : it.type === 'shell' ? ['#ffb3cf', '#ffffff', '#ff8fb8'] : ['#ff9a3d', '#ffd23f', '#ffffff'];
      fx.burst(it.x, it.yy, cols, 7, 360, { gravity: -120, size: 0.55 });
      fx.sparkle(it.x, it.yy, '#fff', 3);
      if (rings.length > 30) rings.shift();
      rings.push({ x: it.x, y: it.yy, t: 0, c: pl.color });
      fl.add('+1', it.x - 20, it.yy - 40, pl.color, n > 2 ? 46 : 60);
      sp.squash = Math.max(sp.squash, 0.5);
    }
    function hit(i, o) {
      const sp = subs[i];
      sp.dizzy = sp.dizzyMax; sp.inv = sp.dizzyMax + 1.0;
      sp.vy = 260; sp.combo = 0; sp.comboT = 0;
      o.squish = 1;
      api.tone({ f: 720, f2: 200, type: 'sine', dur: 0.4, vol: 0.24 });
      api.tone({ f: 540, f2: 300, type: 'triangle', dur: 0.18, vol: 0.12, at: 0.12 });
      api.tone({ f: 540, f2: 260, type: 'triangle', dur: 0.18, vol: 0.1, at: 0.28 });
      api.noise({ dur: 0.25, vol: 0.1, type: 'bandpass', f: 900, f2: 2400, q: 2 });
      fx.burst(sp.x, sp.y, ['#ffd23f', '#fff', '#ff8fcb'], 12, 420, { gravity: 0, size: 0.6, shape: 'star' });
    }

    // ------------------------------------------------------------ background
    function drawBackground(ctx) {
      const g = ctx.createLinearGradient(0, 0, 0, H);
      g.addColorStop(0, '#86e3f7'); g.addColorStop(0.3, '#3cb7e4'); g.addColorStop(0.72, '#2183c6'); g.addColorStop(1, '#1a609f');
      ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
      // surface shimmer (mostly under the HUD)
      ctx.beginPath(); ctx.moveTo(0, 0);
      for (let x = 0; x <= W; x += 40) ctx.lineTo(x, 104 + Math.sin(x / 110 + clock * 1.6) * 7 + Math.sin(x / 47 - clock * 2.3) * 3);
      ctx.lineTo(W, 0); ctx.closePath(); ctx.fillStyle = 'rgba(220,250,255,.35)'; ctx.fill();
      ctx.lineWidth = 4; ctx.strokeStyle = 'rgba(255,255,255,.55)'; ctx.stroke();
      // light rays
      for (let k = 0; k < 7; k++) {
        const cx = k * 300 + 60 + Math.sin(clock * 0.25 + k * 1.9) * 50;
        const w = 70 + (k % 3) * 45;
        const a = 0.1 + 0.06 * Math.sin(clock * 0.6 + k * 2.3);
        const rg = ctx.createLinearGradient(0, 100, 0, 960);
        rg.addColorStop(0, `rgba(255,255,240,${a})`); rg.addColorStop(1, 'rgba(255,255,240,0)');
        ctx.beginPath(); ctx.moveTo(cx - w / 2, 100); ctx.lineTo(cx + w / 2, 100); ctx.lineTo(cx + w / 2 + 320 + w, 960); ctx.lineTo(cx - w / 2 + 300, 960); ctx.closePath();
        ctx.fillStyle = rg; ctx.fill();
      }
      // distant reef silhouettes
      hills(ctx, 800, 'rgba(40,128,190,.55)', 80, 760, -dist * 0.1, 0);
      // fish schools far away
      for (const sc of schools) {
        for (let k = 0; k < sc.n; k++) {
          const fx0 = sc.x + (k % 4) * 46 + Math.sin(k * 2.1) * 18, fy0 = sc.y + Math.floor(k / 4) * 30 + Math.sin(clock * 1.5 + k) * 6 + (k % 2) * 14;
          bgFish(ctx, fx0, fy0, sc.s, -1, 'rgba(28,92,150,.55)', clock, k + sc.ph);
        }
      }
      hills(ctx, 880, 'rgba(32,110,170,.65)', 50, 480, -dist * 0.22, 0);
      // mid layer: soft seaweed + coral silhouettes
      const par = 0.45, sp = 260, off = dist * par;
      const j0 = Math.floor((-150 - off) / sp), j1 = Math.ceil((W + 150 - off) / sp);
      for (let j = j0; j <= j1; j++) {
        const x = j * sp + off + hash(j) * 120, hv = hash(j + 91);
        if (hv < 0.5) seaweed(ctx, x, 950, 170 + hash(j + 5) * 170, 'rgba(38,140,140,.7)', clock, j, 13, false);
        else coral(ctx, x, 950, 150 + hash(j + 3) * 90, hv < 0.75 ? 'rgba(150,110,190,.55)' : 'rgba(210,110,140,.5)', j, false);
      }
    }
    function drawFloor(ctx) {
      const off = dist;
      ctx.beginPath(); ctx.moveTo(0, H + 10);
      for (let x = 0; x <= W + 40; x += 40) ctx.lineTo(x, FLOOR + Math.sin((x - off) / 260) * 12 + Math.sin((x - off) / 97) * 5);
      ctx.lineTo(W, H + 10); ctx.closePath();
      blob(ctx, '#f4d58d', 7);
      // ripples + speckles
      const sp = 120, j0 = Math.floor((-100 - off) / sp), j1 = Math.ceil((W + 100 - off) / sp);
      for (let j = j0; j <= j1; j++) {
        const x = j * sp + off;
        ctx.beginPath(); ctx.moveTo(x, FLOOR + 40 + hash(j) * 20); ctx.quadraticCurveTo(x + 30, FLOOR + 32 + hash(j) * 20, x + 60, FLOOR + 40 + hash(j) * 20);
        ctx.lineWidth = 4; ctx.strokeStyle = '#ddb56a'; ctx.lineCap = 'round'; ctx.stroke();
        ctx.fillStyle = '#e6c076';
        ctx.beginPath(); ctx.arc(x + 80, FLOOR + 62 + hash(j + 2) * 14, 4, 0, TAU); ctx.arc(x + 20, FLOOR + 74, 3, 0, TAU); ctx.fill();
      }
      // decorations standing on the sand
      const dsp = 210, d0 = Math.floor((-200 - off) / dsp), d1 = Math.ceil((W + 200 - off) / dsp);
      const CORAL = ['#ff7a8a', '#ff9a3d', '#b07cff', '#ff6fae'];
      for (let j = d0; j <= d1; j++) {
        const x = j * dsp + off + hash(j * 3) * 90;
        const gy = FLOOR + Math.sin((x - off) / 260) * 12 + Math.sin((x - off) / 97) * 5 + 8;
        const hv = hash(j * 7 + 1);
        if (hv < 0.32) seaweed(ctx, x, gy, 120 + hash(j + 11) * 110, hash(j) < 0.5 ? '#3dbb7b' : '#5fcf6a', clock, j * 1.3, 13);
        else if (hv < 0.56) coral(ctx, x, gy, 110 + hash(j + 4) * 60, CORAL[Math.floor(hash(j + 8) * 4)], j);
        else if (hv < 0.72) rock(ctx, x, gy + 4, 34 + hash(j + 2) * 26, hash(j + 6) < 0.5 ? '#9aa0c8' : '#a98fb8');
        else if (hv < 0.86) anemone(ctx, x, gy, 26 + hash(j + 9) * 10, hash(j + 1) < 0.5 ? '#ff8fcb' : '#ffb84a', clock, j);
        else {
          rock(ctx, x - 20, gy + 4, 28, '#9aa0c8');
          drawStarfish(ctx, x + 30, gy - 6, 16, 0.3);
        }
      }
    }
    function drawFront(ctx) {
      const par = 1.3, sp = 330, off = dist * par;
      const j0 = Math.floor((-150 - off) / sp), j1 = Math.ceil((W + 150 - off) / sp);
      for (let j = j0; j <= j1; j++) {
        const x = j * sp + off + hash(j + 40) * 140;
        if (hash(j + 77) < 0.45) seaweed(ctx, x, H + 20, 70 + hash(j + 3) * 40, '#2f9e5a', clock, j, 15);
      }
    }

    // ------------------------------------------------------------ instance
    return {
      update(dt, t) {
        gt = t;
        speed = BASE * (1 + 0.25 * clamp(t / DUR, 0, 1));
        const dx = speed * dt;
        dist += dx;
        for (let i = 0; i < n; i++) { pnext[i] -= dx; if (pnext[i] <= 0) pnext[i] += spawnFor(i, -60); }
        obsT -= dt;
        if (obsT <= 0) {
          const ok = spawnObstacle();
          obsT = ok ? (easy ? rand(4.5, 7) : rand(2.8, 4.5)) * (n >= 3 ? 0.85 : 1) : 0.4;
        }
        for (const it of items) { it.x += dx; it.born += dt; it.yy = it.y + Math.sin(clock * 2 + it.ph) * 7; }
        for (const o of obs) {
          o.x += dx + o.vx * dt;
          o.yy = o.y + (o.type === 'jelly' ? Math.sin(gt * 1.3 + o.ph) * 55 : Math.sin(gt * 2 + o.ph) * 18);
          o.yy = clamp(o.yy, TOP + 40, FLOOR - 70);
          o.squish = Math.max(0, o.squish - dt * 2.5);
        }
        items = items.filter((it) => it.x < W + 120);
        obs = obs.filter((o) => o.x < W + 200);
        if (items.length > 160) items.splice(0, items.length - 160);

        subs.forEach((sp, i) => {
          const holding = sp.hold;
          let acc = holding ? -1750 : 640;
          if (sp.dizzy > 0) acc = holding ? -500 : 520;
          sp.vy += acc * dt;
          sp.vy *= Math.exp(-2.3 * dt);
          sp.vy = clamp(sp.vy, -540, 430);
          sp.y += sp.vy * dt;
          if (sp.y < topY) { sp.y = topY; if (sp.vy < 0) sp.vy = -sp.vy * 0.15; }
          if (sp.y > botY) {
            if (sp.vy > 160 && sp.thud <= 0) {
              fx.burst(sp.x - 20 * S, botY + 60 * S, ['#f4d58d', '#e6c076'], 8, 260, { gravity: 500, size: 0.6 });
              api.noise({ dur: 0.15, vol: 0.1, type: 'lowpass', f: 500 }); sp.thud = 0.5;
            }
            sp.y = botY; if (sp.vy > 0) sp.vy = -sp.vy * 0.25;
          }
          sp.thud = Math.max(0, sp.thud - dt);
          const tr = clamp(-sp.vy * 0.00075, -0.34, 0.34);
          sp.rot += (tr - sp.rot) * Math.min(1, dt * 6);
          sp.propSpd += ((holding ? 34 : 7) - sp.propSpd) * Math.min(1, dt * 5);
          sp.prop += sp.propSpd * dt;
          sp.squash = Math.max(0, sp.squash - dt * 3.5);
          sp.dizzy = Math.max(0, sp.dizzy - dt);
          sp.inv = Math.max(0, sp.inv - dt);
          sp.comboT = Math.max(0, sp.comboT - dt);
          sp.bubT -= dt;
          if (sp.bubT <= 0) { emitBubble(sp, holding); sp.bubT = holding ? 0.035 : 0.16; }
          // pickups
          const rx = (104 * S + 30) * PICK, ry = (74 * S + 30) * PICK;
          for (let k = items.length - 1; k >= 0; k--) {
            const it = items[k];
            if (n > 1 && it.owner !== i) continue;
            const ex = (it.x - sp.x) / rx, ey = (it.yy - sp.y) / ry;
            if (ex * ex + ey * ey < 1) { collect(i, it); items.splice(k, 1); }
          }
          // obstacles
          if (sp.inv <= 0) {
            for (const o of obs) {
              const hx = (o.x - sp.x) / (86 * S + o.r * 0.55), hy = (o.yy - sp.y) / (58 * S + o.r * 0.55);
              if (hx * hx + hy * hy < 1) { hit(i, o); break; }
            }
          }
        });
        for (const b of bubbles) { b.life += dt; b.x += (b.vx + speed * 0.6) * dt; b.vx *= Math.exp(-2 * dt); b.vy -= 60 * dt; b.y += b.vy * dt; }
        bubbles = bubbles.filter((b) => b.life < b.max && b.y > TOP - 20);
        for (const r of rings) r.t += dt;
        rings = rings.filter((r) => r.t < 0.45);
        for (const a of amb) { a.y -= a.v * dt; a.x += speed * 0.4 * dt; if (a.y < 90 || a.x > W + 20) { a.y = H + 10; a.x = rand(-100, W); } }
        for (const sc of schools) { sc.x += (speed * 0.15 - sc.v) * dt; if (sc.x < -400) { sc.x = W + rand(100, 500); sc.y = rand(280, 760); sc.n = randi(5, 9); } }
      },

      draw(ctx, t, dt = 1 / 60) {
        clock += dt;
        drawBackground(ctx);
        // ambient bubbles
        ctx.lineWidth = 3; ctx.strokeStyle = 'rgba(230,250,255,.5)';
        for (const a of amb) { ctx.beginPath(); ctx.arc(a.x + Math.sin(clock * 2 + a.ph) * 6, a.y, a.r, 0, TAU); ctx.stroke(); }
        drawFloor(ctx);
        // collectibles
        for (const it of items) {
          if (it.x < -80) continue;
                    const r = (it.type === 'pearl' ? 23 : 30) * (easy ? 1.1 : 1);
          if (n > 1) {
            // a bubble in the owner's colour around the item
            const col = api.players[it.owner].color;
            const br = r * 1.5;
            ctx.globalAlpha = 0.85; circle(ctx, it.x, it.yy, br, col, 0); ctx.globalAlpha = 1;
            ctx.beginPath(); ctx.arc(it.x, it.yy, br, 0, TAU); ctx.lineWidth = 5; ctx.strokeStyle = OL; ctx.stroke();
            ctx.beginPath(); ctx.arc(it.x, it.yy, br - 6, Math.PI * 1.1, Math.PI * 1.45); ctx.lineWidth = 5; ctx.lineCap = 'round'; ctx.strokeStyle = 'rgba(255,255,255,.7)'; ctx.stroke();
          }
          if (it.type === 'pearl') drawPearl(ctx, it.x, it.yy, r, clock, it.ph);
          else if (it.type === 'shell') drawShell(ctx, it.x, it.yy, r, it.rot + Math.sin(clock * 2 + it.ph) * 0.15);
          else drawStarfish(ctx, it.x, it.yy, r * 1.05, clock * 0.8 + it.ph);
        }
        // obstacles
        for (const o of obs) { if (o.type === 'jelly') drawJelly(ctx, o, clock); else drawPuffer(ctx, o, clock); }
        // bubble trails
        for (const b of bubbles) {
          const k = b.life / b.max;
          ctx.globalAlpha = 0.85 * (1 - k * k);
          ctx.beginPath(); ctx.arc(b.x, b.y, b.r * (0.7 + k * 0.5), 0, TAU);
          ctx.fillStyle = 'rgba(255,255,255,.35)'; ctx.fill();
          ctx.lineWidth = 3.5; ctx.strokeStyle = b.c; ctx.stroke();
          ctx.beginPath(); ctx.arc(b.x - b.r * 0.3, b.y - b.r * 0.3, b.r * 0.22, 0, TAU); ctx.fillStyle = '#fff'; ctx.fill();
        }
        ctx.globalAlpha = 1;
        // pickup rings
        for (const r of rings) {
          const k = r.t / 0.45;
          ctx.globalAlpha = 1 - k;
          ctx.beginPath(); ctx.arc(r.x, r.y, 20 + k * 70, 0, TAU); ctx.lineWidth = 8 * (1 - k) + 2; ctx.strokeStyle = '#fff'; ctx.stroke();
          ctx.beginPath(); ctx.arc(r.x, r.y, 12 + k * 52, 0, TAU); ctx.lineWidth = 5 * (1 - k) + 1; ctx.strokeStyle = r.c; ctx.stroke();
        }
        ctx.globalAlpha = 1;
        // submarines
        subs.forEach((sp, i) => {
          drawSub(ctx, sp, api.players[i], clock);
          if (sp.dizzy > 0) {
            const k = sp.dizzy / sp.dizzyMax;
            for (let m = 0; m < 3; m++) {
              const a = clock * 6 + (m * TAU) / 3;
              star(ctx, sp.x + Math.cos(a) * 80 * S, sp.y - 120 * S + Math.sin(a) * 22 * S, 21 * S * Math.min(1, k * 3), '#ffd23f', 4, clock * 4);
            }
          }
        });
        // start cue: "hold me" button above each sub
        if (!api.demo && gt < 6) {
          subs.forEach((sp) => {
            const vis = sp.first >= 0 ? clamp(1 - (gt - sp.first - 1.2) / 0.5, 0, 1) : clamp(1 - (gt - 5.5) / 0.5, 0, 1);
            if (vis <= 0) return;
            ctx.globalAlpha = vis;
            const cx = sp.x - 235 * S, cy = Math.min(sp.y + 20, FLOOR - 60);
            pressCue(ctx, cx, cy, 46, api.players[subs.indexOf(sp)].color, sp.hold ? 1 : 0, clock);
            for (let m = 0; m < 2; m++) {
              const yy = cy - 76 - m * 30 - ((clock * 50) % 30);
              ctx.beginPath(); ctx.moveTo(cx - 24, yy + 13); ctx.lineTo(cx, yy - 8); ctx.lineTo(cx + 24, yy + 13);
              ctx.lineWidth = 14; ctx.strokeStyle = OL; ctx.lineCap = 'round'; ctx.lineJoin = 'round'; ctx.stroke();
              ctx.lineWidth = 7; ctx.strokeStyle = '#fff'; ctx.stroke();
            }
            ctx.globalAlpha = 1;
          });
        }
        drawFront(ctx);
        fx.draw(ctx, dt);
        fl.draw(ctx, dt);
      },

      press(i) {
        const sp = subs[i]; if (!sp) return;
        sp.hold = true; sp.squash = 1;
        if (sp.first < 0) sp.first = gt;
        for (let k = 0; k < 5; k++) emitBubble(sp, true);
        api.tone({ f: 240, f2: 520, type: 'sine', dur: 0.13, vol: 0.18 });
        api.noise({ dur: 0.14, vol: 0.07, type: 'bandpass', f: 1200, f2: 2600, q: 3 });
      },
      release(i) {
        const sp = subs[i]; if (!sp) return;
        sp.hold = false;
        api.tone({ f: 330, f2: 230, type: 'sine', dur: 0.09, vol: 0.07 });
      },

      bot(i, t, dt) {
        const sp = subs[i], b = bots[i];
        if (!sp) return false;
        b.think -= dt;
        if (b.think > 0) return b.hold;
        b.think = rand(0.1, 0.2);
        // now and then the little captain daydreams and just drifts
        b.dream = Math.max(0, (b.dream || 0) - b.think);
        if (b.dream > 0) return b.hold;
        if (Math.random() < 0.035) { b.dream = rand(0.5, 1.3); b.hold = Math.random() < 0.4; return b.hold; }
        // nearest reachable collectible coming towards this sub
        let best = null, bs = 1e9;
        for (const it of items) {
          if (n > 1 && it.owner !== i) continue;
          const ahead = sp.x - it.x;
          if (ahead < -30 || ahead > 720) continue;
          const tArr = Math.max(0, ahead) / speed;
          const dy = Math.abs(it.yy - sp.y);
          if (dy > 70 + 360 * tArr) continue;
          const sc = ahead + dy * 0.6;
          if (sc < bs) { bs = sc; best = it; }
        }
        if (best !== b.tgt) { b.tgt = best; b.jit = rand(-30, 30) + (Math.random() < 0.15 ? rand(-110, 110) : 0); b.careful = Math.random() < 0.8; }
        let target = best ? best.yy + b.jit : MID + Math.sin(t * 0.6 + i * 2) * 160;
        // steer clear of jellyfish / pufferfish
        for (const o of obs) {
          if (!b.careful) break;
          const ahead = sp.x - o.x;
          if (ahead < -60 || ahead > 380) continue;
          if (Math.abs(o.yy - target) < 150 || Math.abs(o.yy - sp.y) < 140) {
            target = o.yy > MID ? o.yy - 240 : o.yy + 240;
            break;
          }
        }
        target = clamp(target, topY, botY);
        const pred = sp.y + sp.vy * 0.3;
        b.hold = b.hold ? pred > target - 10 : pred > target + 10;
        return b.hold;
      },

      scores() { return subs.map((s) => s.score); },
      phone() { return { label: 'למעלה', icon: 'wave' }; },
      result() {
        const total = subs.reduce((a, s) => a + s.score, 0);
        // goals follow the number of items that float by (more players = more streams; hard = faster sea)
        const f = ([1, 1.7, 2.2, 2.65][n - 1] || 2.65) * (easy ? 1 : 1.3);
        return { stars: starsFrom(total, Math.round(58 * f), Math.round(90 * f)), line: `אספתם ${total} פנינים בים!` };
      },
      destroy() { items = []; obs = []; bubbles = []; rings = []; },
    };
  },
};

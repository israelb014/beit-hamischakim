// זוג! – attention game around a cosy table. A shared deck flips picture cards one by one into the middle;
// when the new card is the same as the previous one, slap your button! The fastest slapper takes the pair
// (+1, the cards fly to them); everyone else who slaps within a short friendly window also gets +1.
// A wrong slap is just a silly "oops" wobble – never minus points.
import { OL, W, H, TAU, rand, pick, clamp, lerp, ease, easeOutBack, rr, blob, circle, ellipse, shadow, text, critter, nameTag, pressCue, cloud, sun, particles, floaters, shaker, star, shade, starsFrom, lanes } from './kit.js';
import { CHEFS } from '../mitbach/game/data.js';
import { FUR } from '../common/chefs.js';

// ------------------------------------------------------------- layout
const EDGE = 470;                    // back edge of the table (critters sit behind it)
const CRIT_H = 360, CRIT_FEET = EDGE + 122;
const BTN_Y = 586, BTN_R = 62;
const CARD_Y = 848;
const DECK_X = 556, CUR_X = 960, PREV_X = 1366;
const CW = 300, CH = 400;            // the new card
const PW = 250, PH = 333;            // the previous card
const BADGE_X = (CUR_X + CW / 2 + PREV_X - PW / 2) / 2;
const M = 12, SC = 1.5;              // card bitmap margin + resolution
const BACK = '#8b5cf6';

// ------------------------------------------------------------- the pictures
const PICS = [
  { id: 'apple', bg: '#ffd9d3' },
  { id: 'banana', bg: '#fff2b0' },
  { id: 'grapes', bg: '#eadcff' },
  { id: 'pig', bg: '#ffdbe9' },
  { id: 'fish', bg: '#d3f5ef' },
  { id: 'turtle', bg: '#e4f5c0' },
  { id: 'whale', bg: '#d4e2ff' },
  { id: 'donut', bg: '#ffe7c9' },
  { id: 'star', bg: '#dde4f6' },
];

function line(ctx, pts, lw, color = OL) {
  ctx.beginPath(); ctx.moveTo(pts[0], pts[1]);
  for (let k = 2; k < pts.length; k += 2) ctx.lineTo(pts[k], pts[k + 1]);
  ctx.lineCap = 'round'; ctx.lineJoin = 'round'; ctx.lineWidth = lw; ctx.strokeStyle = color; ctx.stroke();
}
function dot(ctx, x, y, r, c = OL) { ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.fillStyle = c; ctx.fill(); }
function gloss(ctx, x, y, rx, ry, rot = 0, a = 0.65) { ctx.beginPath(); ctx.ellipse(x, y, rx, ry, rot, 0, TAU); ctx.fillStyle = `rgba(255,255,255,${a})`; ctx.fill(); }
function eye(ctx, x, y, r) { dot(ctx, x, y, r); dot(ctx, x - r * 0.35, y - r * 0.35, r * 0.38, '#fff'); }
function starPath(ctx, x, y, r, inner = 0.45) {
  ctx.beginPath();
  for (let k = 0; k < 10; k++) { const a = -Math.PI / 2 + (k * Math.PI) / 5; const q = k % 2 ? r * inner : r; ctx.lineTo(x + Math.cos(a) * q, y + Math.sin(a) * q); }
  ctx.closePath();
}

// every picture is drawn around (0,0) and spans roughly [-s/2, s/2]
function drawPic(ctx, pic, s) {
  const lw = Math.max(2.5, s * 0.036);
  ctx.save();
  ctx.lineJoin = 'round'; ctx.lineCap = 'round';
  const u = s;
  switch (pic) {
    case 'apple': {
      line(ctx, [0, -u * 0.26, u * 0.05, -u * 0.48], lw * 2.6); line(ctx, [0, -u * 0.26, u * 0.05, -u * 0.48], lw * 1.2, '#7a4a26');
      ctx.beginPath(); ctx.moveTo(u * 0.06, -u * 0.4); ctx.quadraticCurveTo(u * 0.22, -u * 0.58, u * 0.4, -u * 0.46); ctx.quadraticCurveTo(u * 0.24, -u * 0.3, u * 0.06, -u * 0.4); blob(ctx, '#3dbb7b', lw);
      line(ctx, [u * 0.1, -u * 0.41, u * 0.32, -u * 0.46], lw * 0.6, '#1f7e4e');
      ctx.beginPath();
      ctx.moveTo(0, -u * 0.27);
      ctx.bezierCurveTo(u * 0.24, -u * 0.44, u * 0.6, -u * 0.36, u * 0.56, u * 0.04);
      ctx.bezierCurveTo(u * 0.53, u * 0.38, u * 0.3, u * 0.56, u * 0.13, u * 0.5);
      ctx.quadraticCurveTo(0, u * 0.45, -u * 0.13, u * 0.5);
      ctx.bezierCurveTo(-u * 0.3, u * 0.56, -u * 0.53, u * 0.38, -u * 0.56, u * 0.04);
      ctx.bezierCurveTo(-u * 0.6, -u * 0.36, -u * 0.24, -u * 0.44, 0, -u * 0.27);
      blob(ctx, '#e8483b', lw);
      ctx.save(); ctx.clip();
      ctx.beginPath(); ctx.ellipse(u * 0.32, u * 0.2, u * 0.32, u * 0.42, -0.4, 0, TAU); ctx.fillStyle = 'rgba(120,10,10,.18)'; ctx.fill();
      ctx.restore();
      gloss(ctx, -u * 0.3, -u * 0.08, u * 0.07, u * 0.15, 0.35);
      gloss(ctx, -u * 0.22, -u * 0.27, u * 0.04, u * 0.04, 0);
      break;
    }
    case 'banana': {
      ctx.rotate(-0.22);
      const L = [-u * 0.56, -u * 0.2], R = [u * 0.56, -u * 0.2];
      ctx.beginPath(); ctx.moveTo(L[0], L[1]);
      ctx.quadraticCurveTo(0, u * 1.1, R[0], R[1]);
      ctx.quadraticCurveTo(u * 0.04, u * 0.42, L[0], L[1]);
      blob(ctx, '#ffd23f', lw);
      ctx.save(); ctx.clip();
      ctx.beginPath(); ctx.moveTo(-u * 0.6, -u * 0.05); ctx.quadraticCurveTo(0, u * 1.25, u * 0.6, -u * 0.05); ctx.lineTo(u * 0.6, u * 0.8); ctx.lineTo(-u * 0.6, u * 0.8); ctx.closePath();
      ctx.fillStyle = 'rgba(214,150,0,.35)'; ctx.fill();
      ctx.restore();
      ctx.beginPath(); ctx.moveTo(-u * 0.4, -u * 0.06); ctx.quadraticCurveTo(0, u * 0.66, u * 0.4, -u * 0.06); ctx.lineWidth = lw * 0.8; ctx.strokeStyle = '#fff3b0'; ctx.stroke();
      // stem + tip
      line(ctx, [R[0] - u * 0.03, R[1] + u * 0.02, R[0] + u * 0.05, R[1] - u * 0.12], lw * 3.2);
      line(ctx, [R[0] - u * 0.03, R[1] + u * 0.02, R[0] + u * 0.05, R[1] - u * 0.12], lw * 1.6, '#8a6a2a');
      dot(ctx, L[0] + u * 0.02, L[1] + u * 0.02, lw * 1.4);
      break;
    }
    case 'grapes': {
      line(ctx, [0, -u * 0.3, u * 0.06, -u * 0.5], lw * 2.6); line(ctx, [0, -u * 0.3, u * 0.06, -u * 0.5], lw * 1.2, '#7a4a26');
      ctx.beginPath(); ctx.moveTo(u * 0.04, -u * 0.38); ctx.quadraticCurveTo(u * 0.3, -u * 0.6, u * 0.46, -u * 0.38); ctx.quadraticCurveTo(u * 0.24, -u * 0.24, u * 0.04, -u * 0.38); blob(ctx, '#3dbb7b', lw);
      const r = u * 0.125;
      const rows = [[-0.36, -0.12, 0.12, 0.36], [-0.24, 0, 0.24], [-0.12, 0.12], [0]];
      rows.forEach((row, k) => row.forEach((gx) => {
        const x = gx * u, y = (-0.17 + k * 0.205) * u;
        circle(ctx, x, y, r, '#8b5cf6', lw);
        gloss(ctx, x - r * 0.35, y - r * 0.35, r * 0.28, r * 0.18, -0.6, 0.6);
      }));
      break;
    }
    case 'pig': {
      for (const d of [-1, 1]) {
        ctx.beginPath(); ctx.moveTo(d * u * 0.12, -u * 0.3); ctx.quadraticCurveTo(d * u * 0.3, -u * 0.56, d * u * 0.48, -u * 0.42); ctx.quadraticCurveTo(d * u * 0.5, -u * 0.2, d * u * 0.38, -u * 0.12); ctx.closePath(); blob(ctx, '#ff8fb3', lw);
        ctx.beginPath(); ctx.moveTo(d * u * 0.3, -u * 0.36); ctx.quadraticCurveTo(d * u * 0.46, -u * 0.4, d * u * 0.42, -u * 0.18); ctx.quadraticCurveTo(d * u * 0.4, -u * 0.3, d * u * 0.3, -u * 0.36); blob(ctx, '#e8628f', lw * 0.7);
      }
      circle(ctx, 0, u * 0.04, u * 0.42, '#ffa7c4', lw);
      for (const d of [-1, 1]) { ctx.beginPath(); ctx.ellipse(d * u * 0.26, u * 0.14, u * 0.08, u * 0.05, 0, 0, TAU); ctx.fillStyle = 'rgba(232,72,100,.35)'; ctx.fill(); }
      eye(ctx, -u * 0.15, -u * 0.08, u * 0.05); eye(ctx, u * 0.15, -u * 0.08, u * 0.05);
      ellipse(ctx, 0, u * 0.13, u * 0.17, u * 0.12, '#ff7fa8', lw);
      for (const d of [-1, 1]) { ctx.beginPath(); ctx.ellipse(d * u * 0.06, u * 0.13, u * 0.025, u * 0.045, 0, 0, TAU); ctx.fillStyle = OL; ctx.fill(); }
      ctx.beginPath(); ctx.arc(0, u * 0.24, u * 0.08, 0.25 * Math.PI, 0.75 * Math.PI); ctx.lineWidth = lw * 0.8; ctx.strokeStyle = OL; ctx.stroke();
      gloss(ctx, -u * 0.24, -u * 0.2, u * 0.08, u * 0.04, -0.6, 0.55);
      break;
    }
    case 'fish': {
      ctx.beginPath(); ctx.moveTo(u * 0.26, 0); ctx.lineTo(u * 0.58, -u * 0.27); ctx.quadraticCurveTo(u * 0.5, 0, u * 0.58, u * 0.27); ctx.closePath(); blob(ctx, '#ff6f2a', lw);
      ctx.beginPath(); ctx.moveTo(-u * 0.12, -u * 0.24); ctx.quadraticCurveTo(u * 0.05, -u * 0.48, u * 0.18, -u * 0.22); ctx.closePath(); blob(ctx, '#ff6f2a', lw);
      ctx.beginPath(); ctx.ellipse(-u * 0.06, 0, u * 0.42, u * 0.28, 0, 0, TAU); blob(ctx, '#ff9a3d', lw);
      ctx.save(); ctx.beginPath(); ctx.ellipse(-u * 0.06, 0, u * 0.42, u * 0.28, 0, 0, TAU); ctx.clip();
      for (const sx of [0.02, 0.18]) { ctx.beginPath(); ctx.moveTo(sx * u, -u * 0.3); ctx.quadraticCurveTo((sx + 0.09) * u, 0, sx * u, u * 0.3); ctx.lineWidth = u * 0.06; ctx.strokeStyle = '#fff2dc'; ctx.stroke(); ctx.lineWidth = lw * 0.6; ctx.strokeStyle = 'rgba(59,36,22,.5)'; ctx.stroke(); }
      ctx.beginPath(); ctx.ellipse(-u * 0.1, u * 0.16, u * 0.3, u * 0.1, 0, 0, TAU); ctx.fillStyle = 'rgba(255,255,255,.25)'; ctx.fill();
      ctx.restore();
      ctx.beginPath(); ctx.ellipse(-u * 0.06, 0, u * 0.42, u * 0.28, 0, 0, TAU); ctx.lineWidth = lw; ctx.strokeStyle = OL; ctx.stroke();
      circle(ctx, -u * 0.26, -u * 0.05, u * 0.08, '#fff', lw * 0.7); eye(ctx, -u * 0.28, -u * 0.05, u * 0.04);
      ctx.beginPath(); ctx.arc(-u * 0.42, u * 0.08, u * 0.05, -0.3 * Math.PI, 0.5 * Math.PI); ctx.lineWidth = lw * 0.7; ctx.strokeStyle = OL; ctx.stroke();
      circle(ctx, -u * 0.52, -u * 0.26, u * 0.045, '#e6f7ff', lw * 0.5); circle(ctx, -u * 0.44, -u * 0.4, u * 0.03, '#e6f7ff', lw * 0.45);
      break;
    }
    case 'turtle': {
      // legs, head, tail behind the shell
      for (const lx of [-0.26, 0.24]) { ctx.beginPath(); ctx.ellipse(lx * u, u * 0.2, u * 0.08, u * 0.11, 0, 0, TAU); blob(ctx, '#8fdc7a', lw); }
      ctx.beginPath(); ctx.moveTo(u * 0.38, u * 0.1); ctx.lineTo(u * 0.52, u * 0.16); ctx.lineTo(u * 0.38, u * 0.18); ctx.closePath(); blob(ctx, '#8fdc7a', lw * 0.8);
      circle(ctx, -u * 0.46, -u * 0.02, u * 0.13, '#8fdc7a', lw);
      eye(ctx, -u * 0.5, -u * 0.05, u * 0.035);
      ctx.beginPath(); ctx.arc(-u * 0.5, u * 0.02, u * 0.05, 0.15 * Math.PI, 0.7 * Math.PI); ctx.lineWidth = lw * 0.7; ctx.strokeStyle = OL; ctx.stroke();
      // shell
      ctx.beginPath(); ctx.moveTo(-u * 0.4, u * 0.12); ctx.bezierCurveTo(-u * 0.4, -u * 0.36, u * 0.4, -u * 0.36, u * 0.4, u * 0.12); ctx.closePath(); blob(ctx, '#2fae6a', lw);
      ctx.save(); ctx.clip();
      ctx.fillStyle = '#21894f'; ctx.strokeStyle = 'rgba(59,36,22,.55)'; ctx.lineWidth = lw * 0.6;
      const hx = (cx, cy, r) => { ctx.beginPath(); for (let k = 0; k < 6; k++) { const a = k * TAU / 6 + Math.PI / 6; ctx.lineTo(cx + Math.cos(a) * r, cy + Math.sin(a) * r * 0.85); } ctx.closePath(); ctx.fill(); ctx.stroke(); };
      hx(0, -u * 0.08, u * 0.12); hx(-u * 0.24, u * 0.04, u * 0.1); hx(u * 0.24, u * 0.04, u * 0.1);
      ctx.restore();
      rr(ctx, -u * 0.44, u * 0.09, u * 0.88, u * 0.09, u * 0.045); blob(ctx, '#f2d27a', lw);
      gloss(ctx, -u * 0.18, -u * 0.18, u * 0.08, u * 0.035, -0.4, 0.5);
      break;
    }
    case 'whale': {
      ctx.translate(-u * 0.05, u * 0.02); ctx.scale(0.86, 0.86);
      // water spout
      ctx.lineWidth = lw; ctx.strokeStyle = OL;
      for (const [dx, dy, r] of [[-0.3, -0.4, 0.05], [-0.18, -0.47, 0.06], [-0.06, -0.4, 0.05]]) circle(ctx, dx * u, dy * u, r * u, '#9bdcff', lw * 0.7);
      line(ctx, [-u * 0.18, -u * 0.22, -u * 0.18, -u * 0.38], lw * 2.6); line(ctx, [-u * 0.18, -u * 0.22, -u * 0.18, -u * 0.38], lw, '#9bdcff');
      // tail
      ctx.beginPath();
      ctx.moveTo(u * 0.26, u * 0.12);
      ctx.quadraticCurveTo(u * 0.44, u * 0.06, u * 0.48, -u * 0.12);
      ctx.quadraticCurveTo(u * 0.34, -u * 0.18, u * 0.3, -u * 0.32);
      ctx.quadraticCurveTo(u * 0.46, -u * 0.3, u * 0.53, -u * 0.18);
      ctx.quadraticCurveTo(u * 0.6, -u * 0.34, u * 0.74, -u * 0.32);
      ctx.quadraticCurveTo(u * 0.66, -u * 0.18, u * 0.56, -u * 0.08);
      ctx.quadraticCurveTo(u * 0.52, u * 0.16, u * 0.3, u * 0.25);
      ctx.closePath(); blob(ctx, '#3c94dd', lw);
      // body
      ctx.beginPath(); ctx.ellipse(-u * 0.12, u * 0.08, u * 0.46, u * 0.29, 0, 0, TAU); blob(ctx, '#3c94dd', lw);
      ctx.save(); ctx.beginPath(); ctx.ellipse(-u * 0.12, u * 0.08, u * 0.46, u * 0.29, 0, 0, TAU); ctx.clip();
      ctx.beginPath(); ctx.ellipse(-u * 0.18, u * 0.36, u * 0.42, u * 0.17, 0, 0, TAU); ctx.fillStyle = '#d4ecff'; ctx.fill(); ctx.lineWidth = lw * 0.7; ctx.strokeStyle = OL; ctx.stroke();
      for (const gx of [-0.38, -0.26, -0.14]) line(ctx, [gx * u, u * 0.22, (gx + 0.02) * u, u * 0.33], lw * 0.5, 'rgba(59,36,22,.45)');
      ctx.restore();
      ctx.beginPath(); ctx.ellipse(-u * 0.12, u * 0.08, u * 0.46, u * 0.29, 0, 0, TAU); ctx.lineWidth = lw; ctx.strokeStyle = OL; ctx.stroke();
      eye(ctx, -u * 0.36, -u * 0.02, u * 0.045);
      ctx.beginPath(); ctx.ellipse(-u * 0.24, u * 0.1, u * 0.12, u * 0.06, 0.6, 0, TAU); blob(ctx, '#2b7cc2', lw * 0.7);
      ctx.beginPath(); ctx.ellipse(-u * 0.42, u * 0.08, u * 0.05, u * 0.03, 0, 0, TAU); ctx.fillStyle = 'rgba(255,120,150,.5)'; ctx.fill();
      gloss(ctx, -u * 0.22, -u * 0.12, u * 0.12, u * 0.04, -0.2, 0.45);
      break;
    }
    case 'donut': {
      circle(ctx, 0, 0, u * 0.45, '#eab578', lw);
      ctx.beginPath();
      for (let k = 0; k <= 48; k++) { const a = k / 48 * TAU; const r = u * (0.37 + 0.03 * Math.sin(a * 7)); ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r); }
      ctx.closePath(); blob(ctx, '#8a4b2a', lw * 0.9);
      const sp = ['#ff7eb6', '#ffd23f', '#fff', '#3dbb7b', '#3c94dd', '#ff7eb6', '#fff', '#ffd23f', '#3dbb7b', '#3c94dd', '#fff', '#ff7eb6'];
      sp.forEach((c, k) => {
        const a = k / sp.length * TAU + 0.3, r = u * (k % 2 ? 0.22 : 0.3), x = Math.cos(a) * r, y = Math.sin(a) * r, ang = a * 2.3;
        line(ctx, [x - Math.cos(ang) * u * 0.035, y - Math.sin(ang) * u * 0.035, x + Math.cos(ang) * u * 0.035, y + Math.sin(ang) * u * 0.035], u * 0.03, c);
      });
      circle(ctx, 0, 0, u * 0.12, '#ffe7c9', lw * 0.9);
      gloss(ctx, -u * 0.2, -u * 0.24, u * 0.1, u * 0.04, -0.6, 0.45);
      break;
    }
    case 'star': {
      for (const [x, y, r] of [[-0.42, -0.4, 0.06], [0.44, -0.34, 0.05], [0.4, 0.42, 0.06], [-0.44, 0.36, 0.04]]) starPath(ctx, x * u, y * u, r * u, 0.4), blob(ctx, '#fff6c8', lw * 0.5);
      starPath(ctx, 0, u * 0.03, u * 0.52, 0.48); blob(ctx, '#ffd23f', lw * 1.1);
      for (const d of [-1, 1]) { ctx.beginPath(); ctx.arc(d * u * 0.1, u * 0.0, u * 0.045, Math.PI * 1.1, Math.PI * 1.9); ctx.lineWidth = lw * 0.8; ctx.strokeStyle = OL; ctx.stroke(); }
      ctx.beginPath(); ctx.arc(0, u * 0.08, u * 0.08, 0.15 * Math.PI, 0.85 * Math.PI); ctx.lineWidth = lw * 0.8; ctx.strokeStyle = OL; ctx.stroke();
      for (const d of [-1, 1]) { ctx.beginPath(); ctx.ellipse(d * u * 0.18, u * 0.09, u * 0.05, u * 0.03, 0, 0, TAU); ctx.fillStyle = 'rgba(255,120,90,.45)'; ctx.fill(); }
      gloss(ctx, -u * 0.12, -u * 0.22, u * 0.05, u * 0.1, 0.3, 0.55);
      break;
    }
  }
  ctx.restore();
}

function cardFace(ctx, w, h, p) {
  rr(ctx, -w / 2, -h / 2, w, h, w * 0.09); blob(ctx, '#fffaf2', 8);
  rr(ctx, -w / 2 + 16, -h / 2 + 16, w - 32, h - 32, w * 0.06); ctx.fillStyle = p.bg; ctx.fill();
  ctx.save(); ctx.clip();
  ctx.fillStyle = 'rgba(255,255,255,.38)';
  for (let y = -h / 2; y < h / 2 + 30; y += 34) for (let x = -w / 2 + ((y / 34) & 1) * 17; x < w / 2; x += 34) { ctx.beginPath(); ctx.arc(x, y, 4, 0, TAU); ctx.fill(); }
  ctx.restore();
  rr(ctx, -w / 2 + 16, -h / 2 + 16, w - 32, h - 32, w * 0.06); ctx.lineWidth = 3; ctx.strokeStyle = 'rgba(59,36,22,.3)'; ctx.stroke();
  drawPic(ctx, p.id, w * 0.8);
  ctx.save(); ctx.translate(-w / 2 + 40, -h / 2 + 42); drawPic(ctx, p.id, 40); ctx.restore();
  ctx.save(); ctx.translate(w / 2 - 40, h / 2 - 42); ctx.rotate(Math.PI); drawPic(ctx, p.id, 40); ctx.restore();
}

function cardBack(ctx, w, h) {
  rr(ctx, -w / 2, -h / 2, w, h, w * 0.09); blob(ctx, BACK, 8);
  rr(ctx, -w / 2 + 16, -h / 2 + 16, w - 32, h - 32, w * 0.06);
  ctx.save(); ctx.clip();
  ctx.fillStyle = '#a77bff'; ctx.fillRect(-w, -h, w * 2, h * 2);
  ctx.fillStyle = '#ff7eb6';
  for (let k = -14; k <= 14; k++) { ctx.beginPath(); ctx.moveTo(k * 44 - h, -h / 2 - 20); ctx.lineTo(k * 44 - h + 20, -h / 2 - 20); ctx.lineTo(k * 44 + h + 20, h / 2 + 20 + h); ctx.lineTo(k * 44 + h, h / 2 + 20 + h); ctx.closePath(); ctx.fill(); }
  ctx.fillStyle = 'rgba(255,255,255,.55)';
  for (let y = -h / 2 + 20; y < h / 2; y += 44) for (let x = -w / 2 + 20 + (((y + h) / 44) & 1) * 22; x < w / 2; x += 44) { ctx.beginPath(); ctx.arc(x, y, 4.5, 0, TAU); ctx.fill(); }
  ctx.restore();
  rr(ctx, -w / 2 + 16, -h / 2 + 16, w - 32, h - 32, w * 0.06); ctx.lineWidth = 10; ctx.strokeStyle = '#fff'; ctx.stroke();
  rr(ctx, -w / 2 + 16, -h / 2 + 16, w - 32, h - 32, w * 0.06); ctx.lineWidth = 3; ctx.strokeStyle = OL; ctx.stroke();
  circle(ctx, 0, 0, w * 0.25, '#fffaf2', 6);
  const r = w * 0.15;
  ctx.beginPath(); ctx.moveTo(0, r * 0.95);
  ctx.bezierCurveTo(-r * 1.4, 0, -r * 0.9, -r * 1.15, 0, -r * 0.45);
  ctx.bezierCurveTo(r * 0.9, -r * 1.15, r * 1.4, 0, 0, r * 0.95);
  blob(ctx, '#e8483b', 6);
  gloss(ctx, -r * 0.5, -r * 0.4, r * 0.16, r * 0.26, 0.6, 0.7);
}

// card bitmaps (built lazily): faces + back, so the 3D flip can be drawn in perspective strips
const cache = {};
function cardImg(key) {
  if (cache[key]) return cache[key];
  const c = document.createElement('canvas');
  c.width = Math.ceil((CW + M * 2) * SC); c.height = Math.ceil((CH + M * 2) * SC);
  const g = c.getContext('2d');
  g.scale(SC, SC); g.translate(M + CW / 2, M + CH / 2);
  if (key === 'back') cardBack(g, CW, CH); else cardFace(g, CW, CH, PICS.find((p) => p.id === key));
  cache[key] = c;
  return c;
}

// flat card (centre x,y; width w), optional rotation
function drawCard(ctx, key, x, y, w, rot = 0, alpha = 1) {
  const k = w / CW, img = cardImg(key);
  ctx.save(); ctx.translate(x, y); if (rot) ctx.rotate(rot);
  if (alpha < 1) ctx.globalAlpha *= alpha;
  ctx.drawImage(img, -(CW / 2 + M) * k, -(CH / 2 + M) * k, (CW + M * 2) * k, (CH + M * 2) * k);
  ctx.restore();
}

// card turning around its vertical axis in real perspective: a = 0 face up … PI face down
function drawFlipCard(ctx, faceKey, x, y, w, a, rot = 0) {
  const k = w / CW;
  const c = Math.cos(a), s = Math.sin(a);
  const img = cardImg(c >= 0 ? faceKey : 'back');
  const fw = (CW + M * 2) * k, fh = (CH + M * 2) * k, f = 1300 * k, N = 30;
  const iw = img.width / N;
  ctx.save(); ctx.translate(x, y); if (rot) ctx.rotate(rot);
  const quad = [];
  for (let q = 0; q < N; q++) {
    const u0 = -fw / 2 + (fw * q) / N, u1 = u0 + fw / N;
    const s0 = f / (f + u0 * s), s1 = f / (f + u1 * s);
    const X0 = u0 * c * s0, X1 = u1 * c * s1;
    const hs = (fh * (s0 + s1)) / 2;
    const dw = Math.abs(X1 - X0);
    if (dw < 0.25) continue;
    const src = c >= 0 ? q : N - 1 - q;
    ctx.drawImage(img, src * iw, 0, iw, img.height, Math.min(X0, X1) - 0.5, -hs / 2, dw + 1, hs);
  }
  // shading as it turns edge-on
  const sh = Math.abs(s) * 0.16;
  if (sh > 0.02) {
    const cw = CW * k / 2 - 6 * k, ch = CH * k / 2 - 6 * k;
    for (const u of [-cw, cw]) { const sc = f / (f + u * s); quad.push([u * c * sc, ch * sc]); }
    ctx.beginPath(); ctx.moveTo(quad[0][0], -quad[0][1]); ctx.lineTo(quad[1][0], -quad[1][1]); ctx.lineTo(quad[1][0], quad[1][1]); ctx.lineTo(quad[0][0], quad[0][1]); ctx.closePath();
    ctx.fillStyle = `rgba(30,20,60,${sh})`; ctx.fill();
  }
  ctx.restore();
}

function cardShadow(ctx, x, y, w, h, lift = 0, a = 0.22, fw = 1) {
  ctx.save();
  ctx.fillStyle = `rgba(40,25,10,${a * (1 - lift * 0.5)})`;
  const g = 1 + lift * 0.12, sw = w * g * Math.max(0.12, fw);
  rr(ctx, x - sw / 2 + 10 + lift * 14, y - (h / 2) * g + 14 + lift * 26, sw, h * g, Math.min(sw / 2, w * 0.1)); ctx.fill();
  ctx.restore();
}

// ------------------------------------------------------------- sounds
function sndFlip(api) { api.noise({ dur: 0.16, vol: 0.2, type: 'bandpass', f: 1200, f2: 4200, q: 1.4 }); api.tone({ f: 380, f2: 620, type: 'sine', dur: 0.12, vol: 0.08 }); }
function sndLand(api) { api.tone({ f: 720, f2: 480, type: 'triangle', dur: 0.07, vol: 0.16 }); api.noise({ dur: 0.05, vol: 0.14, type: 'highpass', f: 2600 }); }
function sndWhip(api) { api.noise({ dur: 0.07, vol: 0.12, type: 'bandpass', f: 900, f2: 2600, q: 1 }); }
function sndThump(api, big) {
  api.tone({ f: 150, f2: 52, type: 'sine', dur: 0.2, vol: big ? 0.6 : 0.45 });
  api.tone({ f: 260, f2: 120, type: 'triangle', dur: 0.07, vol: 0.3 });
  api.noise({ dur: 0.09, vol: 0.35, type: 'lowpass', f: 1100 });
}
function sndYay(api) {
  [1046, 1318, 1568, 2093].forEach((f, k) => api.tone({ f, type: 'triangle', dur: 0.22, vol: 0.24, at: k * 0.06 }));
  api.tone({ f: 2637, type: 'sine', dur: 0.5, vol: 0.12, at: 0.24 });
}
function sndToo(api) { api.tone({ f: 1318, type: 'triangle', dur: 0.15, vol: 0.2 }); api.tone({ f: 1760, type: 'sine', dur: 0.25, vol: 0.14, at: 0.07 }); }
function sndOops(api) {
  api.tone({ f: 520, f2: 300, type: 'square', dur: 0.14, vol: 0.05 });
  api.tone({ f: 330, f2: 170, type: 'triangle', dur: 0.32, vol: 0.22, at: 0.06 });
  for (let k = 0; k < 4; k++) api.tone({ f: 240 + (k % 2) * 60, type: 'sine', dur: 0.07, vol: 0.08, at: 0.12 + k * 0.06 });
}
function sndWhoosh(api) { api.noise({ dur: 0.4, vol: 0.14, type: 'bandpass', f: 500, f2: 2200, q: 1.2 }); }
function sndPile(api, k) { api.tone({ f: 660 + k * 220, f2: 900 + k * 260, type: 'sine', dur: 0.1, vol: 0.2 }); }

// ------------------------------------------------------------- scenery
function drawRoom(ctx, t) {
  // wall
  const g = ctx.createLinearGradient(0, 0, 0, EDGE);
  g.addColorStop(0, '#ffd2a1'); g.addColorStop(1, '#ffe6c4');
  ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
  ctx.fillStyle = 'rgba(255,255,255,.22)';
  for (let x = 0; x < W; x += 96) ctx.fillRect(x, 0, 44, H);
  ctx.fillStyle = 'rgba(232,120,80,.18)';
  for (let x = 70; x < W; x += 96) for (let y = 150; y < EDGE; y += 90) { ctx.beginPath(); ctx.arc(x, y + ((x / 96) & 1) * 45, 6, 0, TAU); ctx.fill(); }
  // window
  const wx = 960, wy = 130, ww = 600, wh = 270;
  rr(ctx, wx - ww / 2 - 18, wy - 18, ww + 36, wh + 36, 26); blob(ctx, '#c98a4b', 8);
  rr(ctx, wx - ww / 2, wy, ww, wh, 14);
  ctx.save(); ctx.clip();
  const sg = ctx.createLinearGradient(0, wy, 0, wy + wh); sg.addColorStop(0, '#7cc8ff'); sg.addColorStop(1, '#d4f0ff');
  ctx.fillStyle = sg; ctx.fillRect(wx - ww / 2, wy, ww, wh);
  sun(ctx, wx + 190, wy + 80, 44, t);
  cloud(ctx, wx - 300 + ((t * 18) % (ww + 260)), wy + 90, 0.7);
  cloud(ctx, wx - 120 + ((t * 11 + 300) % (ww + 260)) - 260, wy + 170, 0.55);
  ctx.fillStyle = '#7fd36b'; ctx.beginPath(); ctx.ellipse(wx - 120, wy + wh + 40, 300, 110, 0, 0, TAU); ctx.fill();
  ctx.fillStyle = '#5fbf5a'; ctx.beginPath(); ctx.ellipse(wx + 200, wy + wh + 60, 280, 110, 0, 0, TAU); ctx.fill();
  ctx.restore();
  rr(ctx, wx - ww / 2, wy, ww, wh, 14); ctx.lineWidth = 7; ctx.strokeStyle = OL; ctx.stroke();
  line(ctx, [wx, wy, wx, wy + wh], 14, OL); line(ctx, [wx, wy, wx, wy + wh], 7, '#e6b07a');
  line(ctx, [wx - ww / 2, wy + wh / 2, wx + ww / 2, wy + wh / 2], 14, OL); line(ctx, [wx - ww / 2, wy + wh / 2, wx + ww / 2, wy + wh / 2], 7, '#e6b07a');
  // curtains
  for (const d of [-1, 1]) {
    const cx = wx + d * (ww / 2 + 10);
    ctx.beginPath();
    ctx.moveTo(cx - d * 20, wy - 40);
    ctx.lineTo(cx + d * 120, wy - 40);
    ctx.quadraticCurveTo(cx + d * 100, wy + 160, cx + d * 130, wy + wh + 50);
    ctx.lineTo(cx + d * 10, wy + wh + 50);
    ctx.quadraticCurveTo(cx - d * 60, wy + 150, cx - d * 20, wy - 40);
    ctx.closePath(); blob(ctx, '#e8483b', 7);
    ctx.lineWidth = 4; ctx.strokeStyle = 'rgba(120,20,20,.35)';
    for (const f of [0.35, 0.65]) { ctx.beginPath(); ctx.moveTo(cx + d * (120 * f - 10), wy - 30); ctx.quadraticCurveTo(cx + d * (110 * f - 10), wy + 150, cx + d * (130 * f + 10), wy + wh + 40); ctx.stroke(); }
    ctx.fillStyle = 'rgba(255,255,255,.35)';
    for (let y = wy; y < wy + wh + 30; y += 46) { ctx.beginPath(); ctx.arc(cx + d * 60, y, 7, 0, TAU); ctx.fill(); }
  }
  rr(ctx, wx - ww / 2 - 150, wy - 56, ww + 300, 22, 11); blob(ctx, '#8a5a3b', 6);
  // picture frame (left) and clock (right)
  ctx.save(); ctx.translate(250, 250); ctx.rotate(-0.04);
  rr(ctx, -95, -80, 190, 160, 14); blob(ctx, '#ffd23f', 7);
  rr(ctx, -72, -58, 144, 116, 8); blob(ctx, '#bfe9ff', 5);
  ctx.save(); rr(ctx, -72, -58, 144, 116, 8); ctx.clip();
  ctx.beginPath(); ctx.moveTo(-80, 60); ctx.lineTo(-20, -10); ctx.lineTo(20, 30); ctx.lineTo(50, 0); ctx.lineTo(90, 60); ctx.closePath(); blob(ctx, '#7fd36b', 5);
  circle(ctx, 40, -30, 14, '#ffd23f', 4);
  ctx.restore(); ctx.restore();
  const cx = 1670, cy = 250;
  circle(ctx, cx, cy, 82, '#fffaf2', 8);
  circle(ctx, cx, cy, 82, 'rgba(0,0,0,0)', 0);
  ctx.beginPath(); ctx.arc(cx, cy, 82, 0, TAU); ctx.lineWidth = 14; ctx.strokeStyle = '#3dbb7b'; ctx.stroke(); ctx.lineWidth = 5; ctx.strokeStyle = OL; ctx.beginPath(); ctx.arc(cx, cy, 90, 0, TAU); ctx.stroke(); ctx.beginPath(); ctx.arc(cx, cy, 74, 0, TAU); ctx.stroke();
  for (let k = 0; k < 12; k++) { const a = (k * TAU) / 12; dot(ctx, cx + Math.cos(a) * 58, cy + Math.sin(a) * 58, k % 3 ? 4 : 7); }
  const ha = t * 0.05 - Math.PI / 2, ma = t * 0.6 - Math.PI / 2;
  line(ctx, [cx, cy, cx + Math.cos(ha) * 34, cy + Math.sin(ha) * 34], 9);
  line(ctx, [cx, cy, cx + Math.cos(ma) * 52, cy + Math.sin(ma) * 52], 6, '#e8483b');
  dot(ctx, cx, cy, 8);
  // little shelf with a plant (right) and a teapot (left)
  rr(ctx, 1530, 395, 280, 20, 8); blob(ctx, '#8a5a3b', 6);
  ctx.beginPath(); ctx.moveTo(1580, 395); ctx.lineTo(1572, 350); ctx.lineTo(1648, 350); ctx.lineTo(1640, 395); ctx.closePath(); blob(ctx, '#e8483b', 6);
  for (let k = -2; k <= 2; k++) { ctx.save(); ctx.translate(1610, 350); ctx.rotate(k * 0.38 + Math.sin(t * 1.4 + k) * 0.04); ctx.beginPath(); ctx.ellipse(0, -44, 14, 44, 0, 0, TAU); blob(ctx, '#3dbb7b', 5); ctx.restore(); }
  rr(ctx, 110, 395, 280, 20, 8); blob(ctx, '#8a5a3b', 6);
  ellipse(ctx, 300, 362, 42, 32, '#3c94dd', 6);
  line(ctx, [256, 360, 226, 338], 14); line(ctx, [256, 360, 226, 338], 7, '#3c94dd');
  ctx.beginPath(); ctx.arc(344, 362, 18, -1.2, 1.2); ctx.lineWidth = 7; ctx.strokeStyle = OL; ctx.stroke();
  circle(ctx, 300, 328, 8, '#ffd23f', 4);
  for (let k = 0; k < 3; k++) { const y = 310 - ((t * 30 + k * 22) % 66); ctx.globalAlpha = clamp((y - 244) / 30, 0, 0.6); circle(ctx, 222 + Math.sin(t * 2 + k) * 6, y, 7, '#fff', 0); ctx.globalAlpha = 1; }
  ctx.beginPath(); ctx.ellipse(170, 385, 34, 12, 0, 0, TAU); blob(ctx, '#fffaf2', 5);
  ellipse(ctx, 170, 372, 24, 12, '#ffd23f', 4);
  // hanging lamp cord
  line(ctx, [960, 0, 960, 120], 6, OL);
}

function drawTable(ctx, t) {
  // wooden top in perspective
  const L = 70, R = W - 70;
  ctx.beginPath();
  ctx.moveTo(L + 50, EDGE); ctx.lineTo(R - 50, EDGE); ctx.quadraticCurveTo(R, EDGE, R + 10, EDGE + 30);
  ctx.lineTo(W + 260, H + 20); ctx.lineTo(-260, H + 20); ctx.lineTo(L - 10, EDGE + 30); ctx.quadraticCurveTo(L, EDGE, L + 50, EDGE);
  ctx.closePath(); blob(ctx, '#c98a4b', 9);
  ctx.save(); ctx.clip();
  const vy = -1500, vx = 960;
  ctx.strokeStyle = 'rgba(110,60,25,.35)'; ctx.lineWidth = 4;
  for (let k = -8; k <= 8; k++) {
    const x0 = 960 + k * 120;
    const x1 = vx + (x0 - vx) * ((H + 30 - vy) / (EDGE - vy));
    ctx.beginPath(); ctx.moveTo(x0, EDGE); ctx.lineTo(x1, H + 30); ctx.stroke();
  }
  ctx.fillStyle = 'rgba(255,230,190,.35)'; ctx.fillRect(0, EDGE + 4, W, 10);
  // warm lamp light
  const lg = ctx.createRadialGradient(960, 720, 60, 960, 760, 900);
  lg.addColorStop(0, 'rgba(255,240,180,.42)'); lg.addColorStop(1, 'rgba(255,240,180,0)');
  ctx.fillStyle = lg; ctx.fillRect(0, EDGE, W, H - EDGE);
  ctx.restore();
  // felt play mat under the cards
  const top = 640, bot = 1066;
  ctx.beginPath();
  ctx.moveTo(392, top); ctx.lineTo(1528, top); ctx.quadraticCurveTo(1580, top, 1586, top + 46);
  ctx.lineTo(1630, bot - 40); ctx.quadraticCurveTo(1636, bot, 1590, bot);
  ctx.lineTo(330, bot); ctx.quadraticCurveTo(284, bot, 290, bot - 40);
  ctx.lineTo(334, top + 46); ctx.quadraticCurveTo(340, top, 392, top);
  ctx.closePath(); blob(ctx, '#2f9e8f', 8);
  ctx.save(); ctx.clip();
  ctx.beginPath(); ctx.ellipse(960, 760, 600, 260, 0, 0, TAU); ctx.fillStyle = 'rgba(255,255,255,.07)'; ctx.fill();
  ctx.restore();
  ctx.setLineDash([16, 12]); ctx.lineWidth = 4; ctx.strokeStyle = 'rgba(255,255,255,.45)';
  ctx.beginPath(); ctx.moveTo(400, top + 18); ctx.lineTo(1520, top + 18); ctx.lineTo(1608, bot - 20); ctx.lineTo(312, bot - 20); ctx.closePath(); ctx.stroke();
  ctx.setLineDash([]);
}

// lamp shade drawn on top of the wall/critters
function drawLamp(ctx, t, glow) {
  const sw = Math.sin(t * 0.8) * 0.02;
  ctx.save(); ctx.translate(960, 110); ctx.rotate(sw);
  ctx.beginPath(); ctx.moveTo(-70, 62); ctx.lineTo(-34, 6); ctx.lineTo(34, 6); ctx.lineTo(70, 62); ctx.closePath(); blob(ctx, '#ffd23f', 7);
  ctx.beginPath(); ctx.ellipse(0, 64, 70, 12, 0, 0, Math.PI); ctx.fillStyle = `rgba(255,250,220,${0.8 + glow * 0.2})`; ctx.fill(); ctx.lineWidth = 5; ctx.strokeStyle = OL; ctx.stroke();
  rr(ctx, -16, -6, 32, 14, 6); blob(ctx, '#8a5a3b', 5);
  ctx.restore();
}

// local confetti (fluttering paper rectangles)
function confetti() {
  let list = [];
  const COLS = ['#ffd23f', '#e8483b', '#3dbb7b', '#3c94dd', '#ff7eb6', '#8b5cf6', '#fff'];
  return {
    burst(x, y, n = 70, spread = 1) {
      for (let k = 0; k < n && list.length < 320; k++) {
        const a = -Math.PI / 2 + rand(-1.2, 1.2) * spread, v = rand(500, 1100);
        list.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, rot: rand(0, TAU), vr: rand(-12, 12), c: pick(COLS), w: rand(12, 22), h: rand(7, 12), life: 0, max: rand(1.4, 2.2), ph: rand(0, TAU) });
      }
    },
    draw(ctx, dt) {
      list = list.filter((p) => (p.life += dt) < p.max);
      for (const p of list) {
        p.vx *= Math.pow(0.25, dt); p.vy = p.vy * Math.pow(0.3, dt) + 900 * dt;
        p.x += (p.vx + Math.sin(p.life * 6 + p.ph) * 60) * dt; p.y += p.vy * dt; p.rot += p.vr * dt;
        ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.rot); ctx.scale(1, Math.cos(p.life * 9 + p.ph));
        ctx.globalAlpha = clamp((p.max - p.life) * 3, 0, 1);
        ctx.fillStyle = p.c; ctx.fillRect(-p.w / 2, -p.h / 2, p.w, p.h);
        ctx.lineWidth = 2; ctx.strokeStyle = OL; ctx.strokeRect(-p.w / 2, -p.h / 2, p.w, p.h);
        ctx.restore();
      }
    },
  };
}

// ------------------------------------------------------------- icon
const icon = `<svg viewBox="0 0 200 200"><rect x="4" y="4" width="192" height="192" rx="34" fill="#ffd9ad"/>
<path d="M4,118 H196 V162 Q196,196 162,196 H38 Q4,196 4,162 Z" fill="#c98a4b" stroke="#3b2416" stroke-width="7"/>
<path d="M20,140 H180" stroke="#8a5a3b" stroke-width="4" opacity=".5"/>
<g transform="rotate(-12 62 100)"><rect x="22" y="46" width="80" height="108" rx="11" fill="#fffaf2" stroke="#3b2416" stroke-width="7"/><rect x="31" y="55" width="62" height="90" rx="7" fill="#ffd9d3"/>
<path d="M62,86 C70,78 86,82 84,100 C83,116 72,124 66,121 Q62,119 58,121 C52,124 41,116 40,100 C38,82 54,78 62,86 Z" fill="#e8483b" stroke="#3b2416" stroke-width="5" stroke-linejoin="round"/><path d="M62,86 L64,74" stroke="#3b2416" stroke-width="5" stroke-linecap="round"/><ellipse cx="72" cy="76" rx="8" ry="4" fill="#3dbb7b" stroke="#3b2416" stroke-width="3.5" transform="rotate(-25 72 76)"/></g>
<g transform="rotate(10 138 100)"><rect x="98" y="46" width="80" height="108" rx="11" fill="#fffaf2" stroke="#3b2416" stroke-width="7"/><rect x="107" y="55" width="62" height="90" rx="7" fill="#ffd9d3"/>
<path d="M138,86 C146,78 162,82 160,100 C159,116 148,124 142,121 Q138,119 134,121 C128,124 117,116 116,100 C114,82 130,78 138,86 Z" fill="#e8483b" stroke="#3b2416" stroke-width="5" stroke-linejoin="round"/><path d="M138,86 L140,74" stroke="#3b2416" stroke-width="5" stroke-linecap="round"/><ellipse cx="148" cy="76" rx="8" ry="4" fill="#3dbb7b" stroke="#3b2416" stroke-width="3.5" transform="rotate(-25 148 76)"/></g>
<path d="M100,22 l6,13 14,2 -10,10 3,14 -13,-7 -13,7 3,-14 -10,-10 14,-2 Z" fill="#ffd23f" stroke="#3b2416" stroke-width="5" stroke-linejoin="round"/>
<ellipse cx="100" cy="176" rx="36" ry="13" fill="#2d2a30" stroke="#3b2416" stroke-width="5"/><ellipse cx="100" cy="168" rx="30" ry="11" fill="#e8483b" stroke="#3b2416" stroke-width="5"/>
<path d="M66,162 Q100,140 134,162" fill="none" stroke="#fff" stroke-width="5" stroke-linecap="round" opacity=".8"/></svg>`;

// ------------------------------------------------------------- game
export default {
  id: 'snap',
  title: 'זוג!',
  desc: 'אותה תמונה פעמיים? לוחצים מהר!',
  how: 'הקלף החדש זהה לקודם? מכים בכפתור מהר!',
  color: '#3c94dd',
  duration: 75,
  music: 'funk',
  icon,
  create(api) {
    const n = api.players.length;
    const easy = api.easy !== false;
    const P_MATCH = easy ? 0.36 : 0.3, FORCE_AFTER = api.demo ? 1 : easy ? 3 : 4;
    const GAP = easy ? 2.1 : 1.5, GAP_MATCH = easy ? 3.2 : 2.3, GAP_FIRST = easy ? 1.1 : 0.9;
    const FLIP = easy ? 0.5 : 0.38, WINDOW = easy ? 0.9 : 0.6, HINT = easy ? 1.1 : 1.6, DIZZY = easy ? 0.5 : 0.7;
    const xs = n === 1 ? [960] : lanes(n, n === 2 ? 330 : n === 3 ? 170 : 110);

    const scores = new Array(n).fill(0);
    const pl = api.players.map((p, i) => ({
      x: xs[i], color: p.color, chef: p.chef, fur: FUR[CHEFS[p.chef % 4].kind],
      slapT: 9, kind: null, wob: 0, dizzy: 0, cheer: 0, pile: 0, pileBump: 0, glow: 0, top: null,
    }));
    const bots = api.players.map(() => ({ serial: -1, delay: 0, wrong: -1, done: false, hold: 0 }));
    const fx = particles(), fl = floaters(), sh = shaker(), cf = confetti();
    let rings = [], flyers = [];

    let T = 0;
    let cur = null, prev = null, under = null;   // cards on the table: { p }
    let flying = null;                           // { p, t } incoming card
    let slide = 1;                               // cur → prev slide progress
    let wait = 1.0, landT = 0, serial = 0;
    let match = false, claimed = [], first = -1, wonT = -1, matchesShown = 0, sinceMatch = 0;
    let banner = 0, badgePop = 0, hop = 0, deckWiggle = 0;

    function newPic() {
      if (cur && (Math.random() < P_MATCH || sinceMatch >= FORCE_AFTER)) return cur.p;
      let p;
      do p = pick(PICS); while ((cur && p === cur.p) || (prev && p === prev.p && Math.random() < 0.7));
      return p;
    }

    function startFlip() {
      const p = newPic();
      if (cur) sinceMatch = p === cur.p ? 0 : sinceMatch + 1;
      under = prev; prev = cur; cur = null; slide = prev ? 0 : 1;
      flying = { p, t: 0 };
      match = false; claimed = []; first = -1; wonT = -1;
      sndFlip(api);
    }

    function land() {
      cur = { p: flying.p, land: 0 };
      flying = null; landT = 0; serial++;
      match = !!(prev && prev.p === cur.p);
      if (match) matchesShown++;
      wait = !prev ? GAP_FIRST : match ? GAP_MATCH : GAP;
      hop = 0.6;
      sndLand(api);
    }

    function collect() {
      const w = pl[first];
      const tx = w.x + 122, ty = BTN_Y + 14;
      const cards = [{ c: prev, x: PREV_X, w: PW, r: 0.07 }, { c: cur, x: CUR_X, w: CW, r: 0 }];
      cards.forEach((o, k) => {
        if (o.c) flyers.push({ p: o.c.p, x0: o.x, y0: CARD_Y, w0: o.w, x1: tx, y1: ty, t: -k * 0.08, dur: 0.55, spin: rand(-1, 1) * 0.6 + (k ? 0.3 : -0.3), r0: o.r, who: first, k });
      });
      cur = null; prev = null; under = null; match = false; wonT = -1;
      wait = 0.75; sndWhoosh(api);
    }

    function impact(i) {
      const p = pl[i];
      hop = Math.max(hop, 0.45);
      sh.kick(p.kind === 'first' ? 12 : 5);
      rings.push({ x: p.x, y: BTN_Y + 22, t: 0, c: p.kind === 'oops' ? '#ffffff' : p.kind === 'neutral' ? '#ffffff' : '#ffd23f' });
      if (rings.length > 12) rings.shift();
      fx.burst(p.x, BTN_Y + 30, ['#f3e2c4', '#e9cfa4', '#fff'], 8, 260, { gravity: 300, size: 0.6 });
      sndThump(api, p.kind === 'first');
      if (p.kind === 'first') {
        cf.burst(CUR_X, CARD_Y - 120, 90); cf.burst(p.x, BTN_Y - 20, 40, 0.7);
        fx.sparkle(p.x, BTN_Y - 30, p.color, 14);
        fl.add('+1', p.x + 150, EDGE - 40, '#ffd23f', 96);
        sndYay(api); p.cheer = 1.4; p.glow = 1;
      } else if (p.kind === 'too') {
        fx.sparkle(p.x, BTN_Y - 30, p.color, 12); cf.burst(p.x, BTN_Y - 20, 30, 0.6);
        fl.add('+1', p.x + 150, EDGE - 40, '#ffd23f', 84);
        sndToo(api); p.cheer = 1.1; p.glow = 1;
      } else if (p.kind === 'oops') {
        p.wob = 1; sndOops(api);
      }
    }

    return {
      update(dt, t) {
        dt = Math.min(dt, 0.05);
        T += dt;
        banner = Math.max(0, banner - dt); badgePop = Math.max(0, badgePop - dt * 3); hop = Math.max(0, hop - dt * 3);
        if (slide < 1) slide = Math.min(1, slide + dt / (FLIP * 0.9));
        if (slide >= 1) under = null;
        for (let i = 0; i < n; i++) {
          const p = pl[i];
          const before = p.slapT; p.slapT += dt;
          if (before < 0.11 && p.slapT >= 0.11) impact(i);
          p.wob = Math.max(0, p.wob - dt * 1.4); p.dizzy = Math.max(0, p.dizzy - dt);
          p.cheer = Math.max(0, p.cheer - dt); p.glow = Math.max(0, p.glow - dt * 1.5); p.pileBump = Math.max(0, p.pileBump - dt * 4);
        }
        // cards flying to the winner
        for (const f of flyers) {
          const was = f.t; f.t += dt;
          if (was < f.dur && f.t >= f.dur) { pl[f.who].pile++; pl[f.who].top = f.p; pl[f.who].pileBump = 1; sndPile(api, f.k); fx.sparkle(f.x1, f.y1, '#ffd23f', 8); }
        }
        flyers = flyers.filter((f) => f.t < f.dur);

        if (flying) {
          flying.t += dt / FLIP;
          if (flying.t >= 1) land();
        } else {
          if (cur) { cur.land += dt; landT += dt; }
          if (wonT >= 0) {
            wonT += dt;
            if (wonT >= Math.max(WINDOW + 0.1, 0.8)) collect();
          } else {
            wait -= dt;
            deckWiggle = wait < 0.32 ? 1 - wait / 0.32 : 0;
            if (wait <= 0) startFlip();
          }
        }
      },

      draw(ctx, t, dt) {
        dt = Math.min(dt || 0, 0.05);
        ctx.save();
        sh.apply(ctx, dt);
        drawRoom(ctx, t);

        // critters behind the table
        for (let i = 0; i < n; i++) {
          const p = pl[i];
          const sq = p.slapT < 0.11 ? -0.15 * Math.sin((p.slapT / 0.11) * Math.PI) : p.slapT < 0.35 ? 0.5 * (1 - (p.slapT - 0.11) / 0.24) : 0;
          const ch = p.cheer > 0 ? clamp(p.cheer, 0, 1) : 0;
          const jump = ch > 0 ? Math.abs(Math.sin(p.cheer * 9)) * 46 * ch : 0;
          const tilt = Math.sin(p.wob * 26) * 0.2 * p.wob;
          critter(ctx, p.chef, p.x, CRIT_FEET, CRIT_H, {
            time: t, squash: Math.max(0, sq), jump, tilt, headTilt: tilt * 0.8,
            arms: ch > 0.05 ? 'cheer' : p.wob > 0.2 ? 'up' : 'down', blink: p.wob > 0.3,
          });
          if (p.dizzy > 0 || p.wob > 0.3) {
            const k = Math.max(p.wob, p.dizzy / DIZZY);
            for (let s = 0; s < 3; s++) { const a = t * 6 + (s * TAU) / 3; star(ctx, p.x + Math.cos(a) * 70, EDGE - 300 + Math.sin(a) * 18, 15 * clamp(k * 1.5, 0, 1), '#ffd23f', 3, a); }
          }
        }
        if (n !== 3) drawLamp(ctx, t, banner);
        if (n > 1) for (let i = 0; i < n; i++) nameTag(ctx, api.players[i].name, pl[i].x, EDGE - 318, pl[i].color, 30);

        drawTable(ctx, t);

        // impact rings on the table
        rings = rings.filter((r) => (r.t += dt) < 0.45);
        for (const r of rings) {
          const k = r.t / 0.45;
          ctx.beginPath(); ctx.ellipse(r.x, r.y, 60 + k * 110, 20 + k * 38, 0, 0, TAU);
          ctx.lineWidth = 8 * (1 - k); ctx.strokeStyle = r.c; ctx.globalAlpha = 1 - k; ctx.stroke(); ctx.globalAlpha = 1;
        }

        // deck
        const hy = -Math.sin(hop * Math.PI) * 10;
        for (let k = 4; k >= 1; k--) { cardShadow(ctx, DECK_X - k * 3, CARD_Y + k * 5, CW, CH, 0, 0.06); drawCard(ctx, 'back', DECK_X - k * 3, CARD_Y + k * 5 + hy * 0.3, CW, -0.02 * k); }
        cardShadow(ctx, DECK_X, CARD_Y, CW, CH);
        const wig = deckWiggle > 0 && !flying ? deckWiggle : 0;
        drawCard(ctx, 'back', DECK_X, CARD_Y - wig * 18 + hy * 0.5, CW, Math.sin(t * 40) * 0.025 * wig);

        // halo behind the pair (claimed = bright, hint = soft pulse)
        const hint = match && wonT < 0 && cur && cur.land > HINT;
        if ((match && wonT >= 0) || hint) {
          const a = wonT >= 0 ? 0.8 : 0.35 + 0.25 * Math.sin(t * 8);
          const hg = ctx.createRadialGradient((CUR_X + PREV_X) / 2, CARD_Y, 80, (CUR_X + PREV_X) / 2, CARD_Y, 520);
          hg.addColorStop(0, `rgba(255,230,90,${a})`); hg.addColorStop(1, 'rgba(255,230,90,0)');
          ctx.fillStyle = hg; ctx.fillRect(CUR_X - 520, CARD_Y - 380, 1300, 760);
        }

        // previous card (and the one it covers while sliding)
        if (under) { cardShadow(ctx, PREV_X, CARD_Y + 6, PW, PH); drawCard(ctx, under.p.id, PREV_X, CARD_Y + 6, PW, 0.07); }
        if (prev) {
          const e = ease(slide);
          const x = lerp(CUR_X, PREV_X, e), y = CARD_Y + 6 * e - Math.sin(e * Math.PI) * 40 + hy * 0.6, w = lerp(CW, PW, e), h = w * (CH / CW);
          cardShadow(ctx, x, y, w, h, Math.sin(e * Math.PI) * 0.4);
          drawCard(ctx, prev.p.id, x, y, w, 0.07 * e);
        }
        // "=" badge between the cards
        if (prev && cur) {
          const won = match && wonT >= 0;
          const pulse = hint ? 1 + 0.12 * Math.sin(t * 10) : 1;
          const pop = won ? easeOutBack(clamp(wonT * 4, 0, 1)) : 1;
          const r = 40 * pulse * (won ? 0.9 + 0.35 * pop : 1);
          circle(ctx, BADGE_X, CARD_Y + hy * 0.6, r, won ? '#3dbb7b' : hint ? '#ffd23f' : '#fffaf2', 6);
          if (won) line(ctx, [BADGE_X - r * 0.42, CARD_Y + 2, BADGE_X - r * 0.1, CARD_Y + r * 0.36, BADGE_X + r * 0.45, CARD_Y - r * 0.34], r * 0.22, '#fff');
          else for (const d of [-1, 1]) { rr(ctx, BADGE_X - r * 0.45, CARD_Y + hy * 0.6 + d * r * 0.2 - r * 0.08, r * 0.9, r * 0.16, r * 0.08); blob(ctx, OL, 0); }
        }
        // current card
        if (cur) {
          const bounce = cur.land < 0.35 ? Math.sin((cur.land / 0.35) * Math.PI) * 0.05 * (1 - cur.land / 0.35) : 0;
          const winPulse = match && wonT >= 0 ? 0.04 * Math.sin(wonT * 22) * Math.max(0, 1 - wonT) : 0;
          const s = 1 + bounce + winPulse;
          cardShadow(ctx, CUR_X, CARD_Y, CW * s, CH * s);
          drawCard(ctx, cur.p.id, CUR_X, CARD_Y + hy, CW * s);
        }
        // incoming card, flipping in perspective
        if (flying) {
          const u = clamp(flying.t, 0, 1), e = ease(u);
          const x = lerp(DECK_X, CUR_X, e), lift = Math.sin(u * Math.PI);
          const y = CARD_Y - lift * 120;
          const w = CW * (1 + lift * 0.16);
          cardShadow(ctx, x, CARD_Y, CW, CH, lift, 0.22, Math.abs(Math.cos(Math.PI * (1 - e))));
          drawFlipCard(ctx, flying.p.id, x, y, w, Math.PI * (1 - e), (1 - e) * -0.12 + lift * 0.04);
        }

        // buttons, piles and slapping paws
        for (let i = 0; i < n; i++) {
          const p = pl[i];
          const eligible = hint && !claimed.includes(i);
          // pile of won cards
          const px = p.x + 122, py = BTN_Y + 14;
          if (p.pile === 0) {
            rr(ctx, px - 32, py - 42, 64, 84, 10); ctx.setLineDash([8, 7]); ctx.lineWidth = 4; ctx.strokeStyle = 'rgba(59,36,22,.3)'; ctx.stroke(); ctx.setLineDash([]);
          } else {
            const cnt = Math.min(p.pile, 9);
            for (let k = 0; k < cnt; k++) {
              const top = k === cnt - 1;
              const bump = top ? 1 + p.pileBump * 0.2 : 1;
              if (top && p.top) drawCard(ctx, p.top.id, px + ((k * 37) % 7) - 3, py - k * 4, 66 * bump, ((k * 53) % 9 - 4) * 0.03);
              else { ctx.save(); ctx.translate(px + ((k * 37) % 7) - 3, py - k * 4); ctx.rotate(((k * 53) % 9 - 4) * 0.03); rr(ctx, -33, -44, 66, 88, 9); blob(ctx, BACK, 4); ctx.restore(); }
            }
          }
          // glow under the button
          if (p.glow > 0 || eligible) {
            const a = p.glow > 0 ? p.glow : 0.35 + 0.3 * Math.sin(t * 9);
            ctx.beginPath(); ctx.ellipse(p.x, BTN_Y + 18, BTN_R * 1.7, BTN_R * 0.8, 0, 0, TAU);
            ctx.fillStyle = `rgba(255,220,80,${a * 0.6})`; ctx.fill();
          }
          const s = p.slapT;
          const pressed = s >= 0.11 && s < 0.35 ? 1 - (s - 0.11) / 0.24 : 0;
          pressCue(ctx, p.x, BTN_Y, BTN_R, p.color, pressed, eligible ? t * 1.6 : 0);
          // paw: lift (anticipation) → slam → squash → back to rest
          let dy, sc = 1, sx = 1, sy = 1;
          const rest = -60 + Math.sin(t * 2.4 + i) * 5 + (eligible ? Math.sin(t * 12) * 6 : 0);
          if (s < 0.06) { const q = s / 0.06; dy = lerp(rest, -128, ease(q)); sc = 1 + 0.18 * q; }
          else if (s < 0.11) { const q = (s - 0.06) / 0.05; dy = lerp(-128, -16, q * q); sc = lerp(1.18, 1, q); }
          else if (s < 0.35) { const q = (s - 0.11) / 0.24; dy = -16 + pressed * 4; sx = 1 + 0.28 * (1 - q); sy = 1 - 0.3 * (1 - q); }
          else if (s < 0.6) { const q = ease((s - 0.35) / 0.25); dy = lerp(-16, rest, q); }
          else dy = rest;
          if (p.wob > 0) dy += Math.sin(p.wob * 30) * 6 * p.wob;
          const hx = p.x + (p.wob > 0 ? Math.sin(p.wob * 22) * 10 * p.wob : 0), hyy = BTN_Y + dy;
          const ax = p.x + 54, ay = EDGE - 34;
          line(ctx, [ax, ay, hx + 14, hyy + 4], 44 * sc, OL);
          line(ctx, [ax, ay, hx + 14, hyy + 4], 32 * sc, '#fffaf2');
          line(ctx, [lerp(ax, hx + 14, 0.72), lerp(ay, hyy + 4, 0.72), lerp(ax, hx + 14, 0.84), lerp(ay, hyy + 4, 0.84)], 32 * sc, p.color);
          ctx.save(); ctx.translate(hx, hyy); ctx.scale(sc * sx, sc * sy);
          ellipse(ctx, 0, 0, 46, 38, p.fur.paw, 6);
          for (const d of [-1, 0, 1]) ellipse(ctx, d * 21, -20 + Math.abs(d) * 5, 10, 8, p.fur.inner, 3.5);
          ellipse(ctx, 0, 6, 18, 13, p.fur.inner, 3.5);
          ctx.restore();
          if (s < 0.08 && s > 0) { // whoosh lines while lifting
            ctx.globalAlpha = 0.6;
            for (const d of [-1, 1]) line(ctx, [hx + d * 58, hyy - 20, hx + d * 70, hyy - 60], 5, '#fff');
            ctx.globalAlpha = 1;
          }
        }

        // cards flying to the winner's pile
        for (const f of flyers) {
          if (f.t < 0) { drawCard(ctx, f.p.id, f.x0, CARD_Y, f.w0, f.r0); continue; }
          const u = clamp(f.t / f.dur, 0, 1), e = ease(u);
          const x = lerp(f.x0, f.x1, e), y = lerp(CARD_Y, f.y1, e) - Math.sin(u * Math.PI) * 220;
          const w = lerp(f.w0 * 1.05, 66, e);
          drawCard(ctx, f.p.id, x, y, w, f.r0 * (1 - e) + f.spin * Math.sin(u * Math.PI) * 2);
        }

        // big "זוג!" banner
        if (banner > 0) {
          const age = 1.3 - banner;
          const k = easeOutBack(clamp(age * 3.5, 0, 1)) * (1 + 0.04 * Math.sin(age * 14));
          ctx.save(); ctx.globalAlpha = clamp(banner * 3, 0, 1);
          ctx.translate(BADGE_X - 20, CARD_Y - 175); ctx.rotate(-0.08); ctx.scale(k, k);
          text(ctx, 'זוג!', 0, 0, 170, '#ffd23f', { lw: 20 });
          ctx.restore();
        }

        fx.draw(ctx, dt); cf.draw(ctx, dt); fl.draw(ctx, dt);
        ctx.restore();
      },

      press(i) {
        if (i < 0 || i >= n) return;
        const p = pl[i];
        p.slapT = 0;
        sndWhip(api);
        if (claimed.includes(i)) { p.kind = 'neutral'; return; }
        if (flying || !cur) { p.kind = 'neutral'; return; }
        if (match) {
          if (wonT < 0 && p.dizzy <= 0) {
            claimed.push(i); first = i; wonT = 0; scores[i]++;
            p.kind = 'first'; banner = 1.3; badgePop = 1;
          } else if (wonT >= 0 && wonT <= WINDOW) {
            claimed.push(i); scores[i]++; p.kind = 'too';
          } else p.kind = 'neutral';
          return;
        }
        p.kind = 'oops'; p.dizzy = DIZZY;
      },
      release() {},

      bot(i, t, dt) {
        const b = bots[i];
        if (b.hold > 0) { b.hold -= dt; return true; }
        if (b.serial !== serial) { b.serial = serial; b.delay = Math.random() < 0.12 ? rand(0.9, 1.5) : rand(0.35, 0.8); b.wrong = Math.random() < 0.035 ? rand(0.4, 1.4) : -1; b.done = false; }
        if (b.done || !cur || flying) return false;
        const go = match ? (!claimed.includes(i) && landT >= b.delay && (wonT < 0 || wonT <= WINDOW)) : (b.wrong > 0 && landT >= b.wrong);
        if (go) { b.done = true; b.hold = 0.09; return true; }
        return false;
      },

      scores() { return scores; },
      result() {
        const total = scores.reduce((a, b) => a + b, 0);
        const m = Math.max(4, matchesShown);
        const f = 1 + 0.6 * (n - 1);
        const two = Math.max(2, Math.round(m * 0.4 * f)), three = Math.max(3, Math.round(m * 0.7 * f));
        return { stars: starsFrom(total, two, three), line: total === 1 ? 'תפסתם זוג אחד!' : `תפסתם ${total} זוגות!` };
      },
      phone() { return { label: 'זוג!', icon: 'hands' }; },
    };
  },
};

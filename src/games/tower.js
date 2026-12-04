// מגדל — each player stacks wooden toy blocks: a block slides on a crane above the tower, press = drop.
// The overlap stays, the overhang breaks off and tumbles. Perfect drops sparkle and grow the block back.
// Every GOAL blocks the tower turns into a rocket, blasts off, and a fresh tower starts.
import { OL, W, H, TAU, rand, pick, clamp, lerp, easeOutBack, rr, blob, circle, shadow, text, critter, nameTag, pressCue, sky, sun, cloud, hills, grass, particles, floaters, shaker, star, shade, starsFrom, lanes } from './kit.js';

const GROUND = 968, PLINTH_H = 44, PT = GROUND - PLINTH_H, RAIL_Y = 118, RAIL_H = 26, TROLLEY_Y = RAIL_Y + RAIL_H;
const GOAL = 7;
const LETTERS = 'אבגדהוזחטיכלמנסעפצקרשת';
const KINDS = ['face', 'letter', 'star', 'letter', 'heart', 'face', 'dots', 'letter'];
const NOTES = [523, 587, 659, 784, 880, 1046, 1175, 1318, 1568, 1760];
const LAYOUT = {
  1: { pad: 0, bw: 350, bh: 90, ch: 250 },
  2: { pad: 170, bw: 300, bh: 82, ch: 215 },
  3: { pad: 90, bw: 250, bh: 80, ch: 182 },
  4: { pad: 36, bw: 205, bh: 80, ch: 156 },
};
const PER_PLAYER_2 = 12, PER_PLAYER_3 = 21; // easy-mode stars: blocks per player

const icon = `<svg viewBox="0 0 200 200"><rect x="4" y="4" width="192" height="192" rx="34" fill="#8fd3ff"/>
<path d="M4,160 Q100,148 196,160 V162 Q196,196 162,196 H38 Q4,196 4,162 Z" fill="#7fd36b" stroke="#3b2416" stroke-width="7"/>
<rect x="14" y="14" width="172" height="13" rx="5" fill="#ffd23f" stroke="#3b2416" stroke-width="6"/>
<rect x="122" y="27" width="34" height="11" rx="4" fill="#ff8a3d" stroke="#3b2416" stroke-width="5"/>
<path d="M139,38 V46" stroke="#3b2416" stroke-width="5"/>
<path d="M127,58 V52 A12,12 0 0 1 151,52 V58 H145 V52 A6,6 0 0 0 133,52 V58 Z" fill="#e8483b" stroke="#3b2416" stroke-width="4" stroke-linejoin="round"/>
<rect x="108" y="58" width="62" height="28" rx="8" fill="#ffb27a" stroke="#3b2416" stroke-width="7"/>
<path d="M0,-11 L3.2,-4.4 10.5,-3.4 5.2,1.7 6.5,8.9 0,5.5 -6.5,8.9 -5.2,1.7 -10.5,-3.4 -3.2,-4.4 Z" transform="translate(139 73)" fill="#ffd23f" stroke="#3b2416" stroke-width="4" stroke-linejoin="round"/>
<rect x="48" y="150" width="104" height="20" rx="7" fill="#c98a4b" stroke="#3b2416" stroke-width="7"/>
<rect x="56" y="120" width="88" height="30" rx="8" fill="#ff8a3d" stroke="#3b2416" stroke-width="7"/>
<circle cx="88" cy="133" r="4.5" fill="#3b2416"/><circle cx="112" cy="133" r="4.5" fill="#3b2416"/>
<path d="M93,140 Q100,146 107,140" fill="none" stroke="#3b2416" stroke-width="4" stroke-linecap="round"/>
<rect x="60" y="90" width="76" height="30" rx="8" fill="#d9651f" stroke="#3b2416" stroke-width="7"/>
<text x="98" y="114" font-family="Arial" font-weight="900" font-size="24" fill="#fff" stroke="#3b2416" stroke-width="3" paint-order="stroke" text-anchor="middle">א</text>
<rect x="150" y="110" width="20" height="28" rx="6" fill="#d9651f" stroke="#3b2416" stroke-width="6" transform="rotate(30 160 124)"/>
<circle cx="170" cy="150" r="7" fill="#fff" stroke="#3b2416" stroke-width="4"/><circle cx="156" cy="156" r="5" fill="#fff" stroke="#3b2416" stroke-width="3"/>
<path d="M36,70 l5,10 11,2 -8,8 2,11 -10,-5 -10,5 2,-11 -8,-8 11,-2 Z" fill="#ffd23f" stroke="#3b2416" stroke-width="5" stroke-linejoin="round"/></svg>`;

// a wooden toy block, anchored at its bottom centre
function drawBlock(ctx, x, by, w, h, b, t, o = {}) {
  ctx.save();
  ctx.translate(x, by);
  if (o.rot) { ctx.translate(0, -h / 2); ctx.rotate(o.rot); ctx.translate(0, h / 2); }
  ctx.scale(o.sx || 1, o.sy || 1);
  const r = Math.min(14, w * 0.22, h * 0.24);
  rr(ctx, -w / 2, -h, w, h, r); ctx.fillStyle = b.c; ctx.fill();
  ctx.save(); ctx.clip();
  ctx.fillStyle = b.d; ctx.fillRect(-w / 2, -h * 0.2, w, h * 0.2);
  ctx.fillStyle = 'rgba(255,255,255,.35)'; ctx.fillRect(-w / 2, -h, w, h * 0.12);
  ctx.restore();
  rr(ctx, -w / 2, -h, w, h, r); ctx.lineWidth = o.lw || 6; ctx.strokeStyle = OL; ctx.lineJoin = 'round'; ctx.stroke();
  if (w > 46 && !o.plain) {
    const ix = Math.min(11, w * 0.1);
    rr(ctx, -w / 2 + ix, -h + 11, w - ix * 2, h - 11 - h * 0.24, Math.max(3, r * 0.6));
    ctx.fillStyle = b.l; ctx.fill(); ctx.lineWidth = 3; ctx.strokeStyle = 'rgba(59,36,22,.28)'; ctx.stroke();
    const cy = -h * 0.57, k = Math.min(h * 0.5, w * 0.34);
    if (w > h * 2.4) for (const sx of [-1, 1]) {
      const px = sx * (w / 2 - ix - h * 0.2);
      circle(ctx, px, cy, h * 0.09, b.c, 3);
    }
    if (b.kind === 'letter') text(ctx, b.ch, 0, cy + 2, k * 1.15, b.c, { lw: 6 });
    else if (b.kind === 'star') star(ctx, 0, cy, k * 0.55, '#ffd23f', 4, Math.sin(t * 2 + b.ph) * 0.15);
    else if (b.kind === 'heart') {
      const s = k * 0.5;
      ctx.beginPath(); ctx.moveTo(0, cy + s * 0.75);
      ctx.bezierCurveTo(-s * 1.3, cy - s * 0.1, -s * 0.6, cy - s * 1.1, 0, cy - s * 0.35);
      ctx.bezierCurveTo(s * 0.6, cy - s * 1.1, s * 1.3, cy - s * 0.1, 0, cy + s * 0.75);
      blob(ctx, '#ff6f9d', 4);
    } else if (b.kind === 'dots') {
      const gap = Math.min(w * 0.18, k * 0.75);
      for (let j = -1; j <= 1; j++) circle(ctx, j * gap, cy, k * 0.17, j ? '#fff' : '#ffd23f', 3);
    } else if (b.kind === 'face') {
      const mood = o.mood || 'happy';
      const ex = k * 0.42, ey = cy - k * 0.08, er = k * 0.13;
      const blink = mood === 'happy' && Math.sin(t * 1.7 + b.ph * 3) > 0.985;
      for (const sx of [-1, 1]) {
        if (blink) { ctx.beginPath(); ctx.moveTo(sx * ex - er, ey); ctx.lineTo(sx * ex + er, ey); ctx.lineWidth = 4; ctx.strokeStyle = OL; ctx.lineCap = 'round'; ctx.stroke(); continue; }
        ctx.beginPath(); ctx.arc(sx * ex, ey, er * (mood === 'scared' ? 1.25 : 1), 0, TAU); ctx.fillStyle = OL; ctx.fill();
        const lk = mood === 'look' ? er * 0.35 : 0;
        ctx.beginPath(); ctx.arc(sx * ex - er * 0.3, ey - er * 0.35 + lk, er * 0.38, 0, TAU); ctx.fillStyle = '#fff'; ctx.fill();
      }
      ctx.beginPath(); ctx.ellipse(-ex * 1.55, ey + er * 1.6, er * 1.1, er * 0.6, 0, 0, TAU); ctx.ellipse(ex * 1.55, ey + er * 1.6, er * 1.1, er * 0.6, 0, 0, TAU);
      ctx.fillStyle = 'rgba(255,110,140,.55)'; ctx.fill();
      ctx.lineWidth = 4; ctx.strokeStyle = OL; ctx.lineCap = 'round';
      if (mood === 'scared') { ctx.beginPath(); ctx.ellipse(0, ey + er * 2.1, er * 0.6, er * 0.8, 0, 0, TAU); ctx.fillStyle = OL; ctx.fill(); }
      else { ctx.beginPath(); ctx.arc(0, ey + er * 0.9, er * 1.2, 0.15 * Math.PI, 0.85 * Math.PI); ctx.stroke(); }
    }
  }
  ctx.restore();
}

function magnet(ctx, x, y, s) {
  // horseshoe magnet hanging from the rope, (x, y) = bottom of the tips
  const w = 46 * s, h = 30 * s;
  ctx.save(); ctx.translate(x, y);
  ctx.beginPath();
  ctx.moveTo(-w / 2, 0); ctx.lineTo(-w / 2, -h * 0.45); ctx.arc(0, -h * 0.45, w / 2, Math.PI, 0); ctx.lineTo(w / 2, 0);
  ctx.lineTo(w / 2 - w * 0.3, 0); ctx.lineTo(w / 2 - w * 0.3, -h * 0.45); ctx.arc(0, -h * 0.45, w / 2 - w * 0.3, 0, Math.PI, true); ctx.lineTo(-w / 2 + w * 0.3, 0); ctx.closePath();
  blob(ctx, '#e8483b', 4);
  rr(ctx, -w / 2, -h * 0.28, w * 0.3, h * 0.28, 2); blob(ctx, '#dfe6ee', 3);
  rr(ctx, w / 2 - w * 0.3, -h * 0.28, w * 0.3, h * 0.28, 2); blob(ctx, '#dfe6ee', 3);
  ctx.restore();
}

export default {
  id: 'tower',
  title: 'מגדל',
  color: '#ff8a3d',
  how: 'לוחצים בדיוק כשהקוביה מעל המגדל!',
  duration: 75,
  music: 'bouncy',
  icon,
  create(api) {
    const n = api.players.length;
    const easy = api.easy !== false;
    const quiet = !!api.demo;
    const tone = (o) => { if (!quiet) api.tone(o); };
    const noise = (o) => { if (!quiet) api.noise(o); };
    const L = LAYOUT[Math.min(4, Math.max(1, n))];
    const BW = L.bw, BH = L.bh, CH = L.ch, S = BW / 350;
    const xs = n === 1 ? [W / 2 - 40] : lanes(n, L.pad);
    const CW = n === 1 ? W : (W - 2 * L.pad) / n;
    const AMP = n === 1 ? BW * 0.95 : Math.min(BW * 0.9, CW / 2 - BW / 2 + 34);
    const GAP = BH * 1.15;
    const MINW = BW * (easy ? 0.32 : 0.2);
    const fx = particles(), fl = floaters(), sh = shaker();
    let pieces = [], puffs = [], started = false;
    const score = api.players.map(() => 0);

    const P = api.players.map((pl, i) => {
      const c = pl.color;
      const fam = [
        { c, d: shade(c, -0.25), l: shade(c, 0.5) },
        { c: shade(c, 0.3), d: shade(c, 0.05), l: shade(c, 0.62) },
        { c: shade(c, -0.16), d: shade(c, -0.38), l: shade(c, 0.42) },
      ];
      return {
        i, cx: xs[i], color: c, fam, ci: i, ki: i * 3,
        blocks: [], cur: null, state: 'wait', st: 0.3 + i * 0.12,
        theta: rand(0, TAU), x: 0, vel: 0, wig: 0, sway: 0,
        my: TROLLEY_Y + 40, mv: 0,
        react: null, rt: 0, press: 0, pressed: false,
        rocket: null, launches: 0, combo: 0, flash: 0,
        botErr: 0, botWait: 0, botPrev: null,
        critX: xs[i] + BW / 2 + 34 + CH * 0.36,
      };
    });

    const clouds = Array.from({ length: 5 }, (_, k) => ({ x: (k + rand(0.1, 0.9)) * W / 5, y: rand(230, 520), s: rand(0.55, 0.9), v: rand(10, 26) * (k % 2 ? 1 : 0.7) }));
    let birds = [], birdT = rand(2, 5);
    const flowers = Array.from({ length: 22 }, (_, k) => ({ x: (k + 0.5) * (W / 22) + rand(-30, 30), y: rand(GROUND + 40, H - 20), c: pick(['#fff', '#ffd23f', '#ff7eb6', '#ffffff']) }));

    const refBlock = (p) => p.blocks[p.blocks.length - 1] || { x: 0, w: BW };
    const towerTop = (p) => PT - p.blocks.length * BH;
    const speedOf = (p) => BW * (easy ? Math.min(1.75, 0.82 + 0.032 * score[p.i]) : Math.min(2.7, 1.3 + 0.05 * score[p.i]));

    function newBlock(p) {
      const ref = refBlock(p);
      const kind = KINDS[p.ki++ % KINDS.length];
      const f = p.fam[p.ci++ % 3];
      p.cur = { x: 0, w: ref.w, c: f.c, d: f.d, l: f.l, kind, ch: pick([...LETTERS]), ph: rand(0, 6), y: TROLLEY_Y + 40 + BH, y0: 0, hover: towerTop(p) - GAP, land: -1, snap: 0, vy: 0 };
      p.state = 'lower'; p.st = 0;
      // bot plan: mostly good, sometimes a little late
      const r = Math.random();
      const e = r < 0.48 ? rand(-0.05, 0.05) : r < 0.8 ? rand(0.07, 0.15) : rand(0.18, 0.36);
      p.botErr = clamp(e * ref.w, -AMP * 0.5, AMP * 0.5);
      p.botWait = rand(0.35, 0.9) + (Math.random() < 0.18 ? 0.9 : 0);
      p.botPrev = null;
      tone({ f: 330, f2: 520, type: 'sine', dur: 0.1, vol: 0.08 });
    }

    function puff(x, y, n2 = 5, spread = 60, big = 1) {
      for (let k = 0; k < n2; k++) {
        if (puffs.length > 90) puffs.shift();
        puffs.push({ x: x + rand(-spread, spread) * 0.3, y: y + rand(-8, 8), vx: rand(-spread, spread) * 1.6, vy: rand(-60, -10), r: rand(10, 20) * big, life: 0, max: rand(0.5, 0.9) });
      }
    }

    function react(p, type, dur) { p.react = type; p.rt = 0; p.rdur = dur; }

    function spawnPiece(p, x, y, w, b, dir, vy = 0) {
      if (pieces.length > 30) pieces.shift();
      pieces.push({ x, y, w, h: BH, c: b.c, d: b.d, l: b.l, kind: 'none', vx: dir * rand(90, 190), vy: vy - rand(40, 140), rot: 0, vr: dir * rand(2.5, 5), life: 0, bounces: 0, a: 1 });
    }

    function land(p) {
      const b = p.cur, ref = refBlock(p);
      const dx = b.x - ref.x, ad = Math.abs(dx);
      const topY = towerTop(p);
      const perfW = ref.w * (easy ? 0.075 : 0.04), snapW = easy ? ref.w * 0.17 : 0;
      const wx = p.cx;
      if (ad > ref.w - 2) {
        // complete miss: the whole block keeps falling past the tower
        spawnPiece(p, wx + b.x, topY - BH / 2, b.w, b, Math.sign(dx) || 1, b.vy * 0.6);
        pieces[pieces.length - 1].vx *= 0.5;
        p.cur = null; p.state = 'settle'; p.st = -0.6; p.combo = 0;
        react(p, 'oops', 1.1);
        tone({ f: 760, f2: 170, type: 'sine', dur: 0.6, vol: 0.18 });
        tone({ f: 220, f2: 160, type: 'triangle', dur: 0.15, vol: 0.12, at: 0.45 });
        return;
      }
      let kind = 'good';
      if (ad <= perfW) {
        kind = 'perfect';
        b.snap = dx; b.x = ref.x; b.w = Math.min(BW, ref.w + BW * 0.08);
      } else if (ad <= snapW) {
        b.snap = dx; b.x = ref.x; b.w = ref.w;
      } else {
        const left = b.x - b.w / 2, right = b.x + b.w / 2;
        const rl = ref.x - ref.w / 2, rr2 = ref.x + ref.w / 2;
        let nl = Math.max(left, rl), nr = Math.min(right, rr2);
        if (nr - nl < MINW) {
          const c = clamp((nl + nr) / 2, rl + MINW / 2, rr2 - MINW / 2);
          nl = c - MINW / 2; nr = c + MINW / 2;
        }
        const dir = dx > 0 ? 1 : -1;
        const pl = dir > 0 ? nr : left, pr = dir > 0 ? right : nl;
        if (pr - pl > 3) {
          spawnPiece(p, wx + (pl + pr) / 2, topY - BH / 2, pr - pl, b, dir);
          puff(wx + (dir > 0 ? nr : nl), topY - BH * 0.5, 6, 50);
          noise({ dur: 0.12, vol: 0.22, type: 'highpass', f: 2200 });
          tone({ f: 340, f2: 120, type: 'square', dur: 0.16, vol: 0.06 });
          kind = (pr - pl) > ref.w * 0.28 ? 'chop' : 'nick';
        }
        b.x = (nl + nr) / 2; b.w = nr - nl;
      }
      b.land = 0;
      p.blocks.push(b); p.cur = null;
      score[p.i]++;
      const h = p.blocks.length;
      const bx = wx + b.x, by = PT - h * BH;
      // sounds: wooden thunk + a rising note with the height
      tone({ f: 170, f2: 80, type: 'triangle', dur: 0.12, vol: 0.32 });
      noise({ dur: 0.06, vol: 0.14, type: 'lowpass', f: 900 });
      tone({ f: NOTES[Math.min(NOTES.length - 1, h - 1)], type: 'triangle', dur: 0.2, vol: 0.16, at: 0.02 });
      puff(bx - b.w / 2, by + BH, 2, 30, 0.7); puff(bx + b.w / 2, by + BH, 2, 30, 0.7);
      if (kind === 'perfect') {
        p.combo++;
        const base = 1046 * Math.pow(2, Math.min(p.combo - 1, 6) / 12);
        [1, 1.26, 1.5, 2].forEach((m, k) => tone({ f: base * m, type: 'sine', dur: 0.22, vol: 0.16, at: 0.04 + k * 0.06 }));
        tone({ f: base * 3, type: 'sine', dur: 0.4, vol: 0.06, at: 0.28 });
        fx.sparkle(bx - b.w / 2, by + 6, '#ffd23f', 6); fx.sparkle(bx + b.w / 2, by + 6, '#fff', 6);
        fx.burst(bx, by + 10, ['#ffd23f', '#fff', p.color], 10, 380, { gravity: 600, size: 0.6, shape: 'star' });
        fl.add('מושלם!', bx, by - 50, '#ffd23f', n > 2 ? 52 : 64);
        p.flash = 1; p.sway = Math.max(p.sway, 0.35);
        react(p, 'cheer', 0.9);
      } else {
        p.combo = 0;
        fl.add('+1', bx, by - 40, shade(p.color, 0.45), n > 2 ? 56 : 68);
        p.sway = Math.max(p.sway, kind === 'chop' ? 1.2 : 0.8);
        react(p, kind === 'chop' ? 'oops' : 'cheer', kind === 'chop' ? 0.9 : 0.6);
      }
      if (h >= GOAL) {
        p.state = 'launch'; p.st = 0;
        p.rocket = { blocks: p.blocks, t: 0 };
        p.blocks = []; p.launches++;
        tone({ f: 523, type: 'triangle', dur: 0.15, vol: 0.2, at: 0.15 }); tone({ f: 659, type: 'triangle', dur: 0.15, vol: 0.2, at: 0.25 }); tone({ f: 784, type: 'triangle', dur: 0.3, vol: 0.2, at: 0.35 });
        react(p, 'launch', 2.2);
      } else { p.state = 'settle'; p.st = 0; }
    }

    function updatePlayer(p, dt) {
      p.st += dt;
      p.press = Math.max(0, p.press - dt * 5);
      p.flash = Math.max(0, p.flash - dt * 2.5);
      p.sway *= Math.exp(-3.2 * dt);
      if (p.react) { p.rt += dt; if (p.rt > p.rdur) p.react = null; }
      // crane trolley
      const sp = speedOf(p);
      p.theta += sp * Math.PI / (2 * AMP) * dt;
      if (p.theta > TAU * 1000) p.theta -= TAU * 1000;
      const sn = Math.sin(p.theta);
      p.x = AMP * Math.asin(0.985 * sn) / Math.asin(0.985);
      p.vel = Math.cos(p.theta);
      p.wig = lerp(p.wig, -0.09 * Math.pow(Math.abs(sn), 10) * Math.sign(sn), Math.min(1, dt * 8));
      const c = p.cur;
      for (const b of p.blocks) if (b.land >= 0 && b.land < 2) { b.land += dt; b.snap *= Math.exp(-dt * 26); }
      if (p.state === 'wait') { if (started && p.st > 0) newBlock(p); else if (!started) p.st = Math.min(p.st, 0); }
      else if (p.state === 'lower') {
        const k = clamp(p.st / 0.42, 0, 1);
        c.y = lerp(TROLLEY_Y + 40 + BH, c.hover, easeOutBack(k));
        if (k >= 1) p.state = 'slide';
      } else if (p.state === 'drop') {
        const target = towerTop(p);
        const dur = Math.max(0.12, 0.08 + (target - c.y0) / 1500);
        const k = clamp(p.st / dur, 0, 1);
        c.y = lerp(c.y0, target, k * k);
        c.vy = 2 * (target - c.y0) * k / dur;
        if (k >= 1) land(p);
      } else if (p.state === 'settle') { if (p.st > 0.3) newBlock(p); }
      else if (p.state === 'launch') { if (p.st > 1.3) newBlock(p); }
      // magnet on its rope: springs back up when the block is released
      if (c && (p.state === 'lower' || p.state === 'slide')) { p.my = c.y - BH; p.mv = 0; }
      else { p.mv += (TROLLEY_Y + 40 - p.my) * 140 * dt; p.mv *= Math.exp(-5 * dt); p.my += p.mv * dt; if (p.my < TROLLEY_Y + 34) { p.my = TROLLEY_Y + 34; p.mv = Math.abs(p.mv) * 0.4; } }
      // rocket
      const R = p.rocket;
      if (R) {
        const prev = R.t; R.t += dt;
        if (prev < 0.5 && R.t >= 0.5) {
          sh.kick(9);
          noise({ dur: 1.4, vol: 0.28, type: 'lowpass', f: 180, f2: 1600 });
          tone({ f: 110, f2: 520, type: 'sawtooth', dur: 1.1, vol: 0.06 });
          fx.burst(p.cx, PT - 20, ['#ffd23f', '#ff8a3d', '#e8483b', '#fff', p.color], 26, 650);
        }
        if (R.t > 0.35 && R.t < 1.4 && Math.random() < dt * 40) {
          const lift = R.t < 0.5 ? 0 : (R.t - 0.5) * (R.t - 0.5) * 1500;
          if (lift < 400) puff(p.cx, PT - lift + 10, 2, 140, 1.6);
        }
        if (R.t > 2.2) p.rocket = null;
      }
    }

    function updateWorld(dt) {
      for (const c of clouds) { c.x -= c.v * dt; if (c.x < -200) { c.x = W + 60; c.y = rand(230, 520); } }
      birdT -= dt;
      if (birdT <= 0 && birds.length < 3) {
        birdT = rand(6, 12);
        const dir = Math.random() < 0.5 ? 1 : -1;
        const y = rand(210, 400);
        for (let k = 0; k < (Math.random() < 0.5 ? 1 : 3); k++) birds.push({ x: dir > 0 ? -60 - k * 70 : W + 60 + k * 70, y: y + k * 26 * (k % 2 ? 1 : -1), v: dir * rand(110, 150), ph: rand(0, 6), s: rand(0.8, 1.1) });
      }
      birds = birds.filter((b) => { b.x += b.v * dt; b.ph += dt * 9; return b.x > -300 && b.x < W + 300; });
      for (const pc of pieces) {
        pc.life += dt;
        pc.vy += 2300 * dt; pc.x += pc.vx * dt; pc.y += pc.vy * dt; pc.rot += pc.vr * dt;
        if (pc.y + pc.h * 0.4 > GROUND + 18 && pc.vy > 0) {
          pc.y = GROUND + 18 - pc.h * 0.4;
          if (pc.bounces < 2) {
            pc.bounces++; pc.vy *= -0.32; pc.vx *= 0.55; pc.vr *= 0.45;
            puff(pc.x, GROUND + 18, 4, 70);
            if (pc.bounces === 1) tone({ f: 140, f2: 90, type: 'triangle', dur: 0.08, vol: 0.12 });
          } else { pc.vy = 0; pc.vx *= Math.exp(-8 * dt); pc.vr *= Math.exp(-8 * dt); }
        }
        if (pc.bounces >= 1) pc.a -= dt * 0.9;
      }
      pieces = pieces.filter((pc) => pc.a > 0 && pc.life < 4);
      for (const q of puffs) { q.life += dt; q.x += q.vx * dt; q.y += q.vy * dt; q.vx *= Math.exp(-3 * dt); q.vy *= Math.exp(-2 * dt); }
      puffs = puffs.filter((q) => q.life < q.max);
    }

    // blocks already hang over every tower during the countdown
    for (const p of P) { newBlock(p); p.state = 'slide'; p.cur.y = p.cur.hover; p.my = p.cur.y - BH; p.x = AMP * Math.asin(0.985 * Math.sin(p.theta)) / Math.asin(0.985); }

    // ------------------------------------------------------------------ drawing
    function drawBg(ctx, t) {
      sky(ctx, '#7fcbff', '#e2f6ff');
      sun(ctx, 170, 300, 70, t);
      for (const c of clouds) cloud(ctx, c.x, c.y, c.s);
      ctx.lineCap = 'round'; ctx.lineJoin = 'round';
      for (const b of birds) {
        const f = Math.sin(b.ph) * 14 * b.s;
        ctx.beginPath(); ctx.moveTo(b.x - 24 * b.s, b.y - f); ctx.quadraticCurveTo(b.x - 10 * b.s, b.y - 10 * b.s - f * 0.3, b.x, b.y);
        ctx.quadraticCurveTo(b.x + 10 * b.s, b.y - 10 * b.s - f * 0.3, b.x + 24 * b.s, b.y - f);
        ctx.lineWidth = 6 * b.s; ctx.strokeStyle = OL; ctx.stroke();
      }
      hills(ctx, 790, '#bfe8a4', 46, 760, 120);
      hills(ctx, 880, '#98d97f', 34, 540, 400);
      grass(ctx, GROUND);
      for (const f of flowers) {
        for (let k = 0; k < 5; k++) { const a = k * TAU / 5; ctx.beginPath(); ctx.arc(f.x + Math.cos(a) * 8, f.y + Math.sin(a) * 8, 6, 0, TAU); ctx.fillStyle = f.c; ctx.fill(); }
        ctx.beginPath(); ctx.arc(f.x, f.y, 5, 0, TAU); ctx.fillStyle = '#ff9d3d'; ctx.fill();
      }
    }

    function drawRocket(ctx, p, t) {
      const R = p.rocket; if (!R) return;
      const k = R.t;
      const lift = k < 0.5 ? 0 : (k - 0.5) * (k - 0.5) * 1500;
      const shake = k < 0.55 ? Math.sin(k * 90) * 4 : 0;
      const blocks = R.blocks, top = blocks[blocks.length - 1], bot = blocks[0];
      ctx.save(); ctx.translate(p.cx + shake, -lift);
      // flames
      if (k > 0.3) {
        const fl2 = clamp((k - 0.3) / 0.2, 0, 1);
        const fw = Math.min(bot.w * 0.7, 120 * S + 40), len = (90 + Math.sin(t * 60) * 18 + Math.min(lift * 0.15, 80)) * fl2;
        ctx.beginPath(); ctx.moveTo(bot.x - fw / 2, PT); ctx.quadraticCurveTo(bot.x - fw * 0.3, PT + len * 0.6, bot.x, PT + len); ctx.quadraticCurveTo(bot.x + fw * 0.3, PT + len * 0.6, bot.x + fw / 2, PT); ctx.closePath(); blob(ctx, '#ff8a3d', 5);
        ctx.beginPath(); ctx.moveTo(bot.x - fw * 0.28, PT); ctx.quadraticCurveTo(bot.x - fw * 0.15, PT + len * 0.4, bot.x, PT + len * 0.62); ctx.quadraticCurveTo(bot.x + fw * 0.15, PT + len * 0.4, bot.x + fw * 0.28, PT); ctx.closePath(); ctx.fillStyle = '#ffe14d'; ctx.fill();
      }
      // fins
      const fk = easeOutBack(clamp(k / 0.3, 0, 1));
      for (const s of [-1, 1]) {
        const ex = bot.x + s * bot.w / 2;
        ctx.beginPath(); ctx.moveTo(ex - s * 6, PT - BH * 1.6); ctx.lineTo(ex + s * 46 * S * fk + s * 10, PT + 6); ctx.lineTo(ex - s * 6, PT - 4); ctx.closePath();
        blob(ctx, shade(p.color, -0.3), 5);
      }
      blocks.forEach((b, j) => drawBlock(ctx, b.x, PT - j * BH, b.w, BH, b, t, { mood: 'happy' }));
      // nose cone
      const ck = easeOutBack(clamp(k / 0.35, 0, 1));
      const ty = PT - blocks.length * BH, cw = top.w + 10;
      ctx.save(); ctx.translate(top.x, ty); ctx.scale(ck, ck);
      ctx.beginPath(); ctx.moveTo(-cw / 2, 2); ctx.quadraticCurveTo(-cw * 0.42, -BH * 0.9, 0, -BH * 1.5); ctx.quadraticCurveTo(cw * 0.42, -BH * 0.9, cw / 2, 2); ctx.closePath();
      blob(ctx, '#e8483b', 6);
      circle(ctx, 0, -BH * 0.55, Math.min(18, cw * 0.12), '#bfe8ff', 4);
      ctx.restore();
      ctx.restore();
    }

    function drawColumn(ctx, p, t) {
      const cx = p.cx;
      // plinth
      shadow(ctx, cx, GROUND + 4, BW / 2 + 40, 14, 0.2);
      rr(ctx, cx - BW / 2 - 22, PT, BW + 44, PLINTH_H + 6, 12); blob(ctx, '#c98a4b', 7);
      rr(ctx, cx - BW / 2 - 22, PT, BW + 44, 14, [12, 12, 0, 0]); blob(ctx, p.color, 5);
      const ns = Math.min(p.launches, 5);
      for (let k = 0; k < ns; k++) star(ctx, cx + (k - (ns - 1) / 2) * 34 * Math.max(0.8, S), PT + 30, 13, '#ffd23f', 3.5);
      if (p.launches > 5) text(ctx, '×' + p.launches, cx + BW / 2 + 2, PT + 30, 24, '#fff', { lw: 5 });
      drawRocket(ctx, p, t);
      // tower
      const hN = p.blocks.length;
      p.blocks.forEach((b, j) => {
        const sway = p.sway * Math.sin(t * 13) * 8 * Math.pow((j + 1) / GOAL, 1.4);
        let sy = 1, sx = 1;
        if (b.land >= 0 && b.land < 0.6) { const q = Math.exp(-b.land * 9) * Math.cos(b.land * 32); sy = 1 - 0.22 * q; sx = 1 + 0.12 * q; }
        drawBlock(ctx, cx + b.x + b.snap + sway, PT - j * BH, b.w, BH, b, t, { sx, sy, mood: j === hN - 1 && p.state === 'slide' ? 'look' : 'happy' });
        if (j === hN - 1 && p.flash > 0) {
          ctx.save(); ctx.globalAlpha = p.flash; const g = (1 - p.flash) * 30;
          rr(ctx, cx + b.x - b.w / 2 - g, PT - (j + 1) * BH - g, b.w + g * 2, BH + g * 2, 16 + g);
          ctx.lineWidth = 8; ctx.strokeStyle = '#fff'; ctx.stroke(); ctx.restore();
        }
      });
      // rope + magnet + current block
      const tx = cx + p.x, c = p.cur;
      const ms = Math.max(0.75, S);
      if (c && (p.state === 'lower' || p.state === 'slide')) {
        ctx.beginPath(); ctx.moveTo(tx, TROLLEY_Y + 10); ctx.lineTo(tx, c.y - BH - 26 * ms); ctx.lineWidth = 5; ctx.strokeStyle = OL; ctx.stroke();
        drawBlock(ctx, tx, c.y, c.w, BH, c, t, { rot: p.wig, mood: 'look' });
        magnet(ctx, tx, c.y - BH + 2, ms);
      } else {
        ctx.beginPath(); ctx.moveTo(tx, TROLLEY_Y + 10); ctx.lineTo(tx, p.my - 26 * ms); ctx.lineWidth = 5; ctx.strokeStyle = OL; ctx.stroke();
        magnet(ctx, tx, p.my, ms);
        if (c && p.state === 'drop') drawBlock(ctx, cx + c.x, c.y, c.w, BH, c, t, { sy: 1.06, sx: 0.96, mood: 'scared' });
      }
      // the player's character cheering at the base
      const r = p.react, rk = r ? p.rt / p.rdur : 0;
      const o = { time: t, arms: 'down', squash: p.press * 0.5, jump: 0, tilt: 0, headTilt: 0 };
      if (r === 'cheer') { o.arms = 'cheer'; o.jump = Math.sin(Math.min(1, rk * 1.6) * Math.PI) * 46 * (CH / 250); }
      else if (r === 'launch') { o.arms = 'cheer'; o.jump = Math.abs(Math.sin(p.rt * 6)) * 44 * (CH / 250) * (1 - rk * 0.5); }
      else if (r === 'oops') { o.arms = 'up'; o.tilt = Math.sin(p.rt * 22) * 0.1 * (1 - rk); o.headTilt = 0.18; o.squash = Math.max(o.squash, 0.4 * (1 - rk)); }
      else if (p.state === 'slide') { o.arms = Math.sin(t * 0.7 + p.i * 2) > 0.7 ? 'wave' : 'down'; }
      critter(ctx, api.players[p.i].chef, p.critX, GROUND + 8, CH, o);
      if (r === 'oops') {
        const dx = p.critX + CH * 0.32, dy = GROUND - CH * 0.92 + rk * 30;
        ctx.save(); ctx.globalAlpha = 1 - rk;
        ctx.beginPath(); ctx.moveTo(dx, dy - 22); ctx.quadraticCurveTo(dx + 14, dy, dx, dy + 8); ctx.quadraticCurveTo(dx - 14, dy, dx, dy - 22); blob(ctx, '#8fd3ff', 4);
        ctx.restore();
      }
      if (n > 1) nameTag(ctx, api.players[p.i].name, p.critX, GROUND + 74, p.color, 28);
    }

    function drawRail(ctx) {
      // crane girder across the sky with one trolley per player
      rr(ctx, -20, RAIL_Y, W + 40, RAIL_H, 6); blob(ctx, '#ffd23f', 6);
      ctx.save(); rr(ctx, -20, RAIL_Y, W + 40, RAIL_H, 6); ctx.clip();
      ctx.beginPath();
      for (let x = -20; x < W + 40; x += 44) { ctx.moveTo(x, RAIL_Y + RAIL_H); ctx.lineTo(x + 22, RAIL_Y); ctx.lineTo(x + 44, RAIL_Y + RAIL_H); }
      ctx.lineWidth = 4; ctx.strokeStyle = 'rgba(59,36,22,.55)'; ctx.stroke();
      ctx.restore();
      for (const p of P) {
        const tx = p.cx + p.x, tw = 64 * Math.max(0.8, S);
        circle(ctx, tx - tw * 0.28, RAIL_Y + RAIL_H, 9, '#6b6f7a', 4);
        circle(ctx, tx + tw * 0.28, RAIL_Y + RAIL_H, 9, '#6b6f7a', 4);
        rr(ctx, tx - tw / 2, TROLLEY_Y + 2, tw, 22, 7); blob(ctx, p.color, 5);
        circle(ctx, tx, TROLLEY_Y + 14, 5, '#fff', 3);
      }
    }

    function drawFx(ctx, t, dt) {
      for (const q of puffs) {
        const k = q.life / q.max;
        ctx.globalAlpha = 0.85 * (1 - k);
        circle(ctx, q.x, q.y, q.r * (1 + k * 1.3), '#ffffff', 3);
      }
      ctx.globalAlpha = 1;
      for (const pc of pieces) {
        ctx.save(); ctx.globalAlpha = clamp(pc.a, 0, 1);
        ctx.translate(pc.x, pc.y); ctx.rotate(pc.rot);
        drawBlock(ctx, 0, pc.h / 2, pc.w, pc.h, pc, t, { plain: pc.w < 120, mood: 'scared' });
        ctx.restore();
      }
      fx.draw(ctx, dt);
      fl.draw(ctx, dt);
    }

    return {
      update(dt, t) {
        dt = Math.min(dt, 0.05);
        if (!started) { started = true; }
        for (const p of P) updatePlayer(p, dt);
        updateWorld(dt);
      },
      draw(ctx, t, dt) {
        dt = Math.min(dt || 0.016, 0.05);
        if (!started) { updateWorld(dt); for (const p of P) { p.press = Math.max(0, p.press - dt * 5); } }
        ctx.save();
        sh.apply(ctx, dt);
        drawBg(ctx, t);
        for (const p of P) drawColumn(ctx, p, t);
        drawFx(ctx, t, dt);
        drawRail(ctx);
        // first-time hint: the big button pulses over each player until they press
        for (const p of P) {
          if (p.pressed || t > 12) continue;
          const r = 40 * Math.max(0.75, CH / 250);
          pressCue(ctx, p.critX, GROUND - CH - r - 14 + Math.sin(t * 5) * 6, r, p.color, (Math.sin(t * 6) > 0.6 ? 1 : 0), t * 0.8);
        }
        ctx.restore();
      },
      press(i) {
        const p = P[i]; if (!p) return;
        p.press = 1; p.pressed = true;
        if (!started || !p.cur || !(p.state === 'slide' || (p.state === 'lower' && p.st > 0.3))) {
          tone({ f: 480, f2: 420, type: 'triangle', dur: 0.05, vol: 0.08 });
          return;
        }
        const c = p.cur;
        c.x = p.x; c.y0 = c.y; c.vy = 0;
        p.state = 'drop'; p.st = 0;
        p.mv = -240;
        tone({ f: 980, f2: 520, type: 'sine', dur: 0.09, vol: 0.13 });
        tone({ f: 1500, type: 'square', dur: 0.03, vol: 0.04 });
      },
      release() {},
      bot(i, t, dt) {
        const p = P[i];
        if (!p || !started || !p.cur || p.state !== 'slide') { if (p) p.botPrev = null; return false; }
        const ref = refBlock(p);
        const target = ref.x + p.botErr * (p.vel >= 0 ? 1 : -1);
        const diff = p.x - target;
        const go = p.st > p.botWait && p.botPrev != null && (diff === 0 || Math.sign(diff) !== Math.sign(p.botPrev));
        p.botPrev = diff;
        return go;
      },
      scores() { return score; },
      phone() { return { label: 'להפיל!', icon: 'check' }; },
      result() {
        const total = score.reduce((a, b) => a + b, 0);
        const stars = starsFrom(total, PER_PLAYER_2 * n, PER_PLAYER_3 * n);
        const fl3 = total === 1 ? 'קומה אחת' : `${total} קומות`;
        return { stars, line: n === 1 ? `בנית מגדלים של ${fl3}!` : `בניתם מגדלים של ${fl3}!` };
      },
    };
  },
};

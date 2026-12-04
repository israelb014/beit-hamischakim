// זיקוקים — cooperative timing under a night sky. Each player's launcher fires a rocket; press when it
// reaches the glowing ring at the top of its flight: perfect = a huge multi-colour show (+3), good (+2),
// early/late = a small pop (+1). Every firework sends sparks that light windows in the city; when the
// whole city is lit there is a big finale, the city dims again and a new string of festival lights stays.
import { OL, W, H, TAU, rand, pick, clamp, lerp, ease, easeOutBack, rr, blob, circle, text, critter, pressCue, floaters, shaker, shade, starsFrom, lanes, sfx } from './kit.js';

const STREET = 985;          // top of the street / bottom of the front buildings
const MAX_SKY = 460;         // particle caps (weak Android TV boxes)
const MAX_FRONT = 150;
const MAX_SMOKE = 36;
const MAX_SPARKS = 40;
const FIRE = ['#ff5d8f', '#ffd23f', '#4cc9f0', '#7dff8f', '#c08cff', '#ff9a3d', '#ffffff', '#ffcf6a', '#ff4d4d'];

// ------------------------------------------------------------- small helpers
function hexA(hex, a) {
  const n = parseInt(hex.slice(1), 16);
  return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${a})`;
}
function mkCanvas(w, h) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  return c;
}
// soft glowing dot (white core, coloured halo) – drawn with 'lighter'
const spriteCache = new Map();
function glow(color) {
  let c = spriteCache.get(color);
  if (c) return c;
  c = mkCanvas(64, 64);
  const g = c.getContext('2d');
  const gr = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  gr.addColorStop(0, 'rgba(255,255,255,1)');
  gr.addColorStop(0.14, hexA(shade(color, 0.6), 1));
  gr.addColorStop(0.3, hexA(color, 0.85));
  gr.addColorStop(0.55, hexA(color, 0.25));
  gr.addColorStop(1, hexA(color, 0));
  g.fillStyle = gr; g.fillRect(0, 0, 64, 64);
  spriteCache.set(color, c);
  return c;
}
// soft flash (no hard core) for the burst light-up
function flashSpr(color) {
  const key = 'F' + color;
  let c = spriteCache.get(key);
  if (c) return c;
  c = mkCanvas(64, 64);
  const g = c.getContext('2d');
  const gr = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  gr.addColorStop(0, 'rgba(255,255,255,.55)');
  gr.addColorStop(0.25, hexA(color, 0.3));
  gr.addColorStop(1, hexA(color, 0));
  g.fillStyle = gr; g.fillRect(0, 0, 64, 64);
  spriteCache.set(key, c);
  return c;
}
function gauss() { return (Math.random() + Math.random() + Math.random() - 1.5) / 0.75; }

// particle pool: plain objects, swap-remove, hard cap. Simulated in draw() (purely visual).
function pool(max) {
  const list = [];
  return {
    list,
    add(x, y, vx, vy, o) {
      if (list.length >= max) return null;
      const p = { x, y, vx, vy, tx: x, ty: y, life: 0, max: o.max || 1, col: o.col || '#fff', size: o.size || 10, drag: o.drag ?? 2.4, g: o.g ?? 100, glit: !!o.glit, trail: o.trail !== false, delay: o.delay || 0 };
      list.push(p);
      return p;
    },
    step(dt) {
      for (let k = list.length - 1; k >= 0; k--) {
        const p = list[k];
        if (p.delay > 0) { p.delay -= dt; continue; }
        p.life += dt;
        if (p.life >= p.max) { list[k] = list[list.length - 1]; list.pop(); continue; }
        const d = Math.exp(-p.drag * dt);
        p.vx *= d; p.vy = p.vy * d + p.g * dt;
        p.x += p.vx * dt; p.y += p.vy * dt;
        const f = Math.min(1, dt * 7);
        p.tx += (p.x - p.tx) * f; p.ty += (p.y - p.ty) * f;
      }
    },
    draw(ctx) {
      if (!list.length) return;
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.lineCap = 'round';
      // streaks, batched by colour (one stroke per colour)
      const byCol = new Map();
      for (const p of list) {
        if (!p.trail || p.delay > 0) continue;
        let a = byCol.get(p.col);
        if (!a) { a = []; byCol.set(p.col, a); }
        a.push(p);
      }
      for (const [col, a] of byCol) {
        ctx.beginPath();
        for (const p of a) { ctx.moveTo(p.tx, p.ty); ctx.lineTo(p.x, p.y); }
        ctx.globalAlpha = 0.75;
        ctx.strokeStyle = col; ctx.lineWidth = 5; ctx.stroke();
      }
      // heads
      for (const p of list) {
        if (p.delay > 0) continue;
        const k = p.life / p.max;
        let a = k < 0.6 ? 1 : 1 - (k - 0.6) / 0.4;
        let s = p.size * 1.9 * (1.15 - 0.55 * k);
        if (p.glit && k > 0.45) { if (Math.random() < 0.45) continue; s *= 1.5; a = 1; }
        ctx.globalAlpha = a;
        ctx.drawImage(glow(p.col), p.x - s, p.y - s, s * 2, s * 2);
      }
      ctx.restore();
    },
  };
}

// burst shapes: arrays of [dx, dy] with |d| <= ~1
function shapePoints(style, n) {
  const pts = [];
  if (style === 'ring') {
    const tilt = rand(0, Math.PI), sq = rand(0.35, 0.7);
    for (let i = 0; i < n; i++) {
      const a = (i / n) * TAU, x = Math.cos(a), y = Math.sin(a) * sq;
      pts.push([x * Math.cos(tilt) - y * Math.sin(tilt), x * Math.sin(tilt) + y * Math.cos(tilt)]);
    }
  } else if (style === 'heart') {
    for (let i = 0; i < n; i++) {
      const a = (i / n) * TAU, s = Math.sin(a);
      pts.push([(16 * s * s * s) / 17, -(13 * Math.cos(a) - 5 * Math.cos(2 * a) - 2 * Math.cos(3 * a) - Math.cos(4 * a)) / 17]);
    }
  } else if (style === 'smiley') {
    const rim = Math.round(n * 0.55);
    for (let i = 0; i < rim; i++) { const a = (i / rim) * TAU; pts.push([Math.cos(a), Math.sin(a)]); }
    for (const ex of [-0.36, 0.36]) for (let k = 0; k < 4; k++) pts.push([ex + Math.cos(k * 1.57) * 0.07, -0.3 + Math.sin(k * 1.57) * 0.07]);
    const m = n - pts.length;
    for (let i = 0; i < m; i++) { const a = lerp(0.18, 0.82, i / Math.max(1, m - 1)) * Math.PI; pts.push([Math.cos(a) * 0.56, 0.02 + Math.sin(a) * 0.56]); }
  } else if (style === 'star') {
    const rot = rand(-0.3, 0.3), per = Math.max(2, Math.round(n / 10));
    const v = [];
    for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + rot + (i * Math.PI) / 5, r = i % 2 ? 0.42 : 1; v.push([Math.cos(a) * r, Math.sin(a) * r]); }
    for (let i = 0; i < 10; i++) { const [x0, y0] = v[i], [x1, y1] = v[(i + 1) % 10]; for (let k = 0; k < per; k++) pts.push([lerp(x0, x1, k / per), lerp(y0, y1, k / per)]); }
  } else { // peony / chrys / willow: a filled sphere
    for (let i = 0; i < n; i++) { const a = rand(0, TAU), m = Math.pow(Math.random(), 0.35); pts.push([Math.cos(a) * m, Math.sin(a) * m]); }
  }
  return pts;
}

// ------------------------------------------------------------- the game
export default {
  id: 'fireworks',
  title: 'זיקוקים',
  color: '#ff5d8f',
  how: 'לוחצים כשהזיקוק מגיע לעיגול – והעיר נדלקת!',
  duration: 70,
  music: 'night',
  icon: `<svg viewBox="0 0 200 200"><circle cx="100" cy="100" r="92" fill="#2a2468"/><g stroke-linecap="round" stroke-width="9"><path d="M100 78 L100 30 M100 78 L134 44 M100 78 L148 78 M100 78 L134 112 M100 78 L66 112 M100 78 L52 78 M100 78 L66 44" stroke="#3b2416" stroke-width="17"/><path d="M100 78 L100 30" stroke="#ffd23f"/><path d="M100 78 L134 44" stroke="#ff5d8f"/><path d="M100 78 L148 78" stroke="#4cc9f0"/><path d="M100 78 L134 112" stroke="#7dff8f"/><path d="M100 78 L66 112" stroke="#ffd23f"/><path d="M100 78 L52 78" stroke="#ff5d8f"/><path d="M100 78 L66 44" stroke="#c08cff"/></g><circle cx="100" cy="78" r="13" fill="#fff" stroke="#3b2416" stroke-width="6"/><g stroke="#3b2416" stroke-width="7" stroke-linejoin="round"><rect x="22" y="132" width="44" height="58" rx="6" fill="#5a4a9e"/><rect x="62" y="150" width="40" height="40" rx="6" fill="#3f5a9a"/><rect x="132" y="126" width="46" height="64" rx="6" fill="#6b4a8f"/><path d="M98 190 L98 150 L122 128 L146 150 L146 190 Z" fill="#4b3f8f"/></g><g fill="#ffd96a" stroke="#3b2416" stroke-width="3"><rect x="32" y="144" width="11" height="13" rx="2"/><rect x="47" y="144" width="11" height="13" rx="2"/><rect x="142" y="140" width="11" height="13" rx="2"/><rect x="157" y="160" width="11" height="13" rx="2"/><rect x="113" y="158" width="18" height="18" rx="3"/></g><circle cx="40" cy="40" r="7" fill="#fff"/><circle cx="168" cy="52" r="5" fill="#fff"/><circle cx="170" cy="96" r="4" fill="#ffd23f"/></svg>`,

  create(api) {
    const n = api.players.length;
    const easy = api.easy !== false;
    const tone = api.tone, noise = api.noise;
    const xs = n === 1 ? [W / 2] : lanes(n, n === 2 ? 300 : 110);
    const sc = n === 1 ? 1.3 : n === 2 ? 1.12 : 0.92;          // launcher/rocket scale
    const charH = n === 1 ? 320 : n === 2 ? 260 : 215;
    const FEET = 1052;
    const T = easy ? 2.35 : 1.7;                                  // rise time to the peak (s)
    const GAP = easy ? 0.75 : 0.45;
    const FUSE = 0.5;
    const PW = easy ? 0.13 : 0.075;                               // perfect window (in flight-phase units)
    const GW = easy ? 0.33 : 0.21;                                // good window
    const ringR = (easy ? 74 : 60) * (n === 1 ? 1.15 : n === 2 ? 1.05 : 0.95);

    const sky = pool(MAX_SKY), front = pool(MAX_FRONT);
    const smoke = [], flashes = [], sparks = [];
    const fl = floaters();
    const smokeSpr = mkCanvas(64, 64);
    {
      const g = smokeSpr.getContext('2d');
      const gr = g.createRadialGradient(32, 32, 0, 32, 32, 32);
      gr.addColorStop(0, 'rgba(185,170,230,.55)'); gr.addColorStop(0.6, 'rgba(160,145,210,.25)'); gr.addColorStop(1, 'rgba(150,135,200,0)');
      g.fillStyle = gr; g.fillRect(0, 0, 64, 64);
    }
    const shake = shaker();
    let skyGlow = 0, skyGlowCol = '#ffffff';
    let simT = 0;

    // ---------------------------------------------------------- scenery (pre-rendered once)
    let seed = 1234567;
    const srand = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
    const BCOL = ['#5a4a9e', '#3f5a9a', '#6b4a8f', '#4b3f8f', '#2f5d8a', '#5e3f7a', '#4a5aa8'];
    const buildings = [], windows = [];
    {
      let x = -30, k = 0;
      while (x < W + 10) {
        const w = 170 + srand() * 110;
        const h = 175 + srand() * 170;
        const roof = ['flat', 'gable', 'dome', 'flat', 'tower', 'gable'][k % 6];
        const b = { x, w, top: STREET - h, h, col: BCOL[k % BCOL.length], roof };
        buildings.push(b);
        const cols = Math.max(1, Math.floor((w - 36) / 60)), rows = Math.min(3, Math.max(1, Math.floor((h - 60) / 78)));
        const gx = (w - cols * 60) / 2 + 13;
        for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
          const wx = x + gx + c * 60, wy = b.top + 34 + r * 78;
          if (wx < 6 || wx + 34 > W - 6) continue;
          windows.push({ x: wx, y: wy, w: 34, h: 44, on: false, lit: 0, flash: 0, warm: srand() < 0.75 ? '#ffd96a' : pick(['#ffb3d1', '#aee9ff', '#ffe9a8']) });
        }
        x += w + 4 + srand() * 18;
        k++;
      }
    }
    const WIN = windows.length;
    // windows lit per team point: the bot reaches a finale roughly every ~15 s
    const winPerPt = WIN / ((easy ? 11 : 13) * n);

    const bg = mkCanvas(W, H);
    {
      const g = bg.getContext('2d');
      const gr = g.createLinearGradient(0, 0, 0, STREET);
      gr.addColorStop(0, '#070b2e'); gr.addColorStop(0.45, '#15195a'); gr.addColorStop(0.8, '#33277a'); gr.addColorStop(1, '#5b3f8c');
      g.fillStyle = gr; g.fillRect(0, 0, W, H);
      for (let i = 0; i < 170; i++) {
        const sx = srand() * W, sy = srand() * 640, r = srand() < 0.15 ? 2.6 : 1.4;
        g.globalAlpha = 0.35 + srand() * 0.55;
        g.beginPath(); g.arc(sx, sy, r, 0, TAU); g.fillStyle = '#fff'; g.fill();
      }
      g.globalAlpha = 1;
      // far skyline silhouettes
      let x = -20;
      while (x < W) {
        const w = 70 + srand() * 120, h = 260 + srand() * 230;
        g.fillStyle = '#271f5c';
        g.fillRect(x, STREET - h, w, h);
        if (srand() < 0.4) { g.fillRect(x + w / 2 - 3, STREET - h - 40, 6, 40); }
        g.fillStyle = 'rgba(255,217,106,.35)';
        for (let yy = STREET - h + 20; yy < STREET - 40; yy += 34) for (let xx = x + 12; xx < x + w - 14; xx += 26) if (srand() < 0.12) g.fillRect(xx, yy, 10, 14);
        x += w + srand() * 10;
      }
    }
    const city = mkCanvas(W, H - 560);
    const CY = 560;
    {
      const g = city.getContext('2d');
      g.translate(0, -CY);
      g.lineJoin = 'round';
      for (const b of buildings) {
        const { x, w, top } = b;
        // roof first so the body outline sits on top
        if (b.roof === 'gable') {
          g.beginPath(); g.moveTo(x - 14, top + 6); g.lineTo(x + w / 2, top - w * 0.36); g.lineTo(x + w + 14, top + 6); g.closePath(); blob(g, shade(b.col, -0.3), 7);
          rr(g, x + w * 0.68, top - w * 0.3, 26, 50, 4); blob(g, shade(b.col, -0.15), 5);
        } else if (b.roof === 'dome') {
          g.beginPath(); g.arc(x + w / 2, top + 4, w * 0.3, Math.PI, 0); g.closePath(); blob(g, shade(b.col, -0.25), 7);
          g.beginPath(); g.moveTo(x + w / 2, top + 4 - w * 0.3); g.lineTo(x + w / 2, top - w * 0.3 - 34); g.lineWidth = 6; g.strokeStyle = OL; g.stroke();
          circle(g, x + w / 2, top - w * 0.3 - 38, 9, '#ffd23f', 4);
        } else if (b.roof === 'tower') {
          rr(g, x + w * 0.22, top - 70, w * 0.56, 80, 8); blob(g, shade(b.col, -0.12), 7);
          g.beginPath(); g.moveTo(x + w / 2, top - 70); g.lineTo(x + w / 2, top - 140); g.lineWidth = 6; g.strokeStyle = OL; g.stroke();
          circle(g, x + w / 2, top - 144, 8, '#ff5d8f', 4);
        }
        rr(g, x, top, w, STREET - top + 10, 10); blob(g, b.col, 7);
        if (b.roof === 'flat') { rr(g, x - 10, top - 14, w + 20, 22, 6); blob(g, shade(b.col, -0.3), 6); }
        // soft highlight stripe
        g.fillStyle = 'rgba(255,255,255,.07)'; g.fillRect(x + 10, top + 12, 14, STREET - top - 20);
      }
      for (const wn of windows) { rr(g, wn.x, wn.y, wn.w, wn.h, 7); blob(g, '#231c48', 4); }
      // doors
      for (const b of buildings) { if (b.w > 190) { rr(g, b.x + b.w / 2 - 22, STREET - 62, 44, 64, [20, 20, 0, 0]); blob(g, shade(b.col, -0.45), 5); } }
      // street
      g.fillStyle = '#2a2350'; g.fillRect(0, STREET, W, H - STREET);
      g.fillStyle = '#3a3168'; g.fillRect(0, STREET, W, 22);
      g.beginPath(); g.moveTo(0, STREET); g.lineTo(W, STREET); g.lineWidth = 7; g.strokeStyle = OL; g.stroke();
      g.fillStyle = 'rgba(255,255,255,.08)';
      for (let x = 30; x < W; x += 150) g.fillRect(x, 1040, 80, 10);
    }

    // twinkling sparkle-stars (dynamic) and a moon
    const twinkles = Array.from({ length: 20 }, (_, i) => ({ x: 80 + srand() * (W - 160), y: 130 + srand() * 420, r: 7 + srand() * 7, ph: srand() * TAU, sp: 1.2 + srand() * 2 }));
    // the moon sits between launchers so it never hides a target ring
    const MOON = { x: 230, y: 225, r: 74 };
    let shooting = null, nextShoot = 4;

    // festival light strands (one more after each finale)
    const strands = [0, 1, 2].map((k) => ({ y: [748, 806, 690][k], sag: 46, on: 0, cols: [['#ff5d8f', '#ffd23f', '#4cc9f0', '#7dff8f'], ['#ffd23f', '#c08cff', '#ff9a3d'], ['#4cc9f0', '#ff5d8f', '#ffffff']][k] }));
    let strandCount = 0;

    // ---------------------------------------------------------- players
    const P = api.players.map((pl, i) => {
      const lx = xs[i] - (n === 1 ? 70 : 52 * sc);
      const cx = xs[i] + (n === 1 ? 150 : 100 * sc);
      return {
        i, chef: pl.chef, color: pl.color, lx, cx,
        tubeTop: FEET - 150 * sc,
        peakY: n === 1 ? 375 : n === 2 ? 350 + (i % 2) * 40 : (i % 2 ? 400 : 310),
        state: 'wait', timer: 0.6 + i * 0.55, u: 0, bend: 0, px: lx, nextAt: 0,
        rx: lx, ry: 0, rang: 0, done: false, botAt: 1,
        squash: 0, cheer: 0, cheerKind: 'down', hop: 0, tubeKick: 0, pressedFlash: 0,
        score: 0, perfects: 0, ringFlash: 0, ringFlashCol: '#fff', lastQ: '',
      };
    });
    if (n >= 3) MOON.x = (P[n - 1].lx + P[n - 2].lx) / 2, MOON.y = 200, MOON.r = 66;
    let total = 0, fwCount = 0, acc = 0, finales = 0;
    let finaleT = -1, finaleQueue = [];
    let litCount = 0;
    let lastBurst = { x: W / 2, y: 350, col: '#ffd23f' };
    // team goals for 2★ / 3★ (bot ≈ 50 points per player in easy mode)
    const per = easy ? [8, 25, 38] : [10, 32, 48];
    const goals = per.map((g) => Math.round(g * n));

    function rocketPos(p, u) {
      const D = p.tubeTop - p.peakY;
      if (u <= 1) return [p.lx + p.bend * Math.sin(u * Math.PI / 2), p.tubeTop - D * (1 - Math.pow(1 - u, 1.6))];
      const v = u - 1;
      return [p.lx + p.bend + p.bend * 0.5 * v, p.peakY + D * 1.1 * v * v];
    }

    function launch(p) {
      p.state = 'fly'; p.u = 0; p.done = false;
      p.bend = (Math.random() < 0.5 ? -1 : 1) * rand(15, n === 1 ? 70 : 40);
      p.px = p.lx + p.bend;
      p.nextAt = T * 1.12 + GAP;  // fixed rhythm: pressing early does not speed things up
      p.timer = 0;
      p.tubeKick = 1;
      // bot: mostly near the peak, sometimes a bit early
      const early = Math.random() < (api.demo ? 0.08 : 0.13);
      p.botAt = early ? rand(0.6, 0.78) : clamp(1 + gauss() * 0.07, 0.8, 1.22);
      const [x, y] = rocketPos(p, 0);
      for (let k = 0; k < 7; k++) addSmoke(x + rand(-30, 30), y + rand(0, 30), rand(22, 40) * sc, rand(-40, 40), rand(-60, -10));
      for (let k = 0; k < 10; k++) front.add(x, y, rand(-260, 260), rand(-220, 30), { col: pick(['#ffcf6a', '#ff9a3d', '#fff']), size: 7, max: rand(0.3, 0.5), g: 600, drag: 3, trail: false });
      const pit = rand(0.92, 1.08);
      noise({ dur: 0.4, vol: 0.18, type: 'bandpass', f: 500, f2: 2800, q: 1.4 });
      tone({ f: 140, f2: 70, type: 'sine', dur: 0.14, vol: 0.28 });
      tone({ f: 1250 * pit, f2: 2500 * pit, type: 'sine', dur: T * 0.95, vol: 0.035, at: 0.05 });
    }

    function addSmoke(x, y, r, vx, vy) {
      if (smoke.length >= MAX_SMOKE) smoke.shift();
      smoke.push({ x, y, r, vx, vy, life: 0, max: rand(1.8, 3) });
    }

    function burst(x, y, kind, base, style) {
      // kind: 'perfect' | 'good' | 'small' | 'fizzle' | 'finale'
      if (kind !== 'finale' && kind !== 'fizzle') lastBurst = { x, y, col: base };
      const big = kind === 'perfect' || kind === 'finale';
      const R = kind === 'fizzle' ? 40 : kind === 'small' ? 95 : kind === 'good' ? (n >= 3 ? 190 : 220) : (n >= 3 ? 280 : n === 2 ? 310 : 340);
      const drag = 2.3;
      const v0 = R * drag;
      let cols;
      if (kind === 'fizzle') cols = ['#ffcf6a'];
      else if (kind === 'small') cols = [base, '#ffffff'];
      else if (kind === 'good') cols = [base, pick(['#ffd23f', '#ffffff', '#4cc9f0'])];
      else { const a = FIRE.filter((c) => c !== base); cols = [base, pick(a), pick(a)]; }
      if (!style) style = kind === 'good' ? pick(['peony', 'ring', 'chrys']) : big ? pick(['peony', 'ring', 'heart', 'smiley', 'willow', 'star', 'chrys', 'heart']) : 'peony';
      const N = kind === 'fizzle' ? 10 : kind === 'small' ? 24 : kind === 'good' ? 58 : style === 'smiley' ? 64 : style === 'willow' ? 64 : 84;
      const pts = shapePoints(style, N);
      const shaped = style === 'ring' || style === 'heart' || style === 'smiley' || style === 'star';
      const g = style === 'willow' ? 190 : shaped ? 45 : kind === 'small' || kind === 'fizzle' ? 220 : 110;
      const life = kind === 'fizzle' ? 0.5 : kind === 'small' ? 0.85 : kind === 'good' ? 1.45 : style === 'willow' ? 2.6 : 1.9;
      const size = kind === 'fizzle' ? 6 : kind === 'small' ? 9 : kind === 'good' ? 11 : 13;
      pts.forEach(([dx, dy], k) => {
        const col = style === 'willow' ? (k % 5 ? '#ffcf6a' : base) : style === 'smiley' ? (k % 4 ? '#ffd23f' : base) : cols[k % cols.length];
        const j = shaped ? 1 : rand(0.92, 1.05);
        sky.add(x, y, dx * v0 * j, dy * v0 * j, { col, size: size * (shaped ? 1.05 : rand(0.85, 1.15)), max: life * rand(0.85, 1.12), drag: style === 'willow' ? 1.9 : drag, g, glit: big && (style === 'chrys' || style === 'peony' || k % 3 === 0) });
      });
      if (big && (style === 'peony' || style === 'ring' || style === 'heart')) {
        // inner core in a second colour
        const core = shapePoints('peony', 24);
        for (const [dx, dy] of core) sky.add(x, y, dx * v0 * 0.45, dy * v0 * 0.45, { col: cols[1], size: 10, max: 1.2, drag, g: 80 });
      }
      if (kind !== 'fizzle') {
        flashes.push({ x, y, r: R * (big ? 1.5 : 1.1), life: 0, max: big ? 0.45 : 0.3, col: cols[0] });
        if (flashes.length > 10) flashes.shift();
        for (let k = 0; k < (big ? 5 : 2); k++) addSmoke(x + rand(-R, R) * 0.4, y + rand(-R, R) * 0.4, rand(50, 90) * (big ? 1.4 : 1), rand(-20, 20), rand(-10, 15));
        skyGlow = Math.min(1, skyGlow + (big ? 0.9 : kind === 'good' ? 0.45 : 0.15)); skyGlowCol = cols[0];
      }
    }

    function lightWindows(fromX, fromY, count, col) {
      for (let c = 0; c < count; c++) {
        // the closest dark window to the burst
        let best = null, bd = 1e12;
        for (const w of windows) {
          if (w.on) continue;
          const d = Math.abs(w.x - fromX) + Math.abs(w.y - fromY) * 0.3 + Math.random() * 120;
          if (d < bd) { bd = d; best = w; }
        }
        if (!best) return;
        best.on = true; litCount++;
        if (sparks.length < MAX_SPARKS) sparks.push({ x0: fromX + rand(-40, 40), y0: fromY + rand(-40, 40), w: best, t: -c * 0.07, dur: rand(0.55, 0.8), col, bend: rand(-260, 260) });
        else { best.lit = 1; best.flash = 1; }
      }
    }

    function explode(p) {
      const d = p.u - 1;
      const ad = Math.abs(d);
      const q = ad <= PW ? 'perfect' : ad <= GW ? 'good' : 'small';
      const pts = q === 'perfect' ? 3 : q === 'good' ? 2 : 1;
      const [x, y] = rocketPos(p, p.u);
      p.done = true; p.state = 'boom'; p.lastQ = q;
      p.score += pts; total += pts; fwCount++;
      burst(x, y, q, p.color);
      fl.add('+' + pts, x, y - (q === 'perfect' ? 30 : 10), q === 'perfect' ? '#ffd23f' : q === 'good' ? '#fff' : shade(p.color, 0.4), q === 'perfect' ? 96 : q === 'good' ? 76 : 56);
      p.ringFlash = 1; p.ringFlashCol = q === 'perfect' ? '#ffd23f' : q === 'good' ? '#ffffff' : p.color;
      if (q === 'perfect') {
        p.perfects++; p.cheer = 1.7; p.cheerKind = 'cheer'; p.hop = 1;
        shake.kick(n === 1 ? 14 : 9);
        tone({ f: 105, f2: 36, type: 'sine', dur: 0.75, vol: 0.55 });
        noise({ dur: 0.9, vol: 0.5, type: 'lowpass', f: 900, f2: 160 });
        tone({ f: 1568, type: 'triangle', dur: 0.4, vol: 0.09, at: 0.06 });
        tone({ f: 2093, type: 'sine', dur: 0.6, vol: 0.07, at: 0.12 });
        for (let k = 0; k < 9; k++) noise({ dur: 0.035, vol: 0.11, type: 'highpass', f: 4500, at: 0.65 + Math.random() * 0.9 });
      } else if (q === 'good') {
        p.cheer = 1.1; p.cheerKind = 'up'; p.hop = 0.6;
        shake.kick(5);
        tone({ f: 150, f2: 50, type: 'sine', dur: 0.45, vol: 0.45 });
        noise({ dur: 0.5, vol: 0.32, type: 'lowpass', f: 1300, f2: 300 });
        tone({ f: 1175, type: 'triangle', dur: 0.3, vol: 0.08, at: 0.05 });
      } else {
        p.cheer = 0.5; p.cheerKind = 'wave';
        tone({ f: 540, f2: 260, type: 'triangle', dur: 0.1, vol: 0.25 });
        noise({ dur: 0.09, vol: 0.16, type: 'highpass', f: 2500 });
      }
      acc += pts * winPerPt;
    }

    function fizzle(p) {
      const [x, y] = rocketPos(p, p.u);
      p.done = true; p.state = 'boom'; p.lastQ = 'fizzle';
      burst(x, y, 'fizzle', p.color);
      noise({ dur: 0.35, vol: 0.07, type: 'highpass', f: 3000, f2: 800 });
      tone({ f: 620, f2: 300, type: 'sine', dur: 0.2, vol: 0.05 });
      p.timer = Math.max(p.timer, p.nextAt - 0.35);
    }

    function startFinale() {
      finaleT = 0; finales++;
      finaleQueue = [];
      const cnt = n === 1 ? 7 : 8;
      for (let k = 0; k < cnt; k++) finaleQueue.push({ at: 0.15 + k * 0.32 + rand(0, 0.12), x: lerp(260, W - 260, (k * 0.618 + 0.13) % 1), y: rand(250, 470) });
      sfx.fanfare();
      for (const p of P) { p.cheer = 3; p.cheerKind = 'cheer'; p.hop = 1; }
    }

    // ---------------------------------------------------------- update (logic)
    function update(dt, t) {
      for (const p of P) {
        p.squash = Math.max(0, p.squash - dt * 5);
        p.tubeKick = Math.max(0, p.tubeKick - dt * 4);
        p.pressedFlash = Math.max(0, p.pressedFlash - dt * 4);
        p.ringFlash = Math.max(0, p.ringFlash - dt * 2.2);
        p.hop = Math.max(0, p.hop - dt * 1.6);
        if (p.cheer > 0) p.cheer -= dt;
        if (p.state === 'wait') {
          p.timer -= dt;
          if (p.timer <= 0) { p.state = 'fuse'; p.timer = FUSE; tone({ f: 2400, type: 'square', dur: 0.03, vol: 0.03 }); }
        } else if (p.state === 'fuse') {
          p.timer -= dt;
          if (Math.random() < dt * 30) front.add(p.lx + rand(-6, 6), p.tubeTop - 30 * sc, rand(-90, 90), rand(-160, -40), { col: pick(['#ffd23f', '#fff', '#ff9a3d']), size: 6, max: 0.3, g: 400, drag: 2, trail: false });
          if (p.timer <= 0) launch(p);
        } else if (p.state === 'fly') {
          p.u += dt / T;
          p.timer += dt;
          const [x, y] = rocketPos(p, p.u), [x2, y2] = rocketPos(p, p.u + 0.01);
          p.rx = x; p.ry = y;
          // lean along the path while rising; tip over slowly once it starts to fall
          p.rang = p.u <= 1 ? clamp(Math.atan2(x2 - x, Math.max(1e-3, y - y2) * 3), -0.45, 0.45) : Math.sign(p.bend) * Math.min(2.6, 0.3 + (p.u - 1) * 6);
          if (Math.random() < dt * 40) front.add(x + rand(-4, 4), y + 30 * sc, rand(-50, 50), rand(20, 90), { col: pick(['#ffd23f', '#ff9a3d', '#ffffff', p.color]), size: rand(5, 9), max: rand(0.35, 0.6), g: 120, drag: 2.2, trail: false });
          if (p.u >= 1.42) fizzle(p);
        } else if (p.state === 'boom') {
          p.timer += dt;
          if (p.timer >= p.nextAt) { p.state = 'wait'; p.timer = 0; }
        }
      }
      // sparks fly from the bursts to the windows
      for (let k = sparks.length - 1; k >= 0; k--) {
        const s = sparks[k];
        s.t += dt;
        if (s.t >= s.dur) {
          s.w.lit = 1; s.w.flash = 1;
          tone({ f: [1047, 1175, 1319, 1568, 1760, 2093][Math.floor(Math.random() * 6)], type: 'sine', dur: 0.12, vol: 0.05 });
          sparks.splice(k, 1);
        }
      }
      for (const w of windows) w.flash = Math.max(0, w.flash - dt * 2.5);
      // light new windows from accumulated team points (not during the finale)
      if (finaleT < 0) {
        const want = Math.floor(acc);
        if (want > 0) {
          acc -= want;
          const src = lastBurst;
          lightWindows(src.x, src.y, want, src.col);
        }
        if (litCount >= WIN && !sparks.length) startFinale();
      } else {
        finaleT += dt;
        for (let k = finaleQueue.length - 1; k >= 0; k--) {
          const f = finaleQueue[k];
          if (finaleT >= f.at) {
            finaleQueue.splice(k, 1);
            burst(f.x, f.y, 'finale', pick(FIRE));
            tone({ f: 95, f2: 34, type: 'sine', dur: 0.6, vol: 0.4 });
            noise({ dur: 0.7, vol: 0.35, type: 'lowpass', f: 800, f2: 150 });
            shake.kick(8);
          }
        }
        if (finaleT > 3.4 && litCount > 0) {
          // dim the city again, one window after another (right to left)
          const order = (finaleT - 3.4) / 0.9;
          for (const w of windows) if (w.on && (W - w.x) / W < order) { w.on = false; w.lit = 0; litCount--; }
        }
        if (finaleT > 3.4 && strandCount < finales && strandCount < strands.length) strandCount++;
        if (finaleT > 4.5) { finaleT = -1; for (const w of windows) { w.on = false; w.lit = 0; } litCount = 0; }
      }
      for (let k = 0; k < strandCount; k++) strands[k].on = Math.min(1, strands[k].on + dt * 0.8);
    }
    // ---------------------------------------------------------- drawing
    function drawMoon(ctx, t) {
      const { x, y, r } = MOON;
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.globalAlpha = 0.35;
      const gs = r * 3.2;
      ctx.drawImage(glow('#fff3c4'), x - gs, y - gs, gs * 2, gs * 2);
      ctx.restore();
      circle(ctx, x, y, r, '#fff3c4', 7);
      ctx.fillStyle = 'rgba(214,190,120,.45)';
      ctx.beginPath(); ctx.arc(x + 30, y - 32, 13, 0, TAU); ctx.arc(x - 38, y + 30, 9, 0, TAU); ctx.arc(x + 40, y + 28, 7, 0, TAU); ctx.fill();
      // sleepy face; opens its eyes in the finale
      const wow = finaleT >= 0 ? 1 : 0;
      ctx.lineWidth = 5; ctx.strokeStyle = OL; ctx.lineCap = 'round';
      for (const ex of [-24, 22]) {
        if (wow) { ctx.beginPath(); ctx.arc(x + ex, y - 6, 8, 0, TAU); ctx.fillStyle = OL; ctx.fill(); }
        else { ctx.beginPath(); ctx.arc(x + ex, y - 8, 9, 0.15 * Math.PI, 0.85 * Math.PI); ctx.stroke(); }
      }
      ctx.fillStyle = 'rgba(255,120,150,.45)';
      ctx.beginPath(); ctx.ellipse(x - 40, y + 12, 11, 7, 0, 0, TAU); ctx.ellipse(x + 38, y + 12, 11, 7, 0, 0, TAU); ctx.fill();
      ctx.beginPath();
      if (wow) { ctx.ellipse(x, y + 22, 12, 14, 0, 0, TAU); ctx.fillStyle = OL; ctx.fill(); }
      else { ctx.arc(x, y + 10, 16 + Math.min(3, finales) * 3, 0.2 * Math.PI, 0.8 * Math.PI); ctx.stroke(); }
    }

    function drawTwinkles(ctx, t) {
      ctx.save();
      for (const s of twinkles) {
        const k = 0.5 + 0.5 * Math.sin(t * s.sp + s.ph);
        const r = s.r * (0.4 + 0.6 * k);
        ctx.globalAlpha = 0.4 + 0.6 * k;
        ctx.beginPath();
        ctx.moveTo(s.x, s.y - r); ctx.quadraticCurveTo(s.x, s.y, s.x + r, s.y); ctx.quadraticCurveTo(s.x, s.y, s.x, s.y + r);
        ctx.quadraticCurveTo(s.x, s.y, s.x - r, s.y); ctx.quadraticCurveTo(s.x, s.y, s.x, s.y - r);
        ctx.fillStyle = '#fffbe0'; ctx.fill();
      }
      ctx.restore();
      if (shooting) {
        const s = shooting, k = s.t / s.dur;
        const x = lerp(s.x0, s.x1, k), y = lerp(s.y0, s.y1, k);
        ctx.save();
        ctx.globalAlpha = Math.sin(k * Math.PI);
        const g = ctx.createLinearGradient(x, y, x - (s.x1 - s.x0) * 0.25, y - (s.y1 - s.y0) * 0.25);
        g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(1, 'rgba(255,255,255,0)');
        ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x - (s.x1 - s.x0) * 0.25, y - (s.y1 - s.y0) * 0.25);
        ctx.strokeStyle = g; ctx.lineWidth = 5; ctx.lineCap = 'round'; ctx.stroke();
        ctx.restore();
      }
    }

    function drawRing(ctx, p, t) {
      const flying = p.state === 'fly';
      const showFor = flying || p.ringFlash > 0 || p.state === 'fuse';
      if (!showFor) return;
      const x = p.px, y = p.peakY;
      const u = flying ? p.u : 0;
      const appear = p.state === 'fuse' ? 1 - p.timer / FUSE : flying ? 1 : p.ringFlash;
      const inPerfect = flying && Math.abs(u - 1) <= PW;
      const inGood = flying && Math.abs(u - 1) <= GW;
      const pulse = 1 + Math.sin(t * 8) * 0.04;
      const r = ringR * pulse * (0.6 + 0.4 * easeOutBack(appear)) * (1 + p.ringFlash * 0.35);
      ctx.save();
      ctx.globalAlpha = clamp(appear, 0, 1) * (flying ? 1 : p.ringFlash);
      // glow inside the ring
      ctx.globalCompositeOperation = 'lighter';
      const gl = inPerfect ? 0.85 : inGood ? 0.5 : 0.22;
      ctx.globalAlpha *= gl;
      ctx.drawImage(glow(inPerfect ? '#ffd23f' : p.color), x - r * 1.6, y - r * 1.6, r * 3.2, r * 3.2);
      ctx.restore();
      ctx.save();
      ctx.globalAlpha = clamp(appear, 0, 1) * (flying ? 1 : p.ringFlash);
      ctx.beginPath(); ctx.arc(x, y, r, 0, TAU);
      ctx.lineWidth = 15; ctx.strokeStyle = OL; ctx.stroke();
      ctx.lineWidth = inPerfect ? 10 : 8; ctx.strokeStyle = inPerfect ? '#ffffff' : p.ringFlash > 0 && !flying ? p.ringFlashCol : shade(p.color, 0.25); ctx.stroke();
      // little sparkle ticks around the ring
      for (let k = 0; k < 8; k++) {
        const a = (k / 8) * TAU + t * 0.8;
        const r1 = r + 16, r2 = r + (inPerfect ? 34 : 24);
        ctx.beginPath(); ctx.moveTo(x + Math.cos(a) * r1, y + Math.sin(a) * r1); ctx.lineTo(x + Math.cos(a) * r2, y + Math.sin(a) * r2);
        ctx.lineWidth = 5; ctx.lineCap = 'round'; ctx.strokeStyle = inPerfect ? '#fff' : hexA(shade(p.color, 0.4), 0.8); ctx.stroke();
      }
      // shrinking approach ring: when it meets the ring, press!
      if (flying && u > 0.35 && u < 1.05) {
        const k = clamp((1 - u) / 0.65, 0, 1);
        const ar = r * (1 + 2.1 * k);
        ctx.globalAlpha = clamp((u - 0.35) / 0.25, 0, 1) * 0.85;
        ctx.beginPath(); ctx.arc(x, y, ar, 0, TAU);
        ctx.lineWidth = 6; ctx.strokeStyle = '#ffffff'; ctx.setLineDash([18, 16]); ctx.lineDashOffset = -t * 60; ctx.stroke();
        ctx.setLineDash([]);
      }
      ctx.restore();
    }

    function drawRocket(ctx, p) {
      ctx.save();
      ctx.translate(p.rx, p.ry);
      ctx.rotate(p.rang);
      const s = sc * 1.25;
      // flame
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      const fs = (34 + Math.random() * 12) * s;
      ctx.drawImage(glow('#ff9a3d'), -fs, 26 * s - fs * 0.6, fs * 2, fs * 2);
      const near = clamp(1 - Math.abs(p.u - 1) / 0.35, 0, 1);
      if (near > 0) { ctx.globalAlpha = near * 0.9; const gs = 70 * s * (1 + near); ctx.drawImage(glow('#ffffff'), -gs, -gs, gs * 2, gs * 2); }
      ctx.restore();
      ctx.lineJoin = 'round';
      // fins
      ctx.beginPath(); ctx.moveTo(-11 * s, 12 * s); ctx.lineTo(-22 * s, 30 * s); ctx.lineTo(-10 * s, 28 * s); ctx.closePath(); blob(ctx, shade(p.color, -0.25), 4);
      ctx.beginPath(); ctx.moveTo(11 * s, 12 * s); ctx.lineTo(22 * s, 30 * s); ctx.lineTo(10 * s, 28 * s); ctx.closePath(); blob(ctx, shade(p.color, -0.25), 4);
      // body
      rr(ctx, -11 * s, -24 * s, 22 * s, 52 * s, 6 * s); blob(ctx, p.color, 5);
      ctx.fillStyle = '#fff'; ctx.fillRect(-11 * s + 2, -2 * s, 22 * s - 4, 7 * s);
      // nose
      ctx.beginPath(); ctx.moveTo(-11 * s, -22 * s); ctx.quadraticCurveTo(0, -50 * s, 11 * s, -22 * s); ctx.closePath(); blob(ctx, '#ffd23f', 5);
      ctx.restore();
    }

    function drawLauncher(ctx, p, t) {
      const s = sc, x = p.lx;
      const kick = p.tubeKick;
      // crate
      rr(ctx, x - 58 * s, FEET - 52 * s, 116 * s, 52 * s, 8); blob(ctx, '#c98a4b', 6);
      ctx.beginPath(); ctx.moveTo(x - 50 * s, FEET - 26 * s); ctx.lineTo(x + 50 * s, FEET - 26 * s); ctx.lineWidth = 4; ctx.strokeStyle = 'rgba(59,36,22,.5)'; ctx.stroke();
      // tube (squashes when it fires)
      const th = 100 * s * (1 - kick * 0.12), tw = 52 * s * (1 + kick * 0.1);
      const top = FEET - 50 * s - th;
      // rocket waiting in the tube
      if (p.state !== 'fly') {
        const show = p.state === 'fuse' ? 1 : p.state === 'boom' ? clamp(1 - (p.nextAt - p.timer) / 0.5, 0, 1) : clamp(1 - p.timer / 0.5, 0, 1);
        const shk = p.state === 'fuse' ? Math.sin(t * 60) * 2 : 0;
        if (show > 0) {
          const ry = top + 12 * s + (1 - ease(show)) * 50 * s;
          ctx.save(); ctx.beginPath(); ctx.rect(x - 60 * s, 0, 120 * s, top + 8); ctx.clip();
          rr(ctx, x - 11 * s + shk, ry - 24 * s, 22 * s, 52 * s, 6 * s); blob(ctx, p.color, 5);
          ctx.beginPath(); ctx.moveTo(x - 11 * s + shk, ry - 22 * s); ctx.quadraticCurveTo(x + shk, ry - 50 * s, x + 11 * s + shk, ry - 22 * s); ctx.closePath(); blob(ctx, '#ffd23f', 5);
          ctx.restore();
        }
      }
      rr(ctx, x - tw / 2, top, tw, th, 8); blob(ctx, p.color, 6);
      ctx.fillStyle = 'rgba(255,255,255,.35)'; ctx.fillRect(x - tw / 2 + 8, top + 12, 8, th - 24);
      rr(ctx, x - tw / 2 - 7, top - 4, tw + 14, 18, 7); blob(ctx, shade(p.color, -0.3), 5);
      rr(ctx, x - tw / 2, top + th * 0.45, tw, 12 * s, 2); blob(ctx, '#fffaf2', 3);
    }

    function drawWindows(ctx, t) {
      ctx.save();
      for (const w of windows) {
        if (!w.lit) continue;
        rr(ctx, w.x, w.y, w.w, w.h, 7); blob(ctx, w.flash > 0 ? '#ffffff' : w.warm, 4);
        ctx.beginPath(); ctx.moveTo(w.x + w.w / 2, w.y + 4); ctx.lineTo(w.x + w.w / 2, w.y + w.h - 4); ctx.moveTo(w.x + 4, w.y + w.h / 2); ctx.lineTo(w.x + w.w - 4, w.y + w.h / 2);
        ctx.lineWidth = 3; ctx.strokeStyle = 'rgba(59,36,22,.45)'; ctx.stroke();
      }
      ctx.globalCompositeOperation = 'lighter';
      for (const w of windows) {
        if (!w.lit) continue;
        const gs = 46 + w.flash * 60;
        ctx.globalAlpha = 0.22 + w.flash * 0.6;
        ctx.drawImage(glow(w.warm), w.x + w.w / 2 - gs, w.y + w.h / 2 - gs, gs * 2, gs * 2);
      }
      // sparks on their way
      ctx.globalAlpha = 1;
      for (const s of sparks) {
        if (s.t < 0) continue;
        const k = ease(s.t / s.dur);
        const tx = s.w.x + s.w.w / 2, ty = s.w.y + s.w.h / 2;
        const mx = (s.x0 + tx) / 2 + s.bend, my = Math.min(s.y0, ty) - 60;
        const x = (1 - k) * (1 - k) * s.x0 + 2 * (1 - k) * k * mx + k * k * tx;
        const y = (1 - k) * (1 - k) * s.y0 + 2 * (1 - k) * k * my + k * k * ty;
        ctx.drawImage(glow(s.col), x - 26, y - 26, 52, 52);
        ctx.drawImage(glow('#ffffff'), x - 12, y - 12, 24, 24);
      }
      ctx.restore();
    }

    function drawStrands(ctx, t) {
      for (let k = 0; k < strandCount; k++) {
        const st = strands[k];
        const seg = 384;
        ctx.beginPath();
        for (let x = 0; x <= W; x += 24) { const f = (x % seg) / seg; ctx.lineTo(x, st.y + Math.sin(f * Math.PI) * st.sag); }
        ctx.lineWidth = 4; ctx.strokeStyle = OL; ctx.stroke();
        let b = 0;
        for (let x = 12; x < W; x += 48, b++) {
          const f = (x % seg) / seg, y = st.y + Math.sin(f * Math.PI) * st.sag + 9;
          const appear = clamp(st.on * 1.3 - (W - x) / W, 0, 1);  // light up right-to-left
          const col = st.cols[b % st.cols.length];
          const tw = 0.75 + 0.25 * Math.sin(t * 4 + b * 1.7);
          circle(ctx, x, y, 9, appear > 0 ? col : '#3a3168', 3);
          if (appear > 0) { ctx.save(); ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = appear * tw * 0.7; ctx.drawImage(glow(col), x - 28, y - 28, 56, 56); ctx.restore(); }
        }
      }
    }

    function draw(ctx, t, dt) {
      dt = Math.min(dt || 0, 0.05);
      simT += dt;
      sky.step(dt); front.step(dt);
      for (let k = smoke.length - 1; k >= 0; k--) { const s = smoke[k]; s.life += dt; s.x += s.vx * dt; s.y += s.vy * dt; s.r += dt * 18; if (s.life >= s.max) smoke.splice(k, 1); }
      for (let k = flashes.length - 1; k >= 0; k--) { flashes[k].life += dt; if (flashes[k].life >= flashes[k].max) flashes.splice(k, 1); }
      skyGlow = Math.max(0, skyGlow - dt * 1.6);
      nextShoot -= dt;
      if (!shooting && nextShoot <= 0) { const x0 = rand(500, W - 200); shooting = { x0, y0: rand(130, 260), x1: x0 - rand(300, 500), y1: rand(330, 450), t: 0, dur: 0.8 }; nextShoot = rand(7, 12); }
      if (shooting && (shooting.t += dt) >= shooting.dur) shooting = null;

      ctx.save();
      shake.apply(ctx, dt);
      ctx.drawImage(bg, -20, -20, W + 40, H + 40);
      if (skyGlow > 0.01) {
        ctx.save(); ctx.globalCompositeOperation = 'lighter';
        ctx.fillStyle = hexA(skyGlowCol, skyGlow * 0.13); ctx.fillRect(-20, -20, W + 40, STREET + 20);
        ctx.restore();
      }
      drawMoon(ctx, simT);
      drawTwinkles(ctx, simT);
      // smoke (lit softly by the fireworks)
      for (const s of smoke) {
        const k = s.life / s.max;
        ctx.globalAlpha = (k < 0.15 ? k / 0.15 : 1 - (k - 0.15) / 0.85) * 0.5;
        ctx.drawImage(smokeSpr, s.x - s.r * 1.4, s.y - s.r * 1.4, s.r * 2.8, s.r * 2.8);
      }
      ctx.globalAlpha = 1;
      // flashes + fireworks
      if (flashes.length) {
        ctx.save(); ctx.globalCompositeOperation = 'lighter';
        for (const f of flashes) { const k = f.life / f.max; ctx.globalAlpha = (1 - k) * 0.75; const r = f.r * (0.6 + 0.4 * k); ctx.drawImage(flashSpr(f.col), f.x - r, f.y - r, r * 2, r * 2); }
        ctx.restore();
      }
      sky.draw(ctx);
      for (const p of P) drawRing(ctx, p, simT);
      // city
      ctx.drawImage(city, 0, CY);
      drawWindows(ctx, simT);
      drawStrands(ctx, simT);
      // rockets fly in front of the houses
      front.draw(ctx);
      for (const p of P) if (p.state === 'fly') drawRocket(ctx, p);
      // launchers + characters
      for (const p of P) {
        drawLauncher(ctx, p, simT);
        const cheering = p.cheer > 0;
        const arms = cheering ? p.cheerKind : p.state === 'fly' && Math.abs(p.u - 1) < GW ? 'reach' : 'down';
        const jump = Math.sin(p.hop * Math.PI * 2) > 0 ? Math.abs(Math.sin(p.hop * Math.PI * 2)) * 50 * p.hop : 0;
        critter(ctx, p.chef, p.cx, FEET, charH, { squash: p.squash, arms, jump, time: simT + p.i * 0.7 });
      }
      // teaching cue: the button pulses next to the ring while the rocket is inside it (first rockets / demo)
      for (const p of P) {
        if (p.state !== 'fly') continue;
        if (!(api.demo || t < 14 || p.perfects < 2)) continue;
        if (Math.abs(p.u - 1) > GW) continue;
        const cx = p.px + ringR + 70 * (n === 1 ? 1.1 : 0.9), cy = p.peakY;
        pressCue(ctx, cx, cy, n === 1 ? 44 : 36, p.color, p.pressedFlash, simT * 2);
      }
      fl.draw(ctx, dt);
      // words
      if (t < 4 && finaleT < 0) {
        const a = clamp(Math.min(t * 3, (4 - t) * 2), 0, 1);
        ctx.globalAlpha = a;
        text(ctx, 'לוחצים כשהטיל בעיגול!', W / 2, n >= 3 ? 560 : 190, 66, '#fff');
        ctx.globalAlpha = 1;
      }
      if (finaleT >= 0 && finaleT < 3.6) {
        const k = easeOutBack(finaleT / 0.5);
        const a = clamp((3.6 - finaleT) / 0.4, 0, 1);
        ctx.save(); ctx.globalAlpha = a; ctx.translate(W / 2, 200); ctx.scale(k, k);
        text(ctx, 'כל העיר מוארת!', 0, 0, 120, '#ffd23f');
        ctx.restore();
      }
      ctx.restore();
    }

    return {
      update(dt, t) { update(Math.min(dt, 0.05), t); },
      draw,
      press(i) {
        const p = P[i];
        if (!p) return;
        p.squash = 1; p.pressedFlash = 1;
        if (p.state === 'fly' && !p.done) explode(p);
        else {
          // nothing to explode: still give a little puff + click
          tone({ f: 320, f2: 240, type: 'triangle', dur: 0.06, vol: 0.12 });
          p.tubeKick = Math.max(p.tubeKick, 0.4);
          for (let k = 0; k < 4; k++) front.add(p.lx + rand(-10, 10), p.tubeTop, rand(-80, 80), rand(-200, -80), { col: pick(['#ffd23f', '#fff']), size: 6, max: 0.3, g: 600, drag: 2, trail: false });
        }
      },
      release() {},
      bot(i) {
        const p = P[i];
        if (!p || p.state !== 'fly' || p.done) return false;
        return p.u >= p.botAt;
      },
      scores() { return P.map((p) => p.score); },
      team() { return { score: total, goals: goals }; },
      _dbg() { return { finaleT, total, fwCount, finales, WIN, litCount, goals, parts: sky.list.length }; },
      result() {
        return { stars: starsFrom(total, goals[1], goals[2]), line: `הארתם את העיר ב־${fwCount} זיקוקים!` };
      },
    };
  },
};

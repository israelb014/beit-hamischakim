// תזמורת – rhythm game: every player is a musician in the band. Note-balls roll down each player's track;
// press when the ball is inside the ring above your instrument and it plays a real note of the song.
// The game plays its own backing loop (scheduled on the audio clock, mapped to the game clock t), so the
// notes line up with the music. Without a running AudioContext (muted demo / tests) it runs on t alone.
import { OL, W, H, TAU, rand, clamp, lerp, ease, rr, blob, circle, ellipse, shine, critter, nameTag, pressCue, shade, star, particles, floaters, lanes } from './kit.js';
import { audioTime } from '../common/audio.js';
import { CHEFS } from '../mitbach/game/data.js';
import { FUR } from '../common/chefs.js';

const midiF = (m) => 440 * Math.pow(2, (m - 69) / 12);
// 8-bar loop in C major: C Am F G C Am F G (one chord per bar)
const CHORDS = [[48, 52, 55], [45, 48, 52], [41, 45, 48], [43, 47, 50], [48, 52, 55], [45, 48, 52], [41, 45, 48], [43, 47, 50]];
// the tune (eighth notes, 0 = rest) – the xylophone player plays it
const MEL = [
  [76, 0, 79, 0, 84, 0, 79, 76], [81, 0, 76, 0, 72, 0, 76, 0], [77, 0, 81, 0, 84, 81, 77, 0], [79, 0, 74, 0, 71, 74, 79, 0],
  [72, 76, 79, 0, 76, 0, 72, 0], [76, 0, 81, 0, 79, 76, 72, 0], [77, 81, 84, 0, 81, 0, 77, 0], [74, 0, 79, 0, 77, 74, 71, 74],
];
const RAINBOW = ['#e8483b', '#ff8a3d', '#ffd23f', '#3dbb7b', '#3c94dd', '#8b5cf6', '#ff7eb6'];
const DEG = [0, 0, 1, 1, 2, 3, 3, 4, 4, 5, 5, 6];
const INSTS = ['drum', 'xylo', 'trumpet', 'tamb'];
// rhythm patterns per bar (eighth-note slots 0..7), grouped by note count. Every bar all players get the
// same number of notes (fair), each with their own pattern (so the parts differ).
const POOL_EASY = { sizes: [2, 2, 2, 3, 3], 2: [[0, 4], [0, 4], [2, 6], [0, 6]], 3: [[0, 4, 6], [0, 2, 4], [0, 2, 6]] };
const POOL_NORMAL_Q = { sizes: [3, 3, 4, 4, 4], 3: [[0, 2, 4], [0, 4, 6], [0, 2, 6], [2, 4, 6]], 4: [[0, 2, 4, 6]] };
const POOL_NORMAL = { sizes: [4, 4, 5, 5], 4: [[0, 2, 4, 6], [0, 3, 4, 6], [0, 2, 4, 6]], 5: [[0, 2, 3, 4, 6], [0, 2, 4, 6, 7], [0, 1, 2, 4, 6], [0, 2, 4, 5, 6]] };
const pickOf = (a) => a[Math.floor(Math.random() * a.length)];
const SLEEVE = '#fffaf2';
const GOLD = '#ffc83d';

function rgba(hex, a) { const v = parseInt(hex.slice(1), 16); return `rgba(${(v >> 16) & 255},${(v >> 8) & 255},${v & 255},${a})`; }

function noteGlyph(ctx, x, y, s, fill, ol = true, rot = 0) {
  ctx.save(); ctx.translate(x, y); ctx.rotate(rot);
  ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  const passes = ol ? [[OL, s * 0.13], [fill, 0]] : [[fill, 0]];
  for (const [c, e] of passes) {
    ctx.strokeStyle = c; ctx.fillStyle = c;
    ctx.lineWidth = s * 0.12 + e;
    ctx.beginPath(); ctx.moveTo(s * 0.2, s * 0.28); ctx.lineTo(s * 0.2, -s * 0.46); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(s * 0.2, -s * 0.46); ctx.quadraticCurveTo(s * 0.54, -s * 0.3, s * 0.46, -s * 0.02); ctx.stroke();
    ctx.beginPath(); ctx.ellipse(s * 0.02, s * 0.3, s * 0.22 + e / 2, s * 0.16 + e / 2, -0.45, 0, TAU); ctx.fill();
  }
  ctx.restore();
}

function arm(ctx, x0, y0, x1, y1, u) {
  ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x1, y1); ctx.lineCap = 'round';
  ctx.lineWidth = u * 0.1; ctx.strokeStyle = OL; ctx.stroke();
  ctx.lineWidth = u * 0.062; ctx.strokeStyle = SLEEVE; ctx.stroke();
}
function paw(ctx, x, y, u, color) { circle(ctx, x, y, u * 0.05, color, Math.max(3, u * 0.017)); }
function stick(ctx, x0, y0, x1, y1, u, head, headR = 0.03) {
  ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x1, y1); ctx.lineCap = 'round';
  ctx.lineWidth = u * 0.042; ctx.strokeStyle = OL; ctx.stroke();
  ctx.lineWidth = u * 0.022; ctx.strokeStyle = '#f3c27a'; ctx.stroke();
  if (head) { circle(ctx, x1, y1, u * headR, head, Math.max(3, u * 0.014)); shine(ctx, x1, y1, u * headR, 0.6); }
}

const ICON = `<svg viewBox="0 0 200 200">
<path d="M34,96 L34,150 A66,20 0 0 0 166,150 L166,96 Z" fill="#8b5cf6" stroke="#3b2416" stroke-width="8" stroke-linejoin="round"/>
<path d="M40,108 L67,152 L100,112 L133,152 L160,108" fill="none" stroke="#fff" stroke-width="6" stroke-linejoin="round" stroke-linecap="round"/>
<path d="M34,150 A66,20 0 0 0 166,150" fill="none" stroke="#e8e6f0" stroke-width="7"/>
<ellipse cx="100" cy="96" rx="66" ry="20" fill="#fffaf2" stroke="#3b2416" stroke-width="8"/>
<line x1="44" y1="34" x2="88" y2="90" stroke="#3b2416" stroke-width="15" stroke-linecap="round"/><line x1="44" y1="34" x2="88" y2="90" stroke="#f3c27a" stroke-width="7" stroke-linecap="round"/>
<circle cx="44" cy="34" r="11" fill="#e8483b" stroke="#3b2416" stroke-width="5"/>
<line x1="150" y1="44" x2="112" y2="90" stroke="#3b2416" stroke-width="15" stroke-linecap="round"/><line x1="150" y1="44" x2="112" y2="90" stroke="#f3c27a" stroke-width="7" stroke-linecap="round"/>
<circle cx="150" cy="44" r="11" fill="#3c94dd" stroke="#3b2416" stroke-width="5"/>
<g transform="translate(150 118) rotate(12)"><path d="M10,-30 L10,8 M10,-30 Q28,-22 24,-6" fill="none" stroke="#3b2416" stroke-width="12" stroke-linecap="round"/><path d="M10,-30 L10,8 M10,-30 Q28,-22 24,-6" fill="none" stroke="#ffd23f" stroke-width="5" stroke-linecap="round"/><ellipse cx="2" cy="10" rx="13" ry="10" transform="rotate(-25 2 10)" fill="#ffd23f" stroke="#3b2416" stroke-width="5"/></g>
<g transform="translate(96 30) rotate(-10) scale(.8)"><path d="M10,-30 L10,8 M10,-30 Q28,-22 24,-6" fill="none" stroke="#3b2416" stroke-width="12" stroke-linecap="round"/><path d="M10,-30 L10,8 M10,-30 Q28,-22 24,-6" fill="none" stroke="#ff7eb6" stroke-width="5" stroke-linecap="round"/><ellipse cx="2" cy="10" rx="13" ry="10" transform="rotate(-25 2 10)" fill="#ff7eb6" stroke="#3b2416" stroke-width="5"/></g>
</svg>`;

const DURATION = 80;

export default {
  id: 'drums',
  title: 'תזמורת',
  color: '#8b5cf6',
  how: 'לוחצים כשהתו נכנס לטבעת – ומנגנים!',
  duration: DURATION,
  music: 'silence',
  icon: ICON,
  create(api) {
    const P = api.players, n = Math.max(1, Math.min(4, P.length));
    const easy = api.easy !== false;
    const BPM = easy ? 96 : 108, BEAT = 60 / BPM, BAR = BEAT * 4, EIGHTH = BEAT / 2;
    const totalBars = Math.floor(DURATION / BAR + 1e-6);
    const WIN = easy ? 0.18 : 0.11;
    const TOP = 150;

    // ---------------------------------------------------------------- layout
    const xs = n === 1 ? [W / 2] : n === 2 ? lanes(2, 300) : n === 3 ? lanes(3, 170) : lanes(4, 130);
    const u = [340, 300, 262, 240][n - 1];
    const R = [86, 74, 66, 62][n - 1];
    const NR = R * 0.64; // note-ball radius
    const fy = n === 1 ? 905 : 890;
    const eighths = !easy && n >= 3; // eighth notes only where the tracks are long enough to show them apart
    // lead time: long enough to read, fast enough that neighbouring notes never overlap
    const trackLen = fy - 0.97 * u - 18 - R - TOP;
    const LEAD = clamp(trackLen / (1.15 * 2 * NR / (eighths ? EIGHTH : BEAT)), easy ? 1.45 : 1.1, easy ? 2.1 : 1.6);
    const L = xs.map((x, i) => {
      const ringY = fy - 0.97 * u - 18 - R;
      return { x, fy, u, R, ringY, inst: INSTS[i % 4], pawC: FUR[CHEFS[P[i].chef % 4].kind].paw, c: P[i].color, light: P[i].light || shade(P[i].color, 0.6) };
    });
    const yAt = (lane, time, t) => lane.ringY - ((time - t) / LEAD) * (lane.ringY - TOP);

    // ---------------------------------------------------------------- the score (notes per player)
    function pitchFor(inst, bar, e, k) {
      const b8 = bar % 8, ch = CHORDS[b8];
      if (inst === 'drum') return ch[0] + (e % 4 === 0 ? 12 : 19);
      if (inst === 'xylo') return MEL[b8][e] || MEL[b8][e - 1] || ch[k % 3] + 24;
      if (inst === 'trumpet') { let m = ch[k % 3] + 12; while (m < 60) m += 12; return m; }
      let m = ch[k % 3] + 36; while (m > 91) m -= 12; return m;
    }
    const pool = easy ? POOL_EASY : eighths ? POOL_NORMAL : POOL_NORMAL_Q;
    const barSize = Array.from({ length: totalBars }, () => pickOf(pool.sizes));
    const notes = [];
    for (let i = 0; i < n; i++) {
      const list = []; let k = 0;
      const mk = (b, e, fin = false) => list.push({ time: b * BAR + e * EIGHTH, midi: pitchFor(L[i].inst, b, e, k++), state: 0, jt: 0, fin, botOff: rand(-0.045, 0.055), botSkip: Math.random() < 0.07 });
      for (let b = 1; b < totalBars - 1; b++) {
        const pat = b <= 2 ? [0, 4] : pickOf(pool[barSize[b]]);
        for (const e of pat) mk(b, e);
      }
      mk(totalBars - 1, 0, true); // everyone plays the big last chord together
      notes.push(list);
    }
    const next = notes.map(() => 0);

    // ---------------------------------------------------------------- state
    const score = new Array(n).fill(0);
    const streak = new Array(n).fill(0), glow = new Array(n).fill(0);
    const pressT = new Array(n).fill(-9), pressGood = new Array(n).fill(false), side = new Array(n).fill(0);
    const hitT = new Array(n).fill(-9), whiffT = new Array(n).fill(-9), barHit = new Array(n).fill(3), valve = new Array(n).fill(0);
    const botHold = new Array(n).fill(-9);
    const fx = particles(), fl = floaters();
    let glyphs = [];
    let energy = 0.2, lastT = 0, lastWall = performance.now(), judged = 0, hits = 0;

    // ---------------------------------------------------------------- sound
    const T = (o, at = 0) => api.tone({ ...o, at: (o.at || 0) + at });
    const Z = (o, at = 0) => api.noise({ ...o, at: (o.at || 0) + at });
    function playInst(inst, midi, at = 0) {
      const f = midiF(midi);
      if (inst === 'drum') {
        T({ f: f * 1.9, f2: f, type: 'sine', dur: 0.34, vol: 0.42 }, at);
        T({ f: f * 3, f2: f * 1.3, type: 'triangle', dur: 0.06, vol: 0.12 }, at);
        Z({ dur: 0.08, vol: 0.2, type: 'bandpass', f: 1300, q: 0.7 }, at);
      } else if (inst === 'xylo') {
        T({ f, type: 'sine', dur: 0.75, vol: 0.32, attack: 0.002 }, at);
        T({ f: f * 4, type: 'sine', dur: 0.09, vol: 0.07, attack: 0.001 }, at);
        T({ f: f * 2, type: 'triangle', dur: 0.2, vol: 0.06 }, at);
      } else if (inst === 'trumpet') {
        T({ f: f * 0.94, f2: f, type: 'sawtooth', dur: 0.06, vol: 0.05, attack: 0.01 }, at);
        T({ f, type: 'square', dur: 0.36, vol: 0.065, attack: 0.025 }, at);
        T({ f, type: 'triangle', dur: 0.4, vol: 0.17, attack: 0.02 }, at);
        T({ f: f * 2, type: 'sine', dur: 0.26, vol: 0.04, attack: 0.03 }, at);
      } else {
        Z({ dur: 0.24, vol: 0.2, type: 'highpass', f: 6500, q: 0.7 }, at);
        Z({ dur: 0.12, vol: 0.13, type: 'bandpass', f: 9500, q: 4 }, at);
        T({ f, type: 'triangle', dur: 0.4, vol: 0.12 }, at);
        T({ f: f * 2, type: 'sine', dur: 0.22, vol: 0.05 }, at);
      }
    }
    function playSoft(inst) { // a gentle "tap" for presses between notes – never a buzzer
      if (inst === 'drum') T({ f: 170, f2: 120, type: 'sine', dur: 0.07, vol: 0.1 });
      else if (inst === 'xylo') T({ f: 700, type: 'triangle', dur: 0.04, vol: 0.06 });
      else if (inst === 'trumpet') Z({ dur: 0.08, vol: 0.05, type: 'bandpass', f: 700, q: 1.2 });
      else Z({ dur: 0.05, vol: 0.06, type: 'highpass', f: 7500 });
    }
    const hasXylo = L.some((l) => l.inst === 'xylo');
    // the backing band respects the shell's "music" switch (it goes out through the sfx bus)
    let musicOn = true;
    try { musicOn = JSON.parse(localStorage.getItem('bh-settings-v1') || '{}').music !== false; } catch (e) { /* default on */ }
    function playStep(s, at) {
      const T = (o, a) => api.tone({ ...o, vol: o.vol * 0.7, at: a });
      const Z = (o, a) => api.noise({ ...o, vol: o.vol * 0.7, at: a });
      const bar = Math.floor(s / 8), e = s % 8;
      if (bar >= totalBars) return;
      const ch = CHORDS[bar % 8];
      if (bar === totalBars - 1) { // finale: one big ringing chord
        if (e !== 0) return;
        T({ f: 120, f2: 45, type: 'sine', dur: 0.3, vol: 0.34 }, at);
        Z({ dur: 1.6, vol: 0.1, type: 'highpass', f: 5000, q: 0.5 }, at);
        T({ f: midiF(36), type: 'triangle', dur: 2.2, vol: 0.2 }, at);
        [60, 64, 67, 72, 76].forEach((m, k) => { T({ f: midiF(m), type: 'triangle', dur: 2.2, vol: 0.05, attack: 0.01 }, at + k * 0.03); T({ f: midiF(m + 12), type: 'sine', dur: 1.8, vol: 0.025 }, at + k * 0.03); });
        return;
      }
      // light drums
      if (e === 0 || e === 4 || (e === 7 && bar % 2 === 1)) T({ f: 125, f2: 46, type: 'sine', dur: 0.16, vol: e === 7 ? 0.18 : 0.3 }, at);
      if ((e === 2 || e === 6) && bar > 0) { Z({ dur: 0.11, vol: 0.085, type: 'bandpass', f: 1900, q: 0.8 }, at); Z({ dur: 0.05, vol: 0.04, type: 'highpass', f: 4000 }, at + 0.012); }
      Z({ dur: 0.028, vol: e % 2 ? 0.032 : 0.02, type: 'highpass', f: 8000 }, at);
      // bouncy bass
      const r = ch[0];
      if (e === 0) { T({ f: midiF(r), type: 'triangle', dur: 0.4, vol: 0.2 }, at); T({ f: midiF(r + 12), type: 'sine', dur: 0.25, vol: 0.05 }, at); }
      if (e === 3) T({ f: midiF(r), type: 'triangle', dur: 0.14, vol: 0.12 }, at);
      if (e === 4) { T({ f: midiF(r + 7), type: 'triangle', dur: 0.3, vol: 0.16 }, at); T({ f: midiF(r + 19), type: 'sine', dur: 0.2, vol: 0.04 }, at); }
      if (e === 6) T({ f: midiF(r + 12), type: 'triangle', dur: 0.14, vol: 0.11 }, at);
      if (bar === 0) return;
      // chords: soft pad + off-beat stabs
      if (e === 0) ch.forEach((m) => T({ f: midiF(m + 12), type: 'sine', dur: BAR * 0.9, vol: 0.018, attack: 0.1 }, at));
      if (e === 2 || e === 6) ch.forEach((m) => { T({ f: midiF(m + 12), type: 'triangle', dur: 0.16, vol: 0.03 }, at); T({ f: midiF(m + 24), type: 'sine', dur: 0.12, vol: 0.012 }, at); });
      // when nobody plays the tune, a quiet music-box carries it
      if (!hasXylo) { const m = MEL[bar % 8][e]; if (m) { T({ f: midiF(m), type: 'triangle', dur: 0.28, vol: 0.05 }, at); T({ f: midiF(m + 12), type: 'sine', dur: 0.2, vol: 0.014 }, at); } }
    }
    // lookahead scheduler: game time -> audio time through a smoothed offset
    let sched = 0, off = null;
    function music(t) {
      const now = audioTime();
      if (!now) return;
      const target = now - t;
      if (off === null || Math.abs(target - off) > 0.06) { off = target; sched = Math.max(sched, Math.ceil((t - 0.03) / EIGHTH)); }
      else off += (target - off) * 0.05;
      let guard = 0;
      while (sched * EIGHTH < t + 0.16 && guard++ < 16) {
        const at = sched * EIGHTH + off - now;
        if (at > -0.02) playStep(sched, Math.max(0, at));
        sched++;
      }
    }

    // ---------------------------------------------------------------- backdrop (cached)
    const lampXs = [200, 430, 660, 880, 1040, 1260, 1490, 1720].filter((lx) => L.every((l) => Math.abs(l.x - lx) > l.R + 50));
    const BEAM_COLS = ['#ff7eb6', '#ffd23f', '#6fd3ff', '#9dff8a', '#c79bff', '#ff9a5c'];
    function makeBg() {
      const c = document.createElement('canvas'); c.width = W; c.height = H;
      const g = c.getContext('2d');
      let gr = g.createLinearGradient(0, 0, 0, 820);
      gr.addColorStop(0, '#22124a'); gr.addColorStop(0.6, '#45247a'); gr.addColorStop(1, '#6a3596');
      g.fillStyle = gr; g.fillRect(0, 0, W, 820);
      for (let x = -40; x < W; x += 150) { g.fillStyle = 'rgba(255,255,255,0.035)'; g.fillRect(x, 0, 70, 810); }
      gr = g.createRadialGradient(W / 2, 760, 50, W / 2, 760, 1000);
      gr.addColorStop(0, 'rgba(255,150,220,0.35)'); gr.addColorStop(1, 'rgba(255,150,220,0)');
      g.fillStyle = gr; g.fillRect(0, 0, W, 820);
      // stage floor (perspective planks)
      gr = g.createLinearGradient(0, 800, 0, 950);
      gr.addColorStop(0, '#b97a45'); gr.addColorStop(1, '#e0a86a');
      g.fillStyle = gr; g.fillRect(0, 800, W, 150);
      g.strokeStyle = 'rgba(90,45,20,0.35)'; g.lineWidth = 4;
      for (let k = -16; k <= 16; k++) { const xf = W / 2 + k * 130; g.beginPath(); g.moveTo(W / 2 + (xf - W / 2) * 0.8, 800); g.lineTo(xf, 950); g.stroke(); }
      for (const y of [842, 892]) { g.beginPath(); g.moveTo(0, y); g.lineTo(W, y); g.stroke(); }
      g.lineWidth = 8; g.strokeStyle = OL; g.beginPath(); g.moveTo(0, 800); g.lineTo(W, 800); g.stroke();
      // front lip + front face
      rr(g, -10, 944, W + 20, 18, 4); blob(g, '#f0c088', 6);
      g.fillStyle = '#3a1c40'; g.fillRect(0, 962, W, H - 962);
      g.lineWidth = 6; g.strokeStyle = OL; g.beginPath(); g.moveTo(0, 962); g.lineTo(W, 962); g.stroke();
      // side curtains
      for (const m of [1, -1]) {
        g.save(); if (m < 0) { g.translate(W, 0); g.scale(-1, 1); }
        g.beginPath(); g.moveTo(-10, 0); g.lineTo(150, 0); g.quadraticCurveTo(70, 420, 108, 640); g.quadraticCurveTo(52, 820, 128, 962); g.lineTo(-10, 962); g.closePath();
        gr = g.createLinearGradient(0, 0, 150, 0); gr.addColorStop(0, '#a3202f'); gr.addColorStop(0.5, '#e04555'); gr.addColorStop(1, '#b52a3a');
        g.fillStyle = gr; g.fill(); g.lineWidth = 8; g.strokeStyle = OL; g.lineJoin = 'round'; g.stroke();
        g.strokeStyle = 'rgba(90,10,25,0.5)'; g.lineWidth = 5;
        for (const fx0 of [28, 62, 96]) { g.beginPath(); g.moveTo(fx0 + 10, 10); g.quadraticCurveTo(fx0 * 0.6, 420, fx0 * 0.8 + 10, 640); g.quadraticCurveTo(fx0 * 0.5, 800, fx0 + 6, 955); g.stroke(); }
        g.beginPath(); g.ellipse(100, 640, 34, 16, -0.3, 0, TAU); blob(g, '#ffd23f', 5);
        circle(g, 116, 676, 12, '#ffd23f', 4);
        g.restore();
      }
      return c;
    }
    function makeValance() {
      const c = document.createElement('canvas'); c.width = W; c.height = 170;
      const g = c.getContext('2d');
      const gr = g.createLinearGradient(0, 0, 0, 150); gr.addColorStop(0, '#8a1a2a'); gr.addColorStop(1, '#d83a4a');
      g.beginPath(); g.moveTo(0, 0); g.lineTo(W, 0); g.lineTo(W, 112);
      const sc = 96;
      for (let x = W; x > 0; x -= sc) g.quadraticCurveTo(x - sc / 2, 152, x - sc, 112);
      g.closePath(); g.fillStyle = gr; g.fill();
      g.strokeStyle = 'rgba(90,10,25,0.45)'; g.lineWidth = 5;
      for (let x = sc / 2; x < W; x += sc) { g.beginPath(); g.moveTo(x, 10); g.lineTo(x, 128); g.stroke(); }
      g.beginPath(); g.moveTo(W, 112); for (let x = W; x > 0; x -= sc) g.quadraticCurveTo(x - sc / 2, 152, x - sc, 112);
      g.lineWidth = 14; g.strokeStyle = OL; g.stroke(); g.lineWidth = 7; g.strokeStyle = '#ffd23f'; g.stroke();
      for (let x = sc; x < W; x += sc) circle(g, x, 114, 9, '#ffd23f', 4);
      // lamps hanging under the valance
      for (const lx of lampXs) {
        rr(g, lx - 6, 118, 12, 18, 3); blob(g, '#2d2238', 4);
        g.beginPath(); g.moveTo(lx - 22, 134); g.lineTo(lx + 22, 134); g.lineTo(lx + 16, 162); g.lineTo(lx - 16, 162); g.closePath(); blob(g, '#3a3050', 5);
      }
      return c;
    }
    const bg = makeBg(), valance = makeValance();

    // audience silhouettes (two rows)
    const crowd = [];
    for (let row = 0; row < 2; row++) {
      const cnt = row === 0 ? 17 : 13, y0 = row === 0 ? 1046 : 1084, r0 = row === 0 ? 30 : 40;
      for (let k = 0; k < cnt; k++) {
        crowd.push({ x: (k + 0.5) * (W / cnt) + rand(-25, 25), y: y0, r: r0 * rand(0.88, 1.12), row, kind: Math.floor(rand(0, 4)), ph: rand(0, 1), arms: Math.random() < 0.45, stick: RAINBOW[Math.floor(rand(0, 7))], sw: rand(0, TAU) });
      }
    }

    // ---------------------------------------------------------------- helpers
    function strikeA(i, t) {
      const ts = t - pressT[i];
      if (ts < 0 || ts > 0.26) return 0;
      const v = ts < 0.045 ? ease(ts / 0.045) : 1 - ease((ts - 0.045) / 0.215);
      return v * (pressGood[i] ? 1 : 0.65);
    }
    const beatPulse = (t) => Math.exp(-((t / BEAT) % 1) * 6);
    function now() { return lastT + clamp((performance.now() - lastWall) / 1000, 0, 0.05); }
    function soundPoint(i) {
      const l = L[i], { x, fy: f } = l;
      if (l.inst === 'drum') return [x, f - 0.32 * u];
      if (l.inst === 'xylo') return [x - 3 * 0.112 * u + barHit[i] * 0.112 * u, f - 0.42 * u];
      if (l.inst === 'trumpet') return [x - 0.78 * u, f - 0.6 * u];
      return [x + 0.36 * u, f - 0.64 * u];
    }

    function press(i) {
      if (i >= n) return;
      const t = now(), l = L[i], list = notes[i];
      let best = -1, bd = 1e9;
      for (let k = next[i]; k < list.length && list[k].time < t + WIN + 0.01; k++) {
        const nt = list[k];
        if (nt.state !== 0) continue;
        const d = Math.abs(nt.time - t);
        if (d <= WIN && d < bd) { bd = d; best = k; }
      }
      pressT[i] = t; side[i] ^= 1;
      if (best < 0) { pressGood[i] = false; whiffT[i] = t; playSoft(l.inst); return; }
      const nt = list[best];
      nt.state = 1; nt.jt = t;
      pressGood[i] = true; hitT[i] = t;
      score[i]++; hits++; streak[i]++;
      energy = Math.min(1, energy + 0.05);
      const perfect = bd < WIN * 0.4;
      playInst(l.inst, nt.midi);
      if (perfect) T({ f: 2637, type: 'sine', dur: 0.12, vol: 0.03 });
      if (l.inst === 'xylo') barHit[i] = clamp(Math.floor(nt.midi / 12) * 7 + DEG[nt.midi % 12] - 42, 0, 6);
      if (l.inst === 'trumpet') valve[i] = (valve[i] + 1 + (nt.midi % 2)) % 3;
      fx.burst(l.x, l.ringY, [l.c, '#fff', '#ffd23f'], perfect ? 14 : 9, 460, { gravity: 700, size: 0.7 });
      if (perfect) fx.sparkle(l.x, l.ringY, '#ffd23f', 5);
      fl.add('+1', l.x + (l.R + (n === 1 ? 80 : 58)) * (side[i] ? 1 : -1), l.ringY + 10, perfect ? '#ffd23f' : '#fff', n === 1 ? 84 : 64);
      const [sx, sy] = soundPoint(i);
      for (let k = 0; k < (perfect || score[i] % 2 ? 1 : 0); k++) {
        const dir = (k + side[i]) % 2 ? 1 : -1;
        if (glyphs.length < 70) glyphs.push({ x: sx + dir * 0.3 * u, y: sy, vx: dir * rand(110, 190), vy: rand(-200, -130), life: 0, max: rand(1.1, 1.5), c: pick2(l.c), s: rand(0.32, 0.42) * u * (n === 1 ? 0.8 : 1), rot: rand(-0.4, 0.4), ph: rand(0, TAU) });
      }
      if (streak[i] > 0 && streak[i] % 8 === 0) { // little celebration, purely a bonus
        fx.burst(l.x, l.fy - u * 0.9, RAINBOW, 26, 650, { gravity: 900, size: 0.8 });
        Z({ dur: 0.7, vol: 0.06, type: 'bandpass', f: 900, f2: 1600, q: 0.8 });
        [1046, 1318, 1568].forEach((f, k) => T({ f, type: 'triangle', dur: 0.18, vol: 0.06, at: k * 0.06 }));
        energy = Math.min(1, energy + 0.25);
      }
    }
    const pick2 = (c) => (Math.random() < 0.5 ? c : '#ffd23f');

    // ---------------------------------------------------------------- drawing: instruments
    function shoulders(l, sq) {
      const y = l.fy - 0.3 * u * (1 - 0.16 * sq);
      return [[l.x - 0.13 * u, y], [l.x + 0.13 * u, y]];
    }
    function drawDrum(ctx, i, t, sq, bp) {
      const l = L[i], { x, fy: f, c } = l;
      const a = strikeA(i, t);
      const rx = 0.37 * u, ry = 0.085 * u, top = f - 0.31 * u, bot = f - 0.075 * u;
      const sh = shoulders(l, sq);
      const hand = [], tip = [];
      for (let k = 0; k < 2; k++) {
        const s = k ? 1 : -1, hit = side[i] === k ? a : 0;
        const groove = side[i] !== k ? Math.sin(t / BEAT * Math.PI) * 0.012 * u : 0;
        const hx = x + s * (0.27 * u - 0.07 * u * hit), hy = f - 0.48 * u + 0.1 * u * hit + groove;
        hand.push([hx, hy]);
        tip.push([lerp(hx - s * 0.09 * u, x + s * 0.1 * u, hit), lerp(hy - 0.2 * u, top + 0.005 * u, hit)]);
      }
      for (let k = 0; k < 2; k++) arm(ctx, sh[k][0], sh[k][1], hand[k][0], hand[k][1], u);
      // legs
      ctx.lineCap = 'round';
      for (const s of [-1, 1]) { ctx.beginPath(); ctx.moveTo(x + s * 0.26 * u, bot); ctx.lineTo(x + s * 0.33 * u, f + 4); ctx.lineWidth = u * 0.045; ctx.strokeStyle = OL; ctx.stroke(); ctx.lineWidth = u * 0.022; ctx.strokeStyle = '#d8d6e4'; ctx.stroke(); }
      // shell
      ctx.beginPath(); ctx.moveTo(x - rx, top); ctx.lineTo(x - rx, bot); ctx.ellipse(x, bot, rx, ry, 0, Math.PI, 0, true); ctx.lineTo(x + rx, top); ctx.ellipse(x, top, rx, ry, 0, 0, Math.PI, false); ctx.closePath();
      blob(ctx, c, Math.max(5, u * 0.028));
      ctx.save(); ctx.clip();
      ctx.fillStyle = 'rgba(255,255,255,0.22)'; ctx.fillRect(x - rx * 0.78, top, rx * 0.22, bot - top + ry);
      ctx.fillStyle = 'rgba(0,0,0,0.12)'; ctx.fillRect(x + rx * 0.55, top, rx * 0.45, bot - top + ry);
      ctx.restore();
      // tension cords
      ctx.beginPath();
      const zz = 7;
      for (let k = 0; k <= zz; k++) {
        const dx = -rx * 0.92 + (k / zz) * rx * 1.84, fr = Math.sqrt(Math.max(0, 1 - (dx / rx) ** 2)) * ry;
        const yy = k % 2 ? bot + fr - 0.03 * u : top + fr + 0.035 * u;
        k ? ctx.lineTo(x + dx, yy) : ctx.moveTo(x + dx, yy);
      }
      ctx.lineWidth = u * 0.03; ctx.strokeStyle = OL; ctx.lineJoin = 'round'; ctx.stroke();
      ctx.lineWidth = u * 0.016; ctx.strokeStyle = '#fff'; ctx.stroke();
      // hoops
      for (const yy of [top, bot]) {
        ctx.beginPath(); ctx.ellipse(x, yy, rx, ry, 0, 0, Math.PI, false);
        ctx.lineWidth = u * 0.06; ctx.strokeStyle = OL; ctx.stroke(); ctx.lineWidth = u * 0.032; ctx.strokeStyle = '#ecebf3'; ctx.stroke();
      }
      // head + ripple
      ellipse(ctx, x, top, rx * 0.97, ry * (0.92 - 0.12 * a), '#fffaf2', Math.max(4, u * 0.022));
      const ts = t - hitT[i];
      if (ts >= 0 && ts < 0.45) {
        ctx.save(); ctx.globalAlpha = 1 - ts / 0.45;
        for (const m of [0.35, 0.7]) { ctx.beginPath(); ctx.ellipse(x, top, rx * clamp(m + ts * 1.4, 0, 0.92), ry * clamp(m + ts * 1.4, 0, 0.9), 0, 0, TAU); ctx.lineWidth = 4; ctx.strokeStyle = rgba(c, 0.8); ctx.stroke(); }
        ctx.restore();
      }
      for (let k = 0; k < 2; k++) { stick(ctx, hand[k][0], hand[k][1], tip[k][0], tip[k][1], u, '#fff3d6', 0.026); paw(ctx, hand[k][0], hand[k][1], u, l.pawC); }
    }

    function drawXylo(ctx, i, t, sq) {
      const l = L[i], { x, fy: f, c } = l;
      const a = strikeA(i, t);
      const gap = 0.112 * u, bw = 0.092 * u, x0 = x - 3 * gap, cy = f - 0.34 * u;
      const sh = shoulders(l, sq);
      const tgt = barHit[i], hitSide = tgt < 3 ? 0 : tgt > 3 ? 1 : side[i];
      const barTop = (j) => cy - (0.23 * u - j * 0.016 * u) / 2;
      const hand = [], head = [];
      for (let k = 0; k < 2; k++) {
        const s = k ? 1 : -1, hit = hitSide === k ? a : 0;
        const groove = Math.sin(t / BEAT * Math.PI + k * Math.PI) * 0.012 * u;
        const rest = [x + s * 0.2 * u, f - 0.53 * u + groove];
        const tg = [x0 + tgt * gap, barTop(tgt) + 0.02 * u];
        const hd = [lerp(rest[0], tg[0], hit), lerp(rest[1], tg[1], hit)];
        head.push(hd);
        hand.push([lerp(x + s * 0.33 * u, hd[0] + s * 0.12 * u, hit * 0.6), lerp(f - 0.44 * u, f - 0.42 * u, hit) + groove * 0.5]);
      }
      for (let k = 0; k < 2; k++) arm(ctx, sh[k][0], sh[k][1], hand[k][0], hand[k][1], u);
      // skirt / stand cover
      ctx.beginPath(); ctx.moveTo(x - 0.39 * u, f - 0.27 * u); ctx.lineTo(x + 0.39 * u, f - 0.27 * u); ctx.lineTo(x + 0.43 * u, f + 2);
      const sc = 6, w0 = 0.86 * u;
      for (let k = 0; k < sc; k++) { const xa = x + 0.43 * u - (k + 1) * (w0 / sc); ctx.quadraticCurveTo(xa + w0 / sc / 2, f + 0.05 * u, xa, f + 2); }
      ctx.closePath(); blob(ctx, c, Math.max(5, u * 0.026));
      ctx.save(); ctx.clip(); ctx.fillStyle = 'rgba(255,255,255,0.18)'; ctx.fillRect(x - 0.43 * u, f - 0.27 * u, 0.86 * u, 0.06 * u); ctx.restore();
      noteGlyph(ctx, x, f - 0.12 * u, 0.2 * u, '#fff', true, 0.15);
      // frame rails
      rr(ctx, x - 0.43 * u, cy - 0.06 * u, 0.86 * u, 0.04 * u, 0.02 * u); blob(ctx, '#a8693a', Math.max(4, u * 0.02));
      rr(ctx, x - 0.43 * u, cy + 0.03 * u, 0.86 * u, 0.04 * u, 0.02 * u); blob(ctx, '#c98a4b', Math.max(4, u * 0.02));
      // bars
      const ts = t - hitT[i];
      for (let j = 0; j < 7; j++) {
        const len = 0.23 * u - j * 0.016 * u, bx = x0 + j * gap;
        const lit = j === tgt && ts >= 0 && ts < 0.3 ? 1 - ts / 0.3 : 0;
        const dip = j === tgt ? a * 0.025 * u : 0;
        rr(ctx, bx - bw / 2, cy - len / 2 + dip, bw, len, bw * 0.3);
        blob(ctx, lit ? shade(RAINBOW[j], 0.5 * lit) : RAINBOW[j], Math.max(4, u * 0.018));
        ctx.fillStyle = 'rgba(255,255,255,0.35)'; rr(ctx, bx - bw * 0.32, cy - len / 2 + dip + bw * 0.25, bw * 0.18, len - bw * 0.6, bw * 0.09); ctx.fill();
        for (const py of [-1, 1]) { ctx.beginPath(); ctx.arc(bx, cy + py * len * 0.36 + dip, u * 0.011, 0, TAU); ctx.fillStyle = '#e8e6f0'; ctx.fill(); ctx.lineWidth = 2; ctx.strokeStyle = OL; ctx.stroke(); }
        if (lit) { ctx.save(); ctx.globalAlpha = lit * 0.6; ctx.globalCompositeOperation = 'lighter'; circle(ctx, bx, cy, len * 0.6, rgba(RAINBOW[j], 0.6), 0); ctx.restore(); }
      }
      for (let k = 0; k < 2; k++) { stick(ctx, hand[k][0], hand[k][1], head[k][0], head[k][1], u, k ? '#ff7eb6' : '#ffd23f', 0.036); paw(ctx, hand[k][0], hand[k][1], u, l.pawC); }
    }

    function drawPodium(ctx, l) {
      const { x, fy: f, c } = l;
      ctx.beginPath(); ctx.moveTo(x - 0.3 * u, f - 0.33 * u); ctx.lineTo(x + 0.3 * u, f - 0.33 * u); ctx.lineTo(x + 0.35 * u, f + 2); ctx.lineTo(x - 0.35 * u, f + 2); ctx.closePath();
      blob(ctx, c, Math.max(5, u * 0.026));
      ctx.save(); ctx.clip(); ctx.fillStyle = 'rgba(255,255,255,0.2)'; ctx.fillRect(x - 0.26 * u, f - 0.33 * u, 0.07 * u, 0.4 * u); ctx.fillStyle = 'rgba(0,0,0,0.12)'; ctx.fillRect(x + 0.18 * u, f - 0.33 * u, 0.2 * u, 0.4 * u); ctx.restore();
      rr(ctx, x - 0.35 * u, f - 0.37 * u, 0.7 * u, 0.06 * u, 0.025 * u); blob(ctx, shade(c, -0.25), Math.max(4, u * 0.022));
      circle(ctx, x, f - 0.16 * u, 0.1 * u, GOLD, Math.max(4, u * 0.02));
      noteGlyph(ctx, x, f - 0.16 * u, 0.12 * u, '#fff', false, 0.15);
    }

    function drawTrumpet(ctx, i, t, sq, bp) {
      const l = L[i], { x, fy: f } = l;
      const a = strikeA(i, t);
      const al = 0.14 + 0.05 * a;
      const ox = x - 0.04 * u, oy = f - 0.5 * u + 0.055 * u * sq, tu = u * 1.15;
      const ca = Math.cos(al), sa = Math.sin(al);
      const tl = (lx, ly) => [ox - (lx * ca + ly * sa), oy + (-lx * sa + ly * ca)];
      const flare = 1 + 0.28 * a;
      const sh = shoulders(l, sq);
      const pV = tl(0.25 * tu, -0.14 * tu + 0.03 * tu * a), pH = tl(0.1 * tu, 0.07 * tu);
      arm(ctx, sh[1][0], sh[1][1], pH[0], pH[1], u);
      arm(ctx, sh[0][0], sh[0][1], pV[0], pV[1], u);
      drawPodium(ctx, l);
      ctx.save(); ctx.translate(ox, oy); ctx.scale(-1, 1); ctx.rotate(-al);
      const lw = Math.max(3.5, u * 0.016), U = tu;
      // loop under the lead pipe
      rr(ctx, 0.12 * U, -0.01 * U, 0.26 * U, 0.12 * U, 0.06 * U); ctx.lineWidth = 0.05 * U; ctx.strokeStyle = OL; ctx.stroke(); ctx.lineWidth = 0.028 * U; ctx.strokeStyle = GOLD; ctx.stroke();
      // lead pipe + mouthpiece
      rr(ctx, 0.0, -0.02 * U, 0.48 * U, 0.04 * U, 0.02 * U); blob(ctx, GOLD, lw);
      rr(ctx, -0.02 * U, -0.022 * U, 0.06 * U, 0.044 * U, 0.015 * U); blob(ctx, '#d99a1e', lw);
      // valves
      for (let j = 0; j < 3; j++) {
        const vx = 0.19 * U + j * 0.065 * U, pr = j === valve[i] ? a * 0.03 * U : 0;
        rr(ctx, vx - 0.021 * U, -0.075 * U, 0.042 * U, 0.14 * U, 0.01 * U); blob(ctx, GOLD, lw);
        rr(ctx, vx - 0.009 * U, -0.1 * U + pr, 0.018 * U, 0.03 * U, 0.005 * U); blob(ctx, '#e8e6f0', lw * 0.8);
        ellipse(ctx, vx, -0.105 * U + pr, 0.028 * U, 0.012 * U, '#ffffff', lw * 0.8);
      }
      // bell
      ctx.beginPath(); ctx.moveTo(0.46 * U, -0.022 * U); ctx.quadraticCurveTo(0.58 * U, -0.03 * U, 0.66 * U, -0.13 * U * flare); ctx.lineTo(0.66 * U, 0.13 * U * flare); ctx.quadraticCurveTo(0.58 * U, 0.03 * U, 0.46 * U, 0.022 * U); ctx.closePath();
      blob(ctx, GOLD, lw);
      ellipse(ctx, 0.66 * U, 0, 0.035 * U, 0.13 * U * flare, '#ffe9a6', lw);
      ellipse(ctx, 0.665 * U, 0, 0.016 * U, 0.095 * U * flare, '#c98a1a', 0);
      ctx.fillStyle = 'rgba(255,255,255,0.6)'; rr(ctx, 0.06 * U, -0.012 * U, 0.36 * U, 0.01 * U, 0.005 * U); ctx.fill();
      ctx.restore();
      // air rings out of the bell
      const ts = t - hitT[i];
      if (ts >= 0 && ts < 0.45) {
        const [bx, by] = tl(0.72 * tu + ts * 0.5 * u, 0);
        ctx.save(); ctx.globalAlpha = 1 - ts / 0.45; ctx.lineWidth = 5; ctx.strokeStyle = '#fff';
        for (const m of [0, 0.12]) { const tt = Math.max(0, ts - m); ctx.beginPath(); ctx.ellipse(bx - tt * 0.6 * u, by - tt * 0.1 * u, 0.04 * u + tt * 0.25 * u, 0.13 * u + tt * 0.35 * u, -al, -1.1, 1.1); ctx.stroke(); }
        ctx.restore();
      }
      paw(ctx, pH[0], pH[1], u, l.pawC);
      paw(ctx, pV[0], pV[1], u, l.pawC);
    }

    function drawTamb(ctx, i, t, sq, bp) {
      const l = L[i], { x, fy: f, c } = l;
      const a = strikeA(i, t);
      const ts = t - pressT[i];
      const dec = ts >= 0 && ts < 0.5 ? 1 - ts / 0.5 : 0;
      const wob = Math.sin(ts * 42) * 0.32 * dec * (pressGood[i] ? 1 : 0.5) + Math.sin(t / BEAT * Math.PI) * 0.06;
      const sh = shoulders(l, sq);
      const Rt = 0.13 * u;
      const tx = x + 0.37 * u, ty = f - 0.64 * u - 0.05 * u * a;
      const hold = [tx + Math.sin(wob) * Rt, ty + Math.cos(wob) * Rt];
      // free arm waves along with the beat
      const fwx = x - 0.3 * u, fwy = f - 0.5 * u - Math.abs(Math.sin(t / BEAT * Math.PI)) * 0.06 * u;
      arm(ctx, sh[1][0], sh[1][1], hold[0], hold[1], u);
      arm(ctx, sh[0][0], sh[0][1], fwx, fwy, u);
      // amp box
      rr(ctx, x - 0.34 * u, f - 0.36 * u, 0.68 * u, 0.36 * u + 3, 0.04 * u); blob(ctx, '#3b2a52', Math.max(5, u * 0.026));
      rr(ctx, x - 0.34 * u, f - 0.36 * u, 0.68 * u, 0.07 * u, 0.04 * u); blob(ctx, c, Math.max(4, u * 0.02));
      for (let k = 0; k < 3; k++) circle(ctx, x - 0.2 * u + k * 0.08 * u, f - 0.325 * u, 0.018 * u, '#fff', 3);
      const pump = 1 + 0.1 * a + 0.05 * bp;
      circle(ctx, x, f - 0.15 * u, 0.12 * u * pump, '#241838', Math.max(4, u * 0.02));
      circle(ctx, x, f - 0.15 * u, 0.075 * u * pump, '#5a4878', Math.max(3, u * 0.014));
      circle(ctx, x, f - 0.15 * u, 0.03 * u * pump, c, 3);
      // tambourine
      ctx.save(); ctx.translate(tx, ty); ctx.rotate(wob);
      circle(ctx, 0, 0, Rt, '#fff3d6', 0);
      ctx.beginPath(); ctx.arc(0, 0, Rt, 0, TAU); ctx.lineWidth = 0.075 * u; ctx.strokeStyle = OL; ctx.stroke(); ctx.lineWidth = 0.045 * u; ctx.strokeStyle = c; ctx.stroke();
      ctx.beginPath(); ctx.arc(0, 0, Rt - 0.03 * u, 0, TAU); ctx.lineWidth = 3; ctx.strokeStyle = OL; ctx.stroke();
      star(ctx, 0, 0, Rt * 0.42, shade(c, 0.5), 3, 0);
      const flash = dec * (pressGood[i] ? 1 : 0.4);
      for (let k = 0; k < 6; k++) {
        const an = k / 6 * TAU + 0.3, jx = Math.cos(an) * Rt, jy = Math.sin(an) * Rt, rat = Math.sin(ts * 60 + k) * 0.02 * u * dec;
        ctx.save(); ctx.translate(jx + rat, jy); ctx.rotate(an + Math.PI / 2);
        ellipse(ctx, 0, 0, 0.034 * u, 0.02 * u, flash > 0.3 ? '#ffffff' : '#d8d6e4', 3);
        ctx.restore();
        if (flash > 0.2) { ctx.save(); ctx.globalAlpha = flash; star(ctx, jx * 1.35, jy * 1.35, 0.03 * u, '#ffd23f', 2, t * 5 + k); ctx.restore(); }
      }
      ctx.restore();
      paw(ctx, hold[0], hold[1], u, l.pawC);
      paw(ctx, fwx, fwy, u, l.pawC);
    }

    // ---------------------------------------------------------------- drawing: scene
    function drawBeams(ctx, t, bp) {
      ctx.save(); ctx.globalCompositeOperation = 'lighter';
      lampXs.forEach((lx, k) => {
        const ang = Math.sin(t * 0.55 + k * 1.9) * 0.5 + (lx < W / 2 ? 0.12 : -0.12);
        const len = 900, wd = 150 + 30 * Math.sin(t * 0.8 + k);
        const ex = lx + Math.sin(ang) * len, ey = 160 + Math.cos(ang) * len;
        const col = BEAM_COLS[k % BEAM_COLS.length];
        const gr = ctx.createLinearGradient(lx, 160, ex, ey);
        gr.addColorStop(0, rgba(col, 0.26 + 0.1 * bp)); gr.addColorStop(1, rgba(col, 0));
        const px = Math.cos(ang) * wd, py = -Math.sin(ang) * wd;
        ctx.beginPath(); ctx.moveTo(lx - 14, 160); ctx.lineTo(lx + 14, 160); ctx.lineTo(ex + px, ey + py); ctx.lineTo(ex - px, ey - py); ctx.closePath();
        ctx.fillStyle = gr; ctx.fill();
      });
      ctx.restore();
    }
    function drawLights(ctx, t) {
      const bi = Math.floor(t / BEAT);
      for (let g = 0; g < 4; g++) {
        const x0 = g * 480, x1 = x0 + 480;
        let idx = 0;
        ctx.beginPath(); ctx.moveTo(x0, 178);
        ctx.quadraticCurveTo((x0 + x1) / 2, 250, x1, 178); ctx.lineWidth = 3; ctx.strokeStyle = 'rgba(20,10,30,0.8)'; ctx.stroke();
        for (let k = 1; k < 8; k++) {
          const q = k / 8, bx = lerp(x0, x1, q), by = 178 + 4 * q * (1 - q) * 36;
          const col = RAINBOW[(k + g * 3) % 7], on = (k + bi) % 2 === 0;
          if (on) { ctx.beginPath(); ctx.arc(bx, by + 6, 16, 0, TAU); ctx.fillStyle = rgba(col, 0.35); ctx.fill(); }
          circle(ctx, bx, by + 6, 7, on ? shade(col, 0.35) : shade(col, -0.45), 2.5);
          idx++;
        }
      }
    }
    function drawSpeakers(ctx, t, bp) {
      if (n > 2) return;
      for (const sx of [215, W - 215]) {
        const f = fy;
        rr(ctx, sx - 85, f - 300, 170, 300, 16); blob(ctx, '#2d2238', 8);
        for (const [cy, r] of [[f - 220, 34], [f - 95, 62]]) {
          const k = 1 + 0.07 * bp + 0.03 * energy * Math.sin(t * 20);
          circle(ctx, sx, cy, r * k, '#16101f', 6);
          circle(ctx, sx, cy, r * 0.55 * k, '#4a3d63', 4);
          circle(ctx, sx, cy, r * 0.2 * k, '#8b5cf6', 3);
        }
      }
    }
    function drawLed(ctx, t, bp) {
      const cnt = 48, bw = W / cnt;
      for (let k = 0; k < cnt; k++) {
        const v = clamp(0.25 + 0.55 * bp * (0.6 + 0.4 * Math.sin(k * 1.3 + Math.floor(t / BEAT) * 2.1)) + 0.2 * energy * Math.abs(Math.sin(t * 3 + k * 0.5)), 0.1, 1);
        const segs = Math.round(v * 4);
        for (let s = 0; s < 4; s++) {
          ctx.fillStyle = s < segs ? RAINBOW[Math.floor(k / cnt * 7)] : 'rgba(255,255,255,0.07)';
          rr(ctx, k * bw + 6, 1002 - s * 10, bw - 12, 7, 3); ctx.fill();
        }
      }
    }
    function drawCrowd(ctx, t) {
      for (const p of crowd) {
        const amp = (p.row ? 12 : 8) * (0.5 + energy);
        const j = Math.pow(Math.max(0, Math.sin((t / BEAT + p.ph) * Math.PI)), 2) * amp;
        const y = p.y - j, r = p.r, col = p.row ? '#140a24' : '#24133d';
        if (p.arms && energy > 0.35) {
          const sw = Math.sin(t * 3.2 + p.sw) * 0.4;
          for (const s of [-1, 1]) {
            const hx = p.x + s * r * 1.1 + Math.sin(sw) * r * 0.6, hy = y - r * 2.1;
            ctx.beginPath(); ctx.moveTo(p.x + s * r * 0.7, y + r * 0.8); ctx.lineTo(hx, hy); ctx.lineCap = 'round'; ctx.lineWidth = r * 0.45; ctx.strokeStyle = col; ctx.stroke();
            if (s > 0) { ctx.beginPath(); ctx.moveTo(hx, hy); ctx.lineTo(hx + Math.sin(sw) * r * 0.5, hy - r * 0.9); ctx.lineWidth = r * 0.22; ctx.strokeStyle = p.stick; ctx.stroke(); }
          }
        }
        ctx.beginPath(); ctx.ellipse(p.x, y + r * 1.6, r * 1.35, r * 1.1, 0, 0, TAU); ctx.fillStyle = col; ctx.fill();
        ctx.beginPath(); ctx.arc(p.x, y, r, 0, TAU); ctx.fillStyle = col; ctx.fill();
        // ears: bear / cat / frog / chick tuft
        ctx.beginPath();
        if (p.kind === 0) { ctx.arc(p.x - r * 0.7, y - r * 0.7, r * 0.35, 0, TAU); ctx.arc(p.x + r * 0.7, y - r * 0.7, r * 0.35, 0, TAU); }
        else if (p.kind === 1) { ctx.moveTo(p.x - r * 0.9, y - r * 0.2); ctx.lineTo(p.x - r * 0.65, y - r * 1.25); ctx.lineTo(p.x - r * 0.15, y - r * 0.8); ctx.moveTo(p.x + r * 0.9, y - r * 0.2); ctx.lineTo(p.x + r * 0.65, y - r * 1.25); ctx.lineTo(p.x + r * 0.15, y - r * 0.8); }
        else if (p.kind === 2) { ctx.arc(p.x - r * 0.45, y - r * 0.75, r * 0.38, 0, TAU); ctx.arc(p.x + r * 0.45, y - r * 0.75, r * 0.38, 0, TAU); }
        else { ctx.ellipse(p.x, y - r * 1.05, r * 0.14, r * 0.35, 0.3, 0, TAU); }
        ctx.fillStyle = col; ctx.fill();
        ctx.beginPath(); ctx.arc(p.x, y, r, Math.PI * 1.15, Math.PI * 1.6); ctx.lineWidth = 3; ctx.strokeStyle = 'rgba(255,190,255,0.22)'; ctx.stroke();
      }
    }
    function noteBall(ctx, x, y, r, col, bp, rot) {
      ctx.save(); ctx.translate(x, y); ctx.rotate(rot); ctx.scale(1 + 0.1 * bp, 1 - 0.1 * bp);
      circle(ctx, 0, 0, r, col, Math.max(4, r * 0.13));
      ctx.beginPath(); ctx.arc(0, 0, r * 0.78, 0.2 * Math.PI, 0.8 * Math.PI); ctx.lineWidth = r * 0.12; ctx.strokeStyle = 'rgba(0,0,0,0.13)'; ctx.stroke();
      shine(ctx, 0, 0, r, 0.6);
      noteGlyph(ctx, -r * 0.04, r * 0.02, r * 1.05, '#fff', false, 0.1);
      ctx.restore();
    }
    function drawTrack(ctx, i, t, bp) {
      const l = L[i], { x, R: r, ringY, c } = l;
      const tw = r * 2 + 28;
      rr(ctx, x - tw / 2, TOP - 30, tw, ringY - TOP + 30 + r + 16, tw / 2);
      ctx.fillStyle = 'rgba(14,6,34,0.5)'; ctx.fill(); ctx.lineWidth = 5; ctx.strokeStyle = rgba(c, 0.55 + 0.35 * glow[i]); ctx.stroke();
      // beat lines scrolling down with the music
      ctx.lineCap = 'round';
      for (let b = Math.ceil(t / BEAT); b * BEAT < t + LEAD * 1.1; b++) {
        const y = yAt(l, b * BEAT, t);
        if (y < TOP || y > ringY - r * 0.4) continue;
        const isBar = b % 4 === 0, half = tw * (isBar ? 0.4 : 0.26);
        ctx.beginPath(); ctx.moveTo(x - half, y); ctx.lineTo(x + half, y);
        ctx.lineWidth = isBar ? 6 : 3; ctx.strokeStyle = `rgba(255,255,255,${isBar ? 0.32 : 0.16})`; ctx.stroke();
      }
      drawRing(ctx, i, t, bp, winOf(i, t));
      // notes
      const list = notes[i];
      for (let k = Math.max(0, next[i] - 4); k < list.length; k++) {
        const nt = list[k];
        if (nt.time > t + LEAD * 1.12) break;
        if (nt.state === 1) continue;
        const y = yAt(l, nt.time, t);
        const rot = Math.sin(nt.time * 3 + t * 4) * 0.12;
        if (nt.state === 2) {
          const f = (t - nt.jt) / 0.5;
          if (f >= 1) continue;
          ctx.save(); ctx.globalAlpha = 0.55 * (1 - f);
          noteBall(ctx, x, y, NR * (1 - 0.35 * f), shade(c, 0.45), 0, rot);
          ctx.restore();
          continue;
        }
        const d = Math.abs(nt.time - t);
        noteBall(ctx, x, y, NR * (nt.fin ? 1.2 : 1) * (1 + (d <= WIN ? 0.08 : 0)), c, bp, rot);
        if (nt.fin) star(ctx, x + NR * 0.9, y - NR * 0.9, NR * 0.45, '#ffd23f', 3, t * 2);
      }
      // hit shockwave on top of everything in the track
      const hs = t - hitT[i];
      if (hs >= 0 && hs < 0.35) {
        const f = hs / 0.35;
        ctx.beginPath(); ctx.arc(x, ringY, r * (1.05 + f * 0.9), 0, TAU); ctx.lineWidth = 12 * (1 - f); ctx.strokeStyle = `rgba(255,255,255,${1 - f})`; ctx.stroke();
      }
    }
    function winOf(i, t) {
      const list = notes[i];
      for (let k = next[i]; k < list.length && list[k].time <= t + WIN; k++) {
        if (list[k].state === 0) return 1 - Math.abs(list[k].time - t) / WIN * 0.5;
      }
      return 0;
    }
    function drawRing(ctx, i, t, bp, inWin) {
      const l = L[i], { x, R: r, ringY, c } = l;
      const hs = t - hitT[i], ws = t - whiffT[i];
      const flash = hs >= 0 && hs < 0.25 ? 1 - hs / 0.25 : 0;
      const wob = ws >= 0 && ws < 0.3 ? Math.sin(ws * 40) * (1 - ws / 0.3) * 0.06 : 0;
      const k = 1 + 0.04 * bp + 0.07 * inWin + 0.1 * flash + wob;
      // streak halo
      if (glow[i] > 0.02) {
        ctx.save(); ctx.globalCompositeOperation = 'lighter';
        const gr = ctx.createRadialGradient(x, ringY, r * 0.8, x, ringY, r * (1.9 + 0.2 * bp));
        gr.addColorStop(0, rgba('#ffd23f', 0.55 * glow[i])); gr.addColorStop(1, 'rgba(255,210,63,0)');
        ctx.fillStyle = gr; ctx.beginPath(); ctx.arc(x, ringY, r * 2.2, 0, TAU); ctx.fill();
        ctx.restore();
        const cnt = Math.round(glow[i] * 5);
        for (let s = 0; s < cnt; s++) { const an = t * 2.2 + s / cnt * TAU; star(ctx, x + Math.cos(an) * r * 1.45, ringY + Math.sin(an) * r * 1.45, r * 0.18, '#ffd23f', 3, an); }
      }
      ctx.save(); ctx.translate(x, ringY); ctx.scale(k, k);
      ctx.beginPath(); ctx.arc(0, 0, r, 0, TAU); ctx.fillStyle = `rgba(255,255,255,${0.1 + 0.28 * inWin + 0.3 * flash})`; ctx.fill();
      ctx.lineWidth = r * 0.28; ctx.strokeStyle = OL; ctx.stroke();
      ctx.lineWidth = r * 0.16; ctx.strokeStyle = inWin > 0 ? shade(c, 0.35) : c; ctx.stroke();
      ctx.beginPath(); ctx.arc(-r * 0.0, 0, r * 0.93, Math.PI * 1.05, Math.PI * 1.55); ctx.lineWidth = r * 0.06; ctx.strokeStyle = 'rgba(255,255,255,0.7)'; ctx.stroke();
      ctx.globalAlpha = 0.22 + 0.2 * inWin; noteGlyph(ctx, 0, 0, r * 0.9, '#fff', false, 0.1); ctx.globalAlpha = 1;
      ctx.restore();
    }

    // ---------------------------------------------------------------- module instance
    return {
      update(dt, t) {
        lastT = t; lastWall = performance.now();
        if (!api.demo && musicOn) music(t);
        for (let i = 0; i < n; i++) {
          const list = notes[i];
          let k = next[i];
          while (k < list.length && (list[k].state !== 0 || t > list[k].time + WIN)) {
            if (list[k].state === 0) { list[k].state = 2; list[k].jt = t; streak[i] = 0; }
            judged++; k++;
          }
          next[i] = k;
          const g = clamp((streak[i] - 2) / 8, 0, 1);
          glow[i] += (g - glow[i]) * Math.min(1, dt * (g > glow[i] ? 5 : 2));
        }
        energy = Math.max(0.15, energy * Math.exp(-0.35 * dt));
        glyphs = glyphs.filter((p) => (p.life += dt) < p.max);
        for (const p of glyphs) { p.x += (p.vx + Math.sin(p.life * 6 + p.ph) * 50) * dt; p.y += p.vy * dt; p.vy *= Math.pow(0.6, dt); }
      },
      draw(ctx, t, dt) {
        const bp = beatPulse(t);
        ctx.drawImage(bg, 0, 0, W, H);
        drawLights(ctx, t);
        drawBeams(ctx, t, bp);
        drawSpeakers(ctx, t, bp);
        // musician spotlights + streak glow
        ctx.save(); ctx.globalCompositeOperation = 'lighter';
        for (let i = 0; i < n; i++) {
          const l = L[i], hs = t - hitT[i], fl2 = hs >= 0 && hs < 0.3 ? 1 - hs / 0.3 : 0;
          const gr = ctx.createLinearGradient(0, 160, 0, l.fy);
          gr.addColorStop(0, 'rgba(255,245,210,0)'); gr.addColorStop(1, `rgba(255,245,210,${0.1 + 0.08 * fl2 + 0.08 * glow[i]})`);
          ctx.beginPath(); ctx.moveTo(l.x - 40, 160); ctx.lineTo(l.x + 40, 160); ctx.lineTo(l.x + 0.75 * u, l.fy); ctx.lineTo(l.x - 0.75 * u, l.fy); ctx.closePath(); ctx.fillStyle = gr; ctx.fill();
          ctx.beginPath(); ctx.ellipse(l.x, l.fy + 4, 0.8 * u, 0.13 * u, 0, 0, TAU); ctx.fillStyle = `rgba(255,240,200,${0.16 + 0.1 * fl2 + 0.12 * glow[i]})`; ctx.fill();
          if (glow[i] > 0.02) {
            const g2 = ctx.createRadialGradient(l.x, l.fy - 0.5 * u, 10, l.x, l.fy - 0.5 * u, u * (0.85 + 0.1 * bp));
            g2.addColorStop(0, rgba(l.light, 0.5 * glow[i])); g2.addColorStop(1, rgba(l.light, 0));
            ctx.fillStyle = g2; ctx.beginPath(); ctx.arc(l.x, l.fy - 0.5 * u, u, 0, TAU); ctx.fill();
          }
        }
        ctx.restore();
        // tracks, notes, rings
        for (let i = 0; i < n; i++) drawTrack(ctx, i, t, bp);
        ctx.drawImage(valance, 0, 0, W, 170);
        // flying music notes (behind the band)
        for (const p of glyphs) {
          ctx.globalAlpha = clamp(1.4 - (p.life / p.max) * 1.4, 0, 1);
          const sc = Math.min(1, p.life * 6);
          noteGlyph(ctx, p.x, p.y, p.s * sc, p.c, true, p.rot + Math.sin(p.life * 5 + p.ph) * 0.2);
        }
        ctx.globalAlpha = 1;
        // musicians
        for (let i = 0; i < n; i++) {
          const l = L[i];
          const sq = strikeA(i, t) * 0.55 + 0.07 * bp;
          const tilt = Math.sin(t / BEAT * Math.PI) * 0.07;
          critter(ctx, P[i].chef, l.x, l.fy, u, { time: t, squash: sq, arms: 'down', headTilt: tilt });
          if (l.inst === 'drum') drawDrum(ctx, i, t, sq, bp);
          else if (l.inst === 'xylo') drawXylo(ctx, i, t, sq, bp);
          else if (l.inst === 'trumpet') drawTrumpet(ctx, i, t, sq, bp);
          else drawTamb(ctx, i, t, sq, bp);
          if (n > 1) nameTag(ctx, P[i].name, l.x, l.fy + 38, l.c, 26);
        }
        fx.draw(ctx, dt); fl.draw(ctx, dt);
        drawLed(ctx, t, bp);
        drawCrowd(ctx, t);
        // first seconds: show the button next to each ring
        if (t < 4.5) {
          ctx.save(); ctx.globalAlpha = clamp(4.5 - t, 0, 1);
          for (let i = 0; i < n; i++) { const l = L[i]; pressCue(ctx, l.x + l.R + 62, l.ringY + 6, n === 1 ? 46 : 36, l.c, ((t / BEAT) % 1) < 0.2 ? 1 : 0, t / BEAT); }
          ctx.restore();
        }
      },
      press,
      release() {},
      bot(i, t) {
        if (i >= n) return false;
        if (t < botHold[i]) return true;
        const list = notes[i];
        for (let k = next[i]; k < list.length; k++) {
          const nt = list[k];
          if (nt.state !== 0 || nt.botSkip) continue;
          if (nt.time > t + 0.3) break;
          if (t >= nt.time + nt.botOff) { botHold[i] = t + 0.06; return true; }
          break;
        }
        return false;
      },
      scores() { return score; },
      result() {
        const total = score.reduce((a, b) => a + b, 0);
        let due = 0;
        for (const list of notes) for (const nt of list) if (nt.time <= lastT + 0.05) due++;
        const ratio = total / Math.max(1, due);
        const adj = 0.03 * (n - 1);
        const stars = ratio >= 0.7 - adj ? 3 : ratio >= 0.45 - adj ? 2 : 1;
        return { stars, line: n === 1 ? `ניגנת ${total} תווים!` : `ניגנתם ${total} תווים יחד!` };
      },
      phone() { return { label: 'מנגנים!', icon: 'bell' }; },
    };
  },
};

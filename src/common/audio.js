// All sound effects and the music loop, synthesised with the Web Audio API.
let ctx = null;
let master, sfxBus, musicBus;
let noiseBuf = null;
const state = { sound: true, music: true };
// While > 0 every tone()/noise() call is silently dropped (used for the muted intro demos).
let muteDepth = 0;
export function muted(fn) { muteDepth++; try { return fn(); } finally { muteDepth--; } }
export function audioTime() { return ctx ? ctx.currentTime : 0; }

export function initAudio() {
  if (ctx) { if (ctx.state === 'suspended') ctx.resume(); return ctx; }
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return null;
  ctx = new AC();
  master = ctx.createGain(); master.gain.value = 0.9;
  const comp = ctx.createDynamicsCompressor();
  comp.threshold.value = -14; comp.ratio.value = 4;
  master.connect(comp); comp.connect(ctx.destination);
  sfxBus = ctx.createGain(); sfxBus.gain.value = state.sound ? 1 : 0; sfxBus.connect(master);
  musicBus = ctx.createGain(); musicBus.gain.value = state.music ? 0.32 : 0; musicBus.connect(master);
  noiseBuf = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
  const d = noiseBuf.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  return ctx;
}

export function setSound(on) { state.sound = on; if (sfxBus) sfxBus.gain.setTargetAtTime(on ? 1 : 0, ctx.currentTime, 0.05); }
export function setMusic(on) {
  state.music = on;
  if (musicBus) musicBus.gain.setTargetAtTime(on ? 0.32 : 0, ctx.currentTime, 0.1);
}

export function tone({ f = 440, f2 = null, type = 'sine', dur = 0.15, vol = 0.3, at = 0, attack = 0.005, bus = sfxBus, detune = 0 }) {
  if (!ctx || muteDepth > 0 || ctx.state !== 'running') return;
  const t = ctx.currentTime + at;
  const o = ctx.createOscillator();
  const g = ctx.createGain();
  o.type = type; o.frequency.setValueAtTime(f, t); o.detune.value = detune;
  if (f2) o.frequency.exponentialRampToValueAtTime(f2, t + dur);
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(vol, t + attack);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g); g.connect(bus);
  o.start(t); o.stop(t + dur + 0.05);
}

export function noise({ dur = 0.1, vol = 0.3, at = 0, type = 'bandpass', f = 2000, q = 1, f2 = null, bus = sfxBus }) {
  if (!ctx || muteDepth > 0 || ctx.state !== 'running') return;
  const t = ctx.currentTime + at;
  const src = ctx.createBufferSource();
  src.buffer = noiseBuf;
  src.loop = true;
  const filt = ctx.createBiquadFilter();
  filt.type = type; filt.frequency.setValueAtTime(f, t); filt.Q.value = q;
  if (f2) filt.frequency.exponentialRampToValueAtTime(f2, t + dur);
  const g = ctx.createGain();
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(vol, t + 0.004);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  src.connect(filt); filt.connect(g); g.connect(bus);
  src.start(t, Math.random() * 0.5); src.stop(t + dur + 0.05);
}

export const sfx = {
  pop() { tone({ f: 520, f2: 900, type: 'sine', dur: 0.12, vol: 0.35 }); },
  click() { tone({ f: 900, f2: 600, type: 'triangle', dur: 0.06, vol: 0.25 }); },
  chop() {
    noise({ dur: 0.07, vol: 0.5, f: 3200, q: 0.8 });
    tone({ f: 180, f2: 90, type: 'triangle', dur: 0.09, vol: 0.45 });
  },
  sizzle() { noise({ dur: 0.5, vol: 0.18, type: 'highpass', f: 4000, q: 0.5 }); tone({ f: 300, f2: 500, type: 'sine', dur: 0.1, vol: 0.2 }); },
  stir() { for (let i = 0; i < 3; i++) tone({ f: 600 + Math.random() * 500, type: 'sine', dur: 0.06, vol: 0.18, at: i * 0.06 }); },
  bubble() { for (let i = 0; i < 4; i++) tone({ f: 500 + i * 160, f2: 900 + i * 200, type: 'sine', dur: 0.07, vol: 0.2, at: i * 0.05 }); },
  assemble() { [523, 659, 784].forEach((f, i) => tone({ f, type: 'triangle', dur: 0.14, vol: 0.28, at: i * 0.06 })); },
  dish() { [659, 784, 988, 1319].forEach((f, i) => tone({ f, type: 'triangle', dur: 0.16, vol: 0.25, at: i * 0.07 })); },
  serve() {
    [2093, 2637, 3136].forEach((f) => tone({ f, type: 'sine', dur: 1.1, vol: 0.18 }));
    tone({ f: 1046, type: 'triangle', dur: 0.5, vol: 0.18 });
    [784, 988, 1175, 1568].forEach((f, i) => tone({ f, type: 'square', dur: 0.12, vol: 0.06, at: 0.1 + i * 0.07 }));
  },
  ready() { tone({ f: 1318, type: 'sine', dur: 0.25, vol: 0.25 }); tone({ f: 1760, type: 'sine', dur: 0.35, vol: 0.2, at: 0.12 }); },
  burnt() { tone({ f: 200, f2: 120, type: 'sawtooth', dur: 0.4, vol: 0.15 }); noise({ dur: 0.6, vol: 0.12, type: 'lowpass', f: 800 }); },
  spawn() { tone({ f: 330, f2: 440, type: 'sine', dur: 0.08, vol: 0.12 }); },
  dock() { tone({ f: 260, f2: 200, type: 'triangle', dur: 0.06, vol: 0.15 }); },
  miss() { tone({ f: 220, f2: 180, type: 'triangle', dur: 0.1, vol: 0.14 }); },
  join() { [523, 784, 1046].forEach((f, i) => tone({ f, type: 'triangle', dur: 0.2, vol: 0.25, at: i * 0.08 })); },
  ready2() { [784, 1046].forEach((f, i) => tone({ f, type: 'triangle', dur: 0.18, vol: 0.25, at: i * 0.08 })); },
  tick() { tone({ f: 1200, type: 'square', dur: 0.04, vol: 0.08 }); },
  count() { tone({ f: 880, type: 'triangle', dur: 0.15, vol: 0.25 }); },
  whoosh() { noise({ dur: 0.8, vol: 0.25, type: 'bandpass', f: 400, f2: 2400, q: 1.2 }); tone({ f: 200, f2: 400, type: 'sine', dur: 0.8, vol: 0.12 }); },
  star(i = 0) { const base = [784, 988, 1175][i] || 1175; tone({ f: base, type: 'triangle', dur: 0.3, vol: 0.3 }); tone({ f: base * 2, type: 'sine', dur: 0.5, vol: 0.15, at: 0.05 }); },
  fanfare() {
    const seq = [[523, 0], [659, 0.12], [784, 0.24], [1046, 0.4], [784, 0.56], [1046, 0.68]];
    seq.forEach(([f, at]) => { tone({ f, type: 'square', dur: 0.2, vol: 0.08, at }); tone({ f, type: 'triangle', dur: 0.25, vol: 0.2, at }); });
    tone({ f: 1046, type: 'triangle', dur: 0.9, vol: 0.2, at: 0.8 });
    tone({ f: 1318, type: 'triangle', dur: 0.9, vol: 0.15, at: 0.8 });
  },
  timeUp() { [1046, 784, 523].forEach((f, i) => tone({ f, type: 'triangle', dur: 0.25, vol: 0.25, at: i * 0.15 })); },
  wave() { tone({ f: 660, f2: 990, type: 'sine', dur: 0.18, vol: 0.25 }); },
};

// ---------------------------------------------------------------- music
// A tiny step sequencer with several original songs. Every game picks one (game.music), the menu has its own.
const N = (n) => 440 * Math.pow(2, (n - 69) / 12);
// chords: one per bar (MIDI roots+triad); mel: 8 eighth-notes per bar (0 = rest)
const SONGS = {
  silence: { bpm: 120, swing: 0, lead: 'sine', drums: 'none', chords: [[0, 0, 0]], mel: [[0, 0, 0, 0, 0, 0, 0, 0]], silent: true },
  menu: { bpm: 96, swing: 0.08, lead: 'triangle', drums: 'soft',
    chords: [[48, 52, 55], [45, 48, 52], [41, 45, 48], [43, 47, 50]],
    mel: [[72, 0, 76, 0, 79, 76, 74, 0], [69, 0, 72, 0, 76, 74, 72, 0], [65, 69, 72, 0, 74, 0, 72, 69], [67, 0, 71, 74, 0, 72, 71, 0]] },
  bouncy: { bpm: 122, swing: 0, lead: 'square', drums: 'full',
    chords: [[48, 52, 55], [53, 57, 60], [43, 47, 50], [48, 52, 55], [45, 48, 52], [53, 57, 60], [43, 47, 50], [43, 47, 50]],
    mel: [[72, 72, 79, 0, 76, 0, 72, 0], [77, 0, 76, 74, 72, 0, 69, 0], [71, 0, 74, 79, 77, 74, 71, 0], [72, 0, 76, 0, 79, 0, 84, 0],
      [76, 76, 81, 0, 79, 0, 76, 0], [77, 0, 81, 0, 84, 81, 77, 0], [79, 0, 77, 76, 74, 0, 71, 74], [72, 0, 0, 0, 79, 76, 72, 0]] },
  sunny: { bpm: 108, swing: 0.12, lead: 'triangle', drums: 'full',
    chords: [[48, 52, 55], [45, 48, 52], [41, 45, 48], [43, 47, 50], [48, 52, 55], [45, 48, 52], [41, 45, 48], [43, 47, 50]],
    mel: [[72, 0, 76, 79, 76, 0, 74, 72], [69, 0, 72, 76, 74, 72, 69, 0], [65, 69, 72, 0, 74, 72, 69, 65], [67, 0, 71, 74, 79, 77, 74, 71],
      [72, 76, 79, 84, 79, 76, 72, 0], [69, 72, 76, 72, 81, 79, 76, 72], [77, 76, 74, 72, 69, 72, 74, 77], [79, 0, 77, 74, 71, 74, 67, 0]] },
  sea: { bpm: 88, swing: 0.15, lead: 'sine', drums: 'soft',
    chords: [[50, 53, 57], [46, 50, 53], [48, 52, 55], [45, 49, 52]],
    mel: [[74, 0, 77, 0, 81, 0, 79, 77], [74, 0, 0, 72, 70, 0, 74, 0], [76, 0, 79, 0, 72, 0, 76, 0], [73, 0, 76, 79, 81, 0, 0, 0]] },
  race: { bpm: 140, swing: 0, lead: 'square', drums: 'full',
    chords: [[45, 48, 52], [41, 45, 48], [43, 47, 50], [40, 44, 47]],
    mel: [[69, 72, 76, 72, 69, 72, 76, 81], [77, 76, 72, 69, 72, 76, 77, 76], [74, 71, 67, 71, 74, 79, 77, 74], [76, 0, 80, 0, 83, 0, 80, 76]] },
  night: { bpm: 100, swing: 0.1, lead: 'triangle', drums: 'soft',
    chords: [[45, 48, 52], [41, 45, 48], [48, 52, 55], [43, 47, 50]],
    mel: [[76, 0, 72, 0, 69, 0, 72, 76], [77, 0, 76, 0, 72, 0, 69, 0], [79, 0, 76, 72, 79, 0, 84, 0], [83, 0, 79, 0, 74, 0, 71, 0]] },
  funk: { bpm: 112, swing: 0.18, lead: 'sawtooth', drums: 'full',
    chords: [[50, 53, 57], [50, 53, 57], [55, 59, 62], [57, 60, 64]],
    mel: [[74, 0, 74, 77, 0, 74, 72, 0], [69, 0, 72, 0, 74, 0, 0, 0], [79, 0, 79, 77, 74, 0, 72, 74], [76, 0, 73, 0, 69, 0, 0, 0]] },
};
let musicTimer = null, nextTime = 0, step = 0, musicMode = 'menu', song = SONGS.menu, pendingSong = null;
let musicDuck = 1;

function scheduleStep(s, t) {
  if (song.silent) return;
  const bars = song.chords.length;
  const bar = Math.floor(s / 16) % bars;
  const inBar = s % 16;
  const ch = song.chords[bar];
  const STEP = 60 / song.bpm / 4;
  const sw = inBar % 2 === 1 ? song.swing * STEP : 0;
  const at = t - ctx.currentTime + sw;
  const v = musicDuck;
  // bass
  if (inBar % 4 === 0) tone({ f: N(ch[0] - 12 + (inBar === 8 ? 7 : 0)), type: 'triangle', dur: STEP * 3.2, vol: 0.34 * v, at, bus: musicBus });
  if (song.drums === 'full' && inBar % 4 === 3) tone({ f: N(ch[0] - 12 + 12), type: 'triangle', dur: STEP * 0.8, vol: 0.14 * v, at, bus: musicBus });
  // chord stabs
  if (inBar % 4 === 2) ch.forEach((n) => tone({ f: N(n + 12), type: 'sine', dur: STEP * 1.6, vol: 0.085 * v, at, bus: musicBus }));
  // melody
  if (inBar % 2 === 0) {
    const m = song.mel[bar % song.mel.length][inBar / 2];
    if (m) {
      tone({ f: N(m), type: song.lead, dur: STEP * 1.7, vol: (song.lead === 'square' || song.lead === 'sawtooth' ? 0.055 : 0.15) * v, at, bus: musicBus });
      tone({ f: N(m + 12), type: 'sine', dur: STEP * 1.1, vol: 0.035 * v, at, bus: musicBus });
    }
  }
  // drums
  if (song.drums === 'full') {
    if (inBar % 4 === 0) { noise({ dur: 0.06, vol: 0.16 * v, type: 'lowpass', f: 160, at, bus: musicBus }); tone({ f: 120, f2: 45, type: 'sine', dur: 0.12, vol: 0.25 * v, at, bus: musicBus }); }
    if (inBar % 2 === 1) noise({ dur: 0.03, vol: 0.05 * v, type: 'highpass', f: 7000, at, bus: musicBus });
    if (inBar === 4 || inBar === 12) noise({ dur: 0.1, vol: 0.12 * v, type: 'bandpass', f: 1800, q: 0.7, at, bus: musicBus });
  } else if (inBar === 0 || inBar === 8) {
    noise({ dur: 0.03, vol: 0.045 * v, type: 'highpass', f: 6000, at, bus: musicBus });
  }
}

export function startMusic(mode = 'menu') {
  if (!ctx) return;
  if (mode) playSong(mode);
  if (musicTimer) return;
  nextTime = ctx.currentTime + 0.1;
  step = 0;
  musicTimer = setInterval(() => {
    if (!ctx || ctx.state !== 'running') return;
    if (nextTime < ctx.currentTime - 1) { nextTime = ctx.currentTime + 0.05; }
    while (nextTime < ctx.currentTime + 0.25) {
      if (pendingSong && step % 16 === 0) { song = pendingSong; pendingSong = null; step = 0; }
      scheduleStep(step, nextTime);
      nextTime += 60 / song.bpm / 4;
      step++;
    }
  }, 50);
}
// Switch song at the next bar line ('game' = generic upbeat game song).
export function playSong(name) {
  if (name === 'game') name = 'sunny';
  const s = SONGS[name] || SONGS.sunny;
  musicMode = name;
  if (s === song && !pendingSong) return;
  if (!musicTimer) { song = s; return; }
  pendingSong = s;
}
export function setMusicMode(mode) { playSong(mode); }
export function duckMusic(on) { musicDuck = on ? 0.35 : 1; }
export function stopMusic() { clearInterval(musicTimer); musicTimer = null; }
export const SONG_NAMES = Object.keys(SONGS);

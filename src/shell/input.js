// Every input device in one place. The shell gets abstract events:
//   nav(dir)        arrows / D-pad / left stick            dir: 'up'|'down'|'left'|'right'
//   ok(src)         TV-remote OK, Enter, gamepad Cross/A (menus)
//   back()          TV-remote Back, Escape/Backspace, gamepad Circle/B, Options/Start, Android back button
//   down(src)/up(src)  the ONE player button of a source (used in the lobby and inside games)
// A "source" is: key0 (Space) key1 (Enter / remote OK) key2 (A) key3 (L) pad<N> phone:<cid>
//
// Gamepad (standard mapping, DualSense + Xbox):
//   Cross/A(0) Square/X(2) Triangle/Y(3) L1/R1(4,5) L2/R2(6,7) = player button
//   Circle/B(1) = back   Options/Start(9) = back (pause)   D-pad(12-15) + left stick = nav
// Android sends a native BACK for Circle as well (fallback key), so back() is de-duplicated.

const KEY_SRC = { Space: 'key0', Enter: 'key1', NumpadEnter: 'key1', KeyA: 'key2', KeyL: 'key3' };
const BACK_KEYS = new Set(['Escape', 'Backspace', 'GoBack', 'BrowserBack']);
const DIRS = { ArrowLeft: 'left', ArrowRight: 'right', ArrowUp: 'up', ArrowDown: 'down' };
const PLAYER_BTNS = [0, 2, 3, 4, 5, 6, 7];

export function createInput(h) {
  let lastBack = 0;
  let lastNav = 0;
  let circleDown = false, circleUpAt = -1e9;
  function back(origin) {
    const now = performance.now();
    if (now - lastBack < 350) return;
    // Android turns an unhandled gamepad Circle/B into a native BACK when the button is RELEASED,
    // so a native back while Circle is held (or just released) is the same press, not a second one.
    if (origin === 'android' && (circleDown || now - circleUpAt < 450)) return;
    lastBack = now;
    h.back(origin);
  }
  function nav(dir) {
    const now = performance.now();
    if (now - lastNav < 90) return;
    lastNav = now;
    h.nav(dir);
  }

  const keySrc = (e) => {
    let src = KEY_SRC[e.code];
    if (!src && (e.key === 'Enter' || e.keyCode === 13 || e.keyCode === 23)) src = 'key1';
    if (!src && (e.key === ' ' || e.keyCode === 32)) src = 'key0';
    return src;
  };
  addEventListener('keydown', (e) => {
    if (e.target && (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA')) return;
    h.any && h.any();
    const src = keySrc(e);
    if (src) {
      e.preventDefault();
      if (e.repeat) return;
      if (src === 'key1') h.ok('key1');
      h.down(src);
      return;
    }
    if (BACK_KEYS.has(e.code) || BACK_KEYS.has(e.key) || e.keyCode === 4 || e.keyCode === 27) { e.preventDefault(); if (!e.repeat) back('key'); return; }
    if (e.code === 'KeyP' || e.key === 'Pause' || e.key === 'MediaPlayPause') { e.preventDefault(); if (!e.repeat) back('pause'); return; }
    const dir = DIRS[e.key] || DIRS[e.code];
    if (dir) { e.preventDefault(); nav(dir); }
  });
  addEventListener('keyup', (e) => {
    if (e.target && (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA')) return;
    const src = keySrc(e);
    if (!src) return;
    e.preventDefault();
    h.up(src);
  });
  addEventListener('blur', () => h.blur && h.blur());

  // Android: @capacitor/app backButton listener is registered by the shell; the native safety net in
  // MainActivity fires a DOM "backbutton" event instead when the plugin is missing.
  document.addEventListener('backbutton', (e) => { e.preventDefault && e.preventDefault(); back('android'); });

  // ---------------------------------------------------------- gamepads
  const padState = {};
  function poll() {
    circleDown = false;
    let pads = [];
    try { pads = navigator.getGamepads ? navigator.getGamepads() : []; } catch { pads = []; }
    for (const gp of pads) {
      if (!gp || !gp.connected) continue;
      const st = padState[gp.index] || (padState[gp.index] = { face: false, back: false, start: false, dirs: {}, repeatAt: {} });
      const b = (i) => !!(gp.buttons[i] && (gp.buttons[i].pressed || gp.buttons[i].value > 0.5));
      const src = 'pad' + gp.index;
      const face = PLAYER_BTNS.some(b);
      if (face && !st.face) { h.any && h.any(); h.ok(src); h.down(src); }
      if (!face && st.face) h.up(src);
      st.face = face;
      const bk = b(1);
      if (bk) circleDown = true;
      if (bk && !st.back) { h.any && h.any(); back('pad'); }
      if (!bk && st.back) circleUpAt = performance.now();
      st.back = bk;
      const start = b(9) || b(8);
      if (start && !st.start) back('pause');
      st.start = start;
      const ax = gp.axes || [];
      const dirs = { up: b(12) || ax[1] < -0.6, down: b(13) || ax[1] > 0.6, left: b(14) || ax[0] < -0.6, right: b(15) || ax[0] > 0.6 };
      const now = performance.now();
      for (const k in dirs) {
        if (dirs[k] && !st.dirs[k]) { st.repeatAt[k] = now + 420; h.any && h.any(); nav(k); }
        else if (dirs[k] && now > st.repeatAt[k]) { st.repeatAt[k] = now + 160; nav(k); }
        st.dirs[k] = dirs[k];
      }
    }
  }
  return { poll, back };
}

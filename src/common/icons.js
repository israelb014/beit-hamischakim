// Interface icons: inline SVG only, drawn with currentColor so CSS controls their colour.
// (Game art lives in each game's module and in art.js; this file is just the app chrome.)
const I = (inner, vb = '0 0 48 48') => `<svg class="ic" viewBox="${vb}" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="4.5" stroke-linecap="round" stroke-linejoin="round">${inner}</svg>`;

export const IC = {
  play: I('<path d="M16 10 L38 24 L16 38 Z" fill="currentColor"/>'),
  back: I('<path d="M20 12 L32 24 L20 36"/>'),            // RTL: "back" points right
  next: I('<path d="M28 12 L16 24 L28 36"/>'),
  home: I('<path d="M8 22 L24 8 L40 22"/><path d="M13 19 V40 H35 V19"/><path d="M21 40 V29 H27 V40"/>'),
  gear: I('<circle cx="24" cy="24" r="6"/><path d="M24 4 V10 M24 38 V44 M4 24 H10 M38 24 H44 M9.9 9.9 L14.1 14.1 M33.9 33.9 L38.1 38.1 M9.9 38.1 L14.1 33.9 M33.9 14.1 L38.1 9.9"/><circle cx="24" cy="24" r="13"/>'),
  download: I('<path d="M24 6 V30 M14 21 L24 31 L34 21"/><path d="M8 34 V41 H40 V34"/>'),
  retry: I('<path d="M37 18 A15 15 0 1 0 39 28"/><path d="M38 8 V18 H28"/>'),
  pause: I('<path d="M17 11 V37 M31 11 V37" stroke-width="7"/>'),
  star: I('<path d="M24 5 L29.5 17 L42 18.5 L32.5 27 L35.5 40 L24 33 L12.5 40 L15.5 27 L6 18.5 L18.5 17 Z" fill="currentColor"/>'),
  check: I('<path d="M9 25 L19 35 L39 13" stroke-width="6"/>'),
  close: I('<path d="M13 13 L35 35 M35 13 L13 35" stroke-width="5.5"/>'),
  phone: I('<rect x="14" y="5" width="20" height="38" rx="5"/><path d="M21 37 H27"/>'),
  gamepad: I('<path d="M14 15 H34 C41 15 44 22 45 30 C46 38 40 41 36 36 L33 32 H15 L12 36 C8 41 2 38 3 30 C4 22 7 15 14 15 Z"/><path d="M14 21 V29 M10 25 H18"/><circle cx="33" cy="22" r="1.5" fill="currentColor"/><circle cx="37" cy="27" r="1.5" fill="currentColor"/>'),
  keyboard: I('<rect x="4" y="12" width="40" height="24" rx="5"/><path d="M11 20 H12 M18 20 H19 M25 20 H26 M32 20 H37 M11 28 H13 M17 28 H31 M35 28 H37"/>'),
  remote: I('<rect x="15" y="4" width="18" height="40" rx="7"/><circle cx="24" cy="17" r="5"/><path d="M21 29 H27 M21 35 H27"/>'),
  sound: I('<path d="M7 18 H15 L25 9 V39 L15 30 H7 Z" fill="currentColor"/><path d="M32 17 C35 20 35 28 32 31 M37 12 C43 18 43 30 37 36"/>'),
  mute: I('<path d="M7 18 H15 L25 9 V39 L15 30 H7 Z" fill="currentColor"/><path d="M33 19 L43 29 M43 19 L33 29"/>'),
  music: I('<path d="M18 36 V10 L40 6 V31"/><circle cx="13" cy="36" r="5" fill="currentColor"/><circle cx="35" cy="31" r="5" fill="currentColor"/>'),
  easy: I('<path d="M24 41 C10 33 6 24 9 17 C12 11 20 11 24 18 C28 11 36 11 39 17 C42 24 38 33 24 41 Z" fill="currentColor"/>'),
  bolt: I('<path d="M27 4 L10 27 H23 L20 44 L38 20 H25 Z" fill="currentColor"/>'),
  expand: I('<path d="M6 17 V6 H17 M31 6 H42 V17 M42 31 V42 H31 M17 42 H6 V31"/>'),
  exit: I('<path d="M20 8 H8 V40 H20"/><path d="M30 15 L39 24 L30 33 M39 24 H18"/>'),
  info: I('<circle cx="24" cy="24" r="18"/><path d="M24 22 V33"/><circle cx="24" cy="15" r="1.5" fill="currentColor"/>'),
  sparkle: I('<path d="M24 4 C25 16 32 23 44 24 C32 25 25 32 24 44 C23 32 16 25 4 24 C16 23 23 16 24 4 Z" fill="currentColor" stroke-width="2"/>'),
  user: I('<circle cx="24" cy="16" r="8"/><path d="M8 42 C9 32 15 27 24 27 C33 27 39 32 40 42"/>'),
  // The "one button": a big round arcade button seen from the side.
  button: I('<ellipse cx="24" cy="33" rx="18" ry="7" fill="currentColor" opacity=".35" stroke="none"/><path d="M8 26 V32 C8 36 15 39 24 39 C33 39 40 36 40 32 V26"/><ellipse cx="24" cy="26" rx="16" ry="6.5" fill="currentColor"/>'),
  hand: I('<path d="M19 26 V9 C19 6.5 23 6.5 23 9 V22 M23 20 V17 C23 14.5 27 14.5 27 17 V22 M27 21 V19 C27 16.5 31 16.5 31 19 V23 M31 22 C31 19.5 35 19.5 35 22 V30 C35 37 31 42 25 42 C19 42 16 39 13 34 L9 27 C8 25 10.5 23 12.5 24.5 L19 30"/>'),
  update: I('<path d="M24 5 V29 M14 20 L24 30 L34 20"/><path d="M8 35 C8 40 12 43 17 43 H31 C36 43 40 40 40 35"/>'),
  web: I('<circle cx="24" cy="24" r="19"/><path d="M5 24 H43 M24 5 C30 11 32 18 32 24 C32 30 30 37 24 43 C18 37 16 30 16 24 C16 18 18 11 24 5 Z"/>'),
};

// Device glyph for a player source id
export const srcIcon = (src) => (src.startsWith('phone') ? IC.phone : src.startsWith('pad') ? IC.gamepad : src === 'key1' ? IC.remote : IC.keyboard);
// What to press, as short key caps (LTR glyphs)
export const srcKey = (src) => ({ key0: 'רווח', key1: 'OK', key2: 'A', key3: 'L' }[src] || '');

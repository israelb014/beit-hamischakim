// Auto-update on every platform:
//  - web (GitHub Pages / PWA): service worker; a new version is offered with a toast-like modal
//  - Android (Capacitor): checks the latest GitHub Release, downloads the APK, opens the system installer
//  - Windows + Linux AppImage (Electron): electron-updater in the main process, Hebrew prompt here
//  - macOS (unsigned .dmg, can't self-update): offers to open the download page
import { Capacitor, registerPlugin } from '@capacitor/core';
import { REPO } from './net.js';

export const APP_VERSION = typeof __APP_VERSION__ !== 'undefined' ? __APP_VERSION__ : '0.0.0';
const AppUpdater = registerPlugin('AppUpdater');
const DOWNLOAD_PAGE = 'https://israelb014.github.io/beit-hamischakim/download/';
let ui = null;
let asked = false;

export function newer(a, b) {
  const pa = String(a).replace(/^v/, '').split('.').map(Number);
  const pb = String(b).replace(/^v/, '').split('.').map(Number);
  for (let i = 0; i < 3; i++) {
    if ((pa[i] || 0) > (pb[i] || 0)) return true;
    if ((pa[i] || 0) < (pb[i] || 0)) return false;
  }
  return false;
}

async function latestRelease() {
  const res = await fetch(`https://api.github.com/repos/${REPO}/releases/latest`, { headers: { Accept: 'application/vnd.github+json' }, cache: 'no-store' });
  if (!res.ok) throw new Error('http ' + res.status);
  return res.json();
}

async function checkAndroid(manual) {
  const { App } = await import('@capacitor/app');
  const info = await App.getInfo();
  const rel = await latestRelease();
  const asset = (rel.assets || []).find((a) => a.name === 'beit-hamischakim.apk') || (rel.assets || []).find((a) => a.name.endsWith('.apk'));
  if (!asset || !newer(rel.tag_name, info.version)) { if (manual) ui.toast('יש לכם את הגרסה הכי חדשה'); return; }
  const version = rel.tag_name.replace(/^v/, '');
  if (!(await ui.ask(version))) return;
  try {
    const perm = await AppUpdater.canInstall();
    if (perm && perm.allowed === false) {
      ui.progress(0, 'צריך לאשר פעם אחת "התקנת אפליקציות לא מוכרות" – פותחים את ההגדרות...');
      // wait until the user comes back from the settings screen, then carry on by ourselves
      const back = new Promise((resolve) => {
        let h = null;
        const done = () => { if (h) h.remove(); resolve(); };
        App.addListener('appStateChange', (st) => { if (st.isActive) done(); }).then((x) => { h = x; });
        setTimeout(done, 5 * 60 * 1000);
      });
      await AppUpdater.openInstallSettings();
      await back;
      await new Promise((r) => setTimeout(r, 400));
      const again = await AppUpdater.canInstall().catch(() => ({ allowed: true }));
      if (again && again.allowed === false) {
        ui.progress(0, 'לא אושר. אפשר לעדכן בפעם הבאה מתוך ההגדרות.');
        setTimeout(() => ui.close(), 3500);
        return;
      }
    }
  } catch { /* old Android or plugin missing: just try */ }
  const sub = await AppUpdater.addListener('progress', (e) => ui.progress(e.percent, 'מוריד את העדכון... ' + e.percent + '%'));
  try {
    await AppUpdater.downloadAndInstall({ url: asset.browser_download_url });
    ui.progress(100, 'מתקינים... אשרו את ההתקנה במסך שנפתח');
    setTimeout(() => ui.close(), 7000);
  } catch (err) {
    ui.progress(0, 'ההורדה נכשלה. ננסה שוב בפעם הבאה.');
    setTimeout(() => ui.close(), 3000);
  } finally {
    sub.remove();
  }
}

function initElectron() {
  const n = window.bhNative;
  let wanted = false;
  n.onUpdateAvailable(async (version) => {
    if (asked) return;
    asked = true;
    if (!(await ui.ask(version))) return;
    wanted = true;
    ui.progress(0, 'מוריד את העדכון...');
    n.downloadUpdate();
  });
  n.onUpdateProgress((pct) => { if (wanted) ui.progress(pct, 'מוריד את העדכון... ' + Math.round(pct) + '%'); });
  n.onUpdateDownloaded(() => { if (!wanted) return; ui.progress(100, 'מתקינים ומפעילים מחדש...'); setTimeout(() => n.installUpdate(), 900); });
  n.onUpdateError(() => { if (!wanted) return; ui.progress(0, 'העדכון נכשל. ננסה שוב בפעם הבאה.'); setTimeout(() => ui.close(), 3000); wanted = false; });
  n.checkForUpdates();
}

async function checkByRelease(manual) {
  // macOS app (no self-update) — offer the download page
  const rel = await latestRelease();
  if (!newer(rel.tag_name, APP_VERSION)) { if (manual) ui.toast('יש לכם את הגרסה הכי חדשה'); return; }
  if (await ui.ask(rel.tag_name.replace(/^v/, ''), `גרסה ${rel.tag_name.replace(/^v/, '')} מחכה לכם בדף ההורדות.`)) { ui.openURL(DOWNLOAD_PAGE); ui.close(); }
}

let swUpdate = null;
async function initWeb() {
  if (!('serviceWorker' in navigator) || location.protocol !== 'https:') return;
  try {
    const { registerSW } = await import('virtual:pwa-register');
    swUpdate = registerSW({
      immediate: true,
      async onNeedRefresh() {
        if (asked) return;
        asked = true;
        if (await ui.ask('חדשה', 'גרסה חדשה של בית המשחקים מוכנה. לטעון אותה עכשיו?')) { ui.progress(100, 'טוענים...'); swUpdate(true); }
      },
      onRegisteredSW(url, reg) { if (reg) setInterval(() => reg.update(), 30 * 60 * 1000); },
    });
  } catch { /* no SW in this build */ }
}

export function checkNow(manual) {
  const run = async () => {
    if (window.bhNative && window.bhNative.isElectron) {
      if (window.bhNative.autoUpdate) { asked = false; window.bhNative.checkForUpdates(); if (manual) setTimeout(() => { if (!asked) ui.toast('יש לכם את הגרסה הכי חדשה'); }, 6000); return; }
      return checkByRelease(manual);
    }
    if (Capacitor.isNativePlatform()) return checkAndroid(manual);
    if (swUpdate) { try { const reg = await navigator.serviceWorker.getRegistration(); if (reg) await reg.update(); } catch {} }
    if (manual) setTimeout(() => { if (!asked) ui.toast('יש לכם את הגרסה הכי חדשה'); }, 2500);
  };
  run().catch(() => { if (manual) ui.toast('אין חיבור לאינטרנט כרגע'); });
}

export function initUpdater(api) {
  ui = api;
  if (window.bhNative && window.bhNative.isElectron) {
    if (window.bhNative.autoUpdate) return initElectron();
    return checkByRelease(false).catch(() => {});
  }
  if (Capacitor.isNativePlatform()) return checkAndroid(false).catch(() => {});
  return initWeb();
}

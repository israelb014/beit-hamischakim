// Electron shell for Windows (.exe), Linux (AppImage x64/arm64) and macOS (.dmg).
// Fullscreen by default. Windows + Linux auto-update from GitHub Releases through electron-updater;
// the Hebrew prompt is rendered by the app itself (src/common/updater.js).
const { app, BrowserWindow, ipcMain, Menu, shell } = require('electron');
const path = require('path');
let autoUpdater = null;
const canAutoUpdate = process.platform === 'win32' || (process.platform === 'linux' && !!process.env.APPIMAGE);
if (canAutoUpdate) {
  try { autoUpdater = require('electron-updater').autoUpdater; } catch (e) { autoUpdater = null; }
}

let win;
function createWindow() {
  Menu.setApplicationMenu(null);
  win = new BrowserWindow({
    width: 1600, height: 900, fullscreen: true, backgroundColor: '#1b1240',
    title: 'בית המשחקים', icon: path.join(__dirname, '..', 'build', 'icon.png'),
    autoHideMenuBar: true,
    webPreferences: { preload: path.join(__dirname, 'preload.cjs'), contextIsolation: true, nodeIntegration: false, backgroundThrottling: false },
  });
  win.loadFile(path.join(__dirname, '..', 'dist', 'index.html'));
  win.webContents.on('before-input-event', (e, input) => {
    if (input.type === 'keyDown' && input.key === 'F11') { win.setFullScreen(!win.isFullScreen()); e.preventDefault(); }
  });
  win.webContents.setWindowOpenHandler(({ url }) => { shell.openExternal(url); return { action: 'deny' }; });
  win.webContents.on('will-navigate', (e, url) => {
    if (!url.startsWith('file:')) { e.preventDefault(); shell.openExternal(url); }
  });
}

function send(ch, ...args) { if (win && !win.isDestroyed()) win.webContents.send(ch, ...args); }

if (autoUpdater) {
  autoUpdater.autoDownload = false;
  autoUpdater.autoInstallOnAppQuit = true;
  autoUpdater.on('update-available', (info) => send('upd:available', info.version));
  autoUpdater.on('download-progress', (p) => send('upd:progress', p.percent));
  autoUpdater.on('update-downloaded', () => send('upd:downloaded'));
  autoUpdater.on('error', (err) => send('upd:error', String((err && err.message) || err)));
}
ipcMain.on('upd:check', () => { if (autoUpdater && app.isPackaged) autoUpdater.checkForUpdates().catch(() => {}); });
ipcMain.on('upd:download', () => { if (autoUpdater) autoUpdater.downloadUpdate().catch((e) => send('upd:error', String(e))); });
ipcMain.on('upd:install', () => { if (autoUpdater) setImmediate(() => autoUpdater.quitAndInstall(true, true)); });
ipcMain.on('win:fullscreen', () => { if (win) win.setFullScreen(!win.isFullScreen()); });
ipcMain.on('app:quit', () => app.quit());
ipcMain.on('open:url', (_e, url) => { if (/^https:\/\//.test(String(url))) shell.openExternal(String(url)); });

app.whenReady().then(createWindow);
app.on('window-all-closed', () => app.quit());

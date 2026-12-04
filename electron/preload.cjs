const { contextBridge, ipcRenderer } = require('electron');
contextBridge.exposeInMainWorld('bhNative', {
  isElectron: true,
  platform: process.platform,
  autoUpdate: process.platform === 'win32' || (process.platform === 'linux' && !!process.env.APPIMAGE),
  checkForUpdates: () => ipcRenderer.send('upd:check'),
  downloadUpdate: () => ipcRenderer.send('upd:download'),
  installUpdate: () => ipcRenderer.send('upd:install'),
  toggleFullscreen: () => ipcRenderer.send('win:fullscreen'),
  quit: () => ipcRenderer.send('app:quit'),
  openURL: (url) => ipcRenderer.send('open:url', url),
  onUpdateAvailable: (cb) => ipcRenderer.on('upd:available', (_e, v) => cb(v)),
  onUpdateProgress: (cb) => ipcRenderer.on('upd:progress', (_e, p) => cb(p)),
  onUpdateDownloaded: (cb) => ipcRenderer.on('upd:downloaded', () => cb()),
  onUpdateError: (cb) => ipcRenderer.on('upd:error', (_e, m) => cb(m)),
});

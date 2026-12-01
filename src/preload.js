const { contextBridge, ipcRenderer } = require('electron');

const call = (ch) => (...args) => ipcRenderer.invoke(ch, ...args);
const on = (ch) => (fn) => ipcRenderer.on(ch, (_e, data) => fn(data));

contextBridge.exposeInMainWorld('som', {
  getState: call('get-state'),
  set: (kind, id, value) => ipcRenderer.send('set', kind, id, value),
  getPrefs: call('get-prefs'),
  setKeys: call('set-keys'),
  pauseKeys: call('pause-keys'),
  setLogin: call('set-login'),
  setList: call('set-list'),
  quit: call('quit'),
  onState: on('state'),
  onLevels: on('levels'),
  // ilha do topo
  dockMouse: (on) => ipcRenderer.send('dock-mouse', on),
  dockActive: (on) => ipcRenderer.send('dock-active', on),
  onDockCursor: on('dock-cursor'),
  onDockPeek: on('dock-peek'),
  openMain: () => ipcRenderer.send('open-main'),
  media: (cmd) => ipcRenderer.send('media', cmd),
  seek: (sec) => ipcRenderer.send('seek', sec),
  getMedia: call('get-media'),
  onMedia: on('media'),
  onArt: on('art'),
  setDock: call('set-dock'),
  // aviso flutuante
  onOsd: on('osd'),
  onOsdHide: on('osd-hide'),
  osdHidden: () => ipcRenderer.send('osd-hidden'),
});

// DH Som — criado por Dhionathan Ribeiro. © 2026 Dhionathan Ribeiro. Gratuito e de código aberto; PROIBIDA A VENDA (veja LICENSE).
// Feito para ajudar as pessoas a ter uma internet e um computador melhores. O autor não autoriza a venda em nenhum momento.
const { app, BrowserWindow, ipcMain, nativeTheme, globalShortcut, Tray, Menu, screen } = require('electron');

// Mesmo app, três papéis: instalador (o .exe de instalação), desinstalador (--uninstall) ou a mesa de som
const SETUP = !!process.env.PORTABLE_EXECUTABLE_FILE || process.env.DH_SETUP === '1';
const UNINSTALL = process.argv.includes('--uninstall');
if (SETUP || UNINSTALL) { require('./installer').run({ uninstall: UNINSTALL }); return; }
const path = require('path');
const fs = require('fs');
const { spawn } = require('child_process');

const NAME = 'DH Som';
const ICON = path.join(__dirname, 'assets', 'icon.ico');
// Teclado numérico (+ e − com Shift) e uma segunda opção para teclados sem numérico
const DEFAULT_KEYS = { next: ['Shift+numadd', 'Control+Alt+='], prev: ['Shift+numsub', 'Control+Alt+-'] };

for (const stream of [process.stdout, process.stderr]) stream?.on?.('error', () => {});

const settingsFile = () => path.join(app.getPath('userData'), 'config.json');
function loadSettings() {
  try { return JSON.parse(fs.readFileSync(settingsFile(), 'utf8')); } catch { return {}; }
}
function saveSettings(s) {
  fs.mkdirSync(path.dirname(settingsFile()), { recursive: true });
  fs.writeFileSync(settingsFile(), JSON.stringify(s, null, 2));
}
const keysOf = (s = loadSettings()) => ({ ...DEFAULT_KEYS, ...s.keys });

// ---------- Ajudante de áudio (processo em C# que fala com o Core Audio) ----------

let audio = null;
let state = { devices: [], apps: [] };
let lastMedia = null, lastArt = null;
const send = (...parts) => audio?.stdin.write(parts.join('\t') + '\n');

function startAudio() {
  const exe = app.isPackaged
    ? path.join(process.resourcesPath, 'dh-som-audio.exe')
    : path.join(__dirname, '..', 'native', 'dh-som-audio.exe');
  audio = spawn(exe, [], { windowsHide: true, stdio: ['pipe', 'pipe', 'ignore'] });
  let buf = '';
  audio.stdout.setEncoding('utf8');
  audio.stdout.on('data', (chunk) => {
    buf += chunk;
    let i;
    while ((i = buf.indexOf('\n')) >= 0) {
      const line = buf.slice(0, i).trim();
      buf = buf.slice(i + 1);
      if (line) onAudio(line);
    }
  });
  audio.on('exit', () => { audio = null; if (!quitting) setTimeout(startAudio, 1000); });
  metersOn = null;
  updateMeters();
}

// Manda para a janela principal e para a ilha do topo
const broadcast = (ch, data) => { win?.webContents.send(ch, data); dock?.webContents.send(ch, data); };

// Os níveis (VU) só rodam quando alguém está olhando: janela à vista ou ilha do topo aberta
let metersOn = null;
function updateMeters() {
  const on = !!(win && win.isVisible() && !win.isMinimized()) || dockActive;
  if (on !== metersOn) { metersOn = on; send('meters', on ? '1' : '0'); }
}

function onAudio(line) {
  let msg;
  try { msg = JSON.parse(line); } catch { return; }
  if (msg.t === 'lv') { broadcast('levels', msg); return; }
  if (msg.t === 'media') { lastMedia = msg; broadcast('media', msg); return; }
  if (msg.t === 'art') { lastArt = msg; broadcast('art', msg); return; }
  if (msg.t !== 'state') return;
  state = msg;
  withIcons(msg.apps).then(() => broadcast('state', publicState()));
}

const icons = new Map(); // exe -> dataURL
async function withIcons(apps) {
  for (const a of apps) {
    if (!a.exe || icons.has(a.exe)) continue;
    try { icons.set(a.exe, (await app.getFileIcon(a.exe, { size: 'large' })).toDataURL()); } catch { icons.set(a.exe, null); }
  }
}

function publicState() {
  const s = loadSettings();
  return {
    devices: state.devices,
    routing: !!state.routing,
    apps: state.apps.map((a) => ({ ...a, icon: icons.get(a.exe) || null })),
    skip: s.skip || [],
    hidden: s.hidden || [],
  };
}

// ---------- Trocar a saída (atalho) ----------

function cycle(step) {
  const skip = new Set(loadSettings().skip || []);
  const list = state.devices.filter((d) => !skip.has(d.id) || d.default);
  if (list.length < 2) return showOsd(state.devices.find((d) => d.default), true);
  const cur = Math.max(0, list.findIndex((d) => d.default));
  const next = list[(cur + step + list.length) % list.length];
  setDefault(next.id);
  showOsd(next);
}

function setDefault(id) {
  send('default', id);
  // já mostra a troca na tela, sem esperar o próximo estado
  state.devices = state.devices.map((d) => ({ ...d, default: d.id === id }));
  broadcast('state', publicState());
}

let registered = [];
function registerKeys() {
  globalShortcut.unregisterAll();
  const keys = keysOf();
  const failed = [];
  registered = [];
  for (const [action, list] of Object.entries(keys)) {
    for (const acc of list) {
      try {
        if (globalShortcut.register(acc, () => cycle(action === 'next' ? 1 : -1))) registered.push(acc);
        else failed.push(acc);
      } catch { failed.push(acc); }
    }
  }
  return failed;
}

// Aviso flutuante quando a saída muda pelo atalho (não rouba o foco do jogo)
let osd = null, osdTimer = null;
function showOsd(device, single) {
  if (!device) return;
  if (!osd) {
    osd = new BrowserWindow({
      width: 340, height: 76, frame: false, transparent: true, resizable: false, movable: false,
      focusable: false, skipTaskbar: true, alwaysOnTop: true, show: false, hasShadow: false,
      webPreferences: { preload: path.join(__dirname, 'preload.js'), contextIsolation: true },
    });
    osd.setAlwaysOnTop(true, 'screen-saver');
    osd.setIgnoreMouseEvents(true);
    osd.loadFile(path.join(__dirname, 'osd.html'));
  }
  const area = screen.getDisplayNearestPoint(screen.getCursorScreenPoint()).workArea;
  osd.setPosition(Math.round(area.x + (area.width - 340) / 2), Math.round(area.y + area.height - 76 - 36));
  const payload = { device, single, dark: nativeTheme.shouldUseDarkColors };
  const show = () => { osd.webContents.send('osd', payload); osd.showInactive(); };
  if (osd.webContents.isLoading()) osd.webContents.once('did-finish-load', show); else show();
  clearTimeout(osdTimer);
  osdTimer = setTimeout(() => osd?.webContents.send('osd-hide'), 1500);
}
ipcMain.on('osd-hidden', () => osd?.hide());

// ---------- Janela ----------

let win = null, tray = null, quitting = false;

function createWindow() {
  const s = loadSettings();
  const b = s.windowBounds || {};
  const dark = nativeTheme.shouldUseDarkColors;
  win = new BrowserWindow({
    width: b.width || 1100, height: b.height || 680, x: b.x, y: b.y,
    minWidth: 640, minHeight: 460,
    title: NAME, icon: ICON,
    backgroundColor: dark ? '#141416' : '#ececef',
    titleBarStyle: 'hidden',
    titleBarOverlay: { color: '#00000000', symbolColor: dark ? '#f5f5f7' : '#1d1d1f', height: 56 },
    show: false,
    webPreferences: { preload: path.join(__dirname, 'preload.js'), contextIsolation: true, nodeIntegration: false },
  });
  win.setMenuBarVisibility(false);
  if (b.maximized) win.maximize();
  win.once('ready-to-show', () => win.show());
  // Os níveis (VU) só rodam com a janela à vista
  for (const ev of ['show', 'hide', 'restore', 'minimize']) win.on(ev, () => setImmediate(updateMeters));
  win.on('close', () => {
    const cur = loadSettings();
    cur.windowBounds = { ...(win.isMaximized() ? cur.windowBounds : win.getBounds()), maximized: win.isMaximized() };
    saveSettings(cur);
  });
  // Fechar libera a memória da janela; os atalhos continuam valendo pela bandeja
  win.on('closed', () => {
    win = null;
    updateMeters();
    const cur = loadSettings();
    if (!cur.trayTipShown && tray) {
      tray.displayBalloon({ title: 'DH Som continua aqui', content: 'Os atalhos para trocar a saída de áudio seguem funcionando. Clique no ícone da bandeja para abrir.', iconType: 'info' });
      saveSettings({ ...cur, trayTipShown: true });
    }
  });
  win.loadFile(path.join(__dirname, 'index.html'));
}

function showMain() {
  if (!win) return createWindow();
  if (win.isMinimized()) win.restore();
  win.show();
  win.focus();
}

nativeTheme.on('updated', () => {
  win?.setTitleBarOverlay({ color: '#00000000', symbolColor: nativeTheme.shouldUseDarkColors ? '#f5f5f7' : '#1d1d1f', height: 56 });
});

// ---------- Ilha do topo da tela ----------

// Janela transparente no alto da tela que deixa o clique passar, menos em cima da ilha
const DOCK_W = 460, DOCK_H = 640;
let dock = null, dockActive = false, dockPoll = null;
const dockOn = () => loadSettings().dock !== false;

function dockDisplay() { return screen.getPrimaryDisplay(); }
function placeDock() {
  const b = dockDisplay().bounds;
  dock?.setBounds({ x: Math.round(b.x + (b.width - DOCK_W) / 2), y: b.y, width: DOCK_W, height: DOCK_H });
}

function createDock() {
  if (dock || !dockOn()) return;
  dock = new BrowserWindow({
    width: DOCK_W, height: DOCK_H, frame: false, transparent: true, resizable: false, movable: false,
    minimizable: false, maximizable: false, fullscreenable: false, skipTaskbar: true, hasShadow: false,
    alwaysOnTop: true, show: false, focusable: true, backgroundColor: '#00000000',
    webPreferences: { preload: path.join(__dirname, 'preload.js'), contextIsolation: true, backgroundThrottling: false },
  });
  dock.setAlwaysOnTop(true, 'pop-up-menu');
  dock.setIgnoreMouseEvents(true);
  placeDock();
  dock.loadFile(path.join(__dirname, 'dock.html'));
  dock.once('ready-to-show', () => dock.showInactive());
  dock.on('closed', () => { dock = null; dockActive = false; updateMeters(); });
  startDockPoll();
}

function destroyDock() {
  clearTimeout(dockPoll);
  dockPoll = null;
  dock?.destroy();
}

function setDockSetting(on) {
  const s = loadSettings();
  s.dock = on;
  saveSettings(s);
  if (on) createDock(); else destroyDock();
  return on;
}

// Olha onde o mouse está: escondida, só confere a "faixa quente" no topo; ativa, conta a posição para a ilha
function startDockPoll() {
  clearTimeout(dockPoll);
  const tick = () => {
    if (!dock) return;
    const p = screen.getCursorScreenPoint();
    const b = dock.getBounds();
    const top = dockDisplay().bounds.y;
    if (dockActive) dock.webContents.send('dock-cursor', { x: p.x - b.x, y: p.y - b.y });
    else if (p.y <= top + 1 && Math.abs(p.x - (b.x + DOCK_W / 2)) < 70) dock.webContents.send('dock-peek');
    dockPoll = setTimeout(tick, dockActive ? 40 : 90);
  };
  tick();
}

ipcMain.on('dock-mouse', (_e, on) => {
  if (!dock) return;
  dock.setIgnoreMouseEvents(!on);
  if (on) dock.moveTop();
});
ipcMain.on('dock-active', (_e, on) => {
  dockActive = on;
  if (!on) dock?.setIgnoreMouseEvents(true);
  updateMeters();
});
ipcMain.on('open-main', () => showMain());
ipcMain.on('media', (_e, cmd) => send('media', cmd));
ipcMain.on('seek', (_e, sec) => send('seek', sec));
ipcMain.handle('get-media', () => ({ media: lastMedia, art: lastArt }));
ipcMain.handle('set-dock', (_e, on) => setDockSetting(on));

// ---------- Bandeja ----------

function openAtLoginArgs() { return app.isPackaged ? ['--hidden'] : [app.getAppPath(), '--hidden']; }
const loginOn = () => app.getLoginItemSettings({ name: NAME, args: openAtLoginArgs() }).openAtLogin;
const setLogin = (on) => app.setLoginItemSettings({ name: NAME, openAtLogin: on, args: openAtLoginArgs() });

function trayMenu() {
  return Menu.buildFromTemplate([
    ...state.devices.map((d) => ({ label: d.desc || d.name, type: 'radio', checked: d.default, click: () => setDefault(d.id) })),
    { type: 'separator' },
    { label: 'Abrir DH Som', click: () => showMain() },
    { label: 'Ilha no topo da tela', type: 'checkbox', checked: dockOn(), click: (item) => setDockSetting(item.checked) },
    { label: 'Iniciar com o Windows', type: 'checkbox', checked: loginOn(), click: (item) => setLogin(item.checked) },
    { type: 'separator' },
    { label: 'Sair', click: () => app.quit() },
  ]);
}

// ---------- Ligações com a tela ----------

ipcMain.handle('get-state', () => publicState());
ipcMain.on('set', (_e, kind, id, value) => {
  if (kind === 'default') return setDefault(id);
  send(kind, id, typeof value === 'boolean' ? (value ? '1' : '0') : String(value));
});
ipcMain.handle('get-prefs', () => ({ keys: keysOf(), defaults: DEFAULT_KEYS, login: loginOn(), dock: dockOn(), registered }));
ipcMain.handle('set-keys', (_e, keys) => {
  const s = loadSettings();
  s.keys = keys;
  saveSettings(s);
  return { failed: registerKeys(), registered };
});
ipcMain.handle('pause-keys', (_e, paused) => { if (paused) globalShortcut.unregisterAll(); else registerKeys(); });
ipcMain.handle('set-login', (_e, on) => { setLogin(on); return loginOn(); });
// Lista de ids: "skip" = fora do atalho, "hidden" = apps escondidos da mesa
ipcMain.handle('set-list', (_e, name, list) => {
  const s = loadSettings();
  s[name] = list;
  saveSettings(s);
  broadcast('state', publicState());
});
ipcMain.handle('quit', () => app.quit());

// ---------- Início ----------

if (!app.requestSingleInstanceLock()) app.exit(0);
app.setAppUserModelId('com.dhionathan.som');
app.on('second-instance', () => showMain());

app.whenReady().then(() => {
  startAudio();
  tray = new Tray(ICON);
  tray.setToolTip(NAME);
  tray.on('click', () => showMain());
  tray.on('right-click', () => tray.popUpContextMenu(trayMenu()));
  const failed = registerKeys();
  if (failed.length && registered.length === 0) {
    tray.displayBalloon({ title: 'Atalhos ocupados', content: 'Outro programa já usa os atalhos de troca de saída. Escolha outros no menu ⋯ do DH Som.', iconType: 'warning' });
  }
  if (process.argv.includes('--iniciar-com-windows')) setLogin(true);
  createDock();
  for (const ev of ['display-metrics-changed', 'display-added', 'display-removed']) screen.on(ev, placeDock);
  if (!process.argv.includes('--hidden')) createWindow();
});
app.on('window-all-closed', () => { /* continua na bandeja */ });
app.on('before-quit', () => { quitting = true; });
app.on('will-quit', () => { globalShortcut.unregisterAll(); audio?.kill(); });

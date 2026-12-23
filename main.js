const { app, BrowserWindow, Menu, dialog, ipcMain, nativeTheme, safeStorage, screen, shell } = require('electron');
const fs = require('fs');
const path = require('path');
const { pathToFileURL } = require('url');

// Tests, screenshots and experiments use their own data folder.
// This must run before anything asks Electron for a path.
if (process.env.MISSION_CONTROL_DATA_DIR) {
  const dir = path.resolve(process.env.MISSION_CONTROL_DATA_DIR);
  fs.mkdirSync(dir, { recursive: true });
  app.setPath('userData', dir);
}

const { createStorage, fileStamp, writeAtomicSync } = require('./lib/storage.js');

const USER_DIR = app.getPath('userData');
const WINDOW_FILE = path.join(USER_DIR, 'window-state.json');
const INDEX_FILE = path.join(__dirname, 'src', 'index.html');
const INDEX_URL = pathToFileURL(INDEX_FILE).href;
const MAX_IMPORT_BYTES = 20 * 1024 * 1024;

// safeStorage encrypts with a key that macOS keeps in the Keychain.
const storage = createStorage(USER_DIR, {
  available: () => safeStorage.isEncryptionAvailable(),
  encrypt: (text) => safeStorage.encryptString(text).toString('base64'),
  decrypt: (text) => safeStorage.decryptString(Buffer.from(text, 'base64')),
});

let mainWindow = null;

// ---------- storage ----------
ipcMain.handle('state:load', () => storage.load());
ipcMain.handle('state:save', (_e, state) => storage.save(state));
ipcMain.handle('state:snapshot', (_e, state, reason) => {
  storage.snapshot(state, reason);
  return true;
});
ipcMain.handle('sync:load', () => storage.loadSync());
ipcMain.handle('sync:save', (_e, config) => storage.saveSync(config));

// A closing window does not wait for async calls, so the last edits
// are written with a blocking one.
ipcMain.on('state:save-sync', (event, state) => {
  try {
    event.returnValue = storage.save(state);
  } catch (err) {
    console.error('Could not save on close:', err);
    event.returnValue = false;
  }
});

ipcMain.handle('state:export', async (_e, state) => {
  const { canceled, filePath } = await dialog.showSaveDialog(mainWindow, {
    title: 'Export backup',
    defaultPath: path.join(app.getPath('downloads'), `mission-control-backup-${fileStamp().slice(0, 17)}.json`),
    filters: [{ name: 'JSON', extensions: ['json'] }],
  });
  if (canceled || !filePath) return { ok: false };
  try {
    await fs.promises.writeFile(filePath, JSON.stringify(state, null, 2), { encoding: 'utf8', mode: 0o600 });
    return { ok: true, fileName: path.basename(filePath) };
  } catch (err) {
    return { ok: false, error: err.message };
  }
});

ipcMain.handle('state:import', async () => {
  const { canceled, filePaths } = await dialog.showOpenDialog(mainWindow, {
    title: 'Import backup',
    properties: ['openFile'],
    filters: [{ name: 'JSON', extensions: ['json'] }],
  });
  if (canceled || !filePaths.length) return { ok: false };
  try {
    const { size } = await fs.promises.stat(filePaths[0]);
    if (size > MAX_IMPORT_BYTES) return { ok: false, error: 'the file is larger than 20 MB' };
    return { ok: true, state: JSON.parse(await fs.promises.readFile(filePaths[0], 'utf8')) };
  } catch (err) {
    return { ok: false, error: err.message };
  }
});

ipcMain.handle('dialog:confirm', async (_e, options = {}) => {
  const { response } = await dialog.showMessageBox(mainWindow, {
    type: 'warning',
    buttons: [options.confirmLabel || 'Continue', 'Cancel'],
    defaultId: 1,
    cancelId: 1,
    message: options.message || 'Are you sure?',
    detail: options.detail || '',
  });
  return response === 0;
});

// ---------- window ----------
function savedBounds() {
  let saved;
  try { saved = JSON.parse(fs.readFileSync(WINDOW_FILE, 'utf8')); } catch { return {}; }
  if (!saved || !(saved.width > 0) || !(saved.height > 0)) return {};
  const size = { width: Math.round(saved.width), height: Math.round(saved.height) };
  // The display the window was on may be gone. Keep the position only
  // when the title bar would still be reachable.
  const visible = screen.getAllDisplays().some(({ workArea: a }) => (
    saved.x + saved.width - 120 > a.x && saved.x + 120 < a.x + a.width
    && saved.y >= a.y && saved.y + 60 < a.y + a.height
  ));
  return visible ? { ...size, x: Math.round(saved.x), y: Math.round(saved.y) } : size;
}

function openInBrowser(url) {
  let protocol = '';
  try { protocol = new URL(url).protocol; } catch { /* not a link */ }
  if (['https:', 'http:', 'mailto:'].includes(protocol)) shell.openExternal(url);
}

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1440,
    height: 940,
    ...savedBounds(),
    minWidth: 1020,
    minHeight: 660,
    title: 'Mission Control',
    titleBarStyle: 'hiddenInset',
    trafficLightPosition: { x: 19, y: 18 },
    vibrancy: 'sidebar',
    visualEffectState: 'followWindow',
    backgroundColor: '#00000000',
    show: false,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      spellcheck: true,
    },
  });

  let boundsTimer = null;
  const saveBounds = () => {
    clearTimeout(boundsTimer);
    if (!mainWindow || mainWindow.isDestroyed() || mainWindow.isMinimized() || mainWindow.isFullScreen()) return;
    try { writeAtomicSync(WINDOW_FILE, JSON.stringify(mainWindow.getBounds())); } catch { /* cosmetic only */ }
  };
  const saveBoundsSoon = () => {
    clearTimeout(boundsTimer);
    boundsTimer = setTimeout(saveBounds, 400);
  };

  mainWindow.once('ready-to-show', () => mainWindow.show());
  mainWindow.on('resize', saveBoundsSoon);
  mainWindow.on('move', saveBoundsSoon);
  mainWindow.on('close', saveBounds);
  mainWindow.on('closed', () => { clearTimeout(boundsTimer); mainWindow = null; });

  // Links open in the browser. The window itself never leaves the app
  // page, not even for a file dropped onto it.
  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    openInBrowser(url);
    return { action: 'deny' };
  });
  mainWindow.webContents.on('will-navigate', (event) => {
    if (event.url === INDEX_URL) return;
    event.preventDefault();
    openInBrowser(event.url);
  });
  mainWindow.webContents.session.setPermissionRequestHandler((_wc, permission, allow) => {
    allow(permission === 'clipboard-sanitized-write');
  });

  mainWindow.loadFile(INDEX_FILE);
}

// Menu items work after the window was closed too: open it first.
function send(action) {
  if (mainWindow && !mainWindow.isDestroyed()) {
    mainWindow.webContents.send('menu', action);
    return;
  }
  createWindow();
  mainWindow.webContents.once('did-finish-load', () => mainWindow.webContents.send('menu', action));
}

function buildMenu() {
  const item = (label, accelerator, action) => ({ label, accelerator, click: () => send(action) });
  Menu.setApplicationMenu(Menu.buildFromTemplate([
    {
      label: 'Mission Control',
      submenu: [
        { role: 'about' },
        { type: 'separator' },
        { label: 'Show Data in Finder', click: () => (fs.existsSync(storage.dataFile) ? shell.showItemInFolder(storage.dataFile) : shell.openPath(USER_DIR)) },
        { type: 'separator' },
        { role: 'hide' }, { role: 'hideOthers' }, { role: 'unhide' },
        { type: 'separator' },
        { role: 'quit' },
      ],
    },
    {
      label: 'File',
      submenu: [
        item('New Task', 'Cmd+N', 'new-task'),
        { type: 'separator' },
        item('Export Backup…', 'Cmd+S', 'export'),
        item('Import Backup…', 'Cmd+O', 'import'),
        { type: 'separator' },
        item('Erase All Data…', undefined, 'reset'),
        { type: 'separator' },
        { role: 'close' },
      ],
    },
    {
      label: 'Edit',
      submenu: [
        { role: 'undo' }, { role: 'redo' },
        { type: 'separator' },
        { role: 'cut' }, { role: 'copy' }, { role: 'paste' }, { role: 'selectAll' },
        { type: 'separator' },
        item('Search Tasks', 'Cmd+F', 'search'),
        item('Command Palette', 'Cmd+K', 'palette'),
      ],
    },
    {
      label: 'View',
      submenu: [
        item('Overview', 'Cmd+1', 'tab:dash'),
        item('Tasks', 'Cmd+2', 'tab:hub'),
        item('Finances', 'Cmd+3', 'tab:capital'),
        item('Content', 'Cmd+4', 'tab:content'),
        { type: 'separator' },
        { role: 'reload' }, { role: 'toggleDevTools' },
        { type: 'separator' },
        { role: 'resetZoom' }, { role: 'zoomIn' }, { role: 'zoomOut' },
        { type: 'separator' },
        { role: 'togglefullscreen' },
      ],
    },
    { role: 'windowMenu' },
  ]));
}

if (!app.requestSingleInstanceLock()) {
  app.quit();
} else {
  app.on('second-instance', () => {
    if (!mainWindow) return;
    if (mainWindow.isMinimized()) mainWindow.restore();
    mainWindow.focus();
  });

  app.whenReady().then(() => {
    nativeTheme.themeSource = 'system';
    buildMenu();
    createWindow();
    app.on('activate', () => {
      if (BrowserWindow.getAllWindows().length === 0) createWindow();
    });
  });

  app.on('window-all-closed', () => {
    if (process.platform !== 'darwin') app.quit();
  });
}

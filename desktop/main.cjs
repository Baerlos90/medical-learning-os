'use strict';
/**
 * Medical Learning OS — shell desktop (Electron), .exe portatile per Windows.
 * Nessuna rete: l'app è servita da app://medlearn/ dai file inclusi. I link esterni si aprono nel browser.
 * Dati: %APPDATA%\MedicalLearningOS (oppure cartella "MedLearn-dati" accanto all'exe = modalità chiavetta).
 */
const { app, BrowserWindow, Menu, dialog, ipcMain, net, protocol, session, shell } = require('electron');
const path = require('node:path');
const fs = require('node:fs');
const { pathToFileURL } = require('node:url');

const APP_NAME = 'Medical Learning OS';
const SCHEME = 'app';
const HOST = 'medlearn';
const ORIGIN = `${SCHEME}://${HOST}`;
const ROOT = path.join(__dirname, '..', 'dist-desktop');
const AUTO_RE = /^medical-learning-os_auto_\d{4}-\d{2}-\d{2}\.json$/;

// ───────────── Cartella dati ─────────────
const exeDir = process.env.PORTABLE_EXECUTABLE_DIR || path.dirname(process.execPath);
const portableDir = path.join(exeDir, 'MedLearn-dati');
const isPortableData = !process.env.MLOS_DATA_DIR && fs.existsSync(portableDir);
const dataDir = process.env.MLOS_DATA_DIR || (isPortableData ? portableDir : path.join(app.getPath('appData'), 'MedicalLearningOS'));
app.setName(APP_NAME);
app.setPath('userData', dataDir);
if (process.platform === 'win32') app.setAppUserModelId('it.mmg.medicallearningos');

// ───────────── Configurazione locale (cartella backup, finestra) ─────────────
const configPath = path.join(dataDir, 'desktop-config.json');
function readConfig() {
  try {
    return JSON.parse(fs.readFileSync(configPath, 'utf8'));
  } catch {
    return {};
  }
}
function writeConfig(patch) {
  const next = { ...readConfig(), ...patch };
  fs.mkdirSync(dataDir, { recursive: true });
  fs.writeFileSync(configPath + '.tmp', JSON.stringify(next, null, 2));
  fs.renameSync(configPath + '.tmp', configPath);
  return next;
}

// ───────────── Istanza singola (un solo processo sul database) ─────────────
if (!app.requestSingleInstanceLock()) {
  app.quit();
} else {
  protocol.registerSchemesAsPrivileged([
    { scheme: SCHEME, privileges: { standard: true, secure: true, supportFetchAPI: true, corsEnabled: true, stream: true } },
  ]);
  app.on('second-instance', () => {
    const w = BrowserWindow.getAllWindows()[0];
    if (w) {
      if (w.isMinimized()) w.restore();
      w.focus();
    }
  });
  app.whenReady().then(start);
  app.on('window-all-closed', () => app.quit());
}

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.ico': 'image/x-icon',
  '.json': 'application/json',
  '.webmanifest': 'application/manifest+json',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
  '.txt': 'text/plain; charset=utf-8',
};
const CSP = [
  "default-src 'self'",
  "script-src 'self'",
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' blob: data:",
  "font-src 'self' data:",
  "connect-src 'self' blob: data:",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'none'",
].join('; ');

function serve(request) {
  const url = new URL(request.url);
  if (url.host !== HOST) return new Response('Not found', { status: 404 });
  let rel = decodeURIComponent(url.pathname);
  if (rel === '/' || rel === '') rel = '/index.html';
  const file = path.normalize(path.join(ROOT, rel));
  if (!file.startsWith(ROOT + path.sep)) return new Response('Forbidden', { status: 403 });
  if (!fs.existsSync(file)) return new Response('Not found', { status: 404 });
  return net.fetch(pathToFileURL(file).toString()).then(
    (r) =>
      new Response(r.body, {
        status: r.status,
        headers: {
          'Content-Type': MIME[path.extname(file).toLowerCase()] || 'application/octet-stream',
          'Content-Security-Policy': CSP,
          'X-Content-Type-Options': 'nosniff',
        },
      }),
  );
}

// ───────────── IPC (solo dalla nostra origine) ─────────────
function trusted(e) {
  return (e.senderFrame?.url || '').startsWith(ORIGIN + '/');
}
function handle(channel, fn) {
  ipcMain.handle(channel, (e, ...args) => {
    if (!trusted(e)) throw new Error('Origine non consentita');
    return fn(e, ...args);
  });
}
function backupDir() {
  const d = readConfig().backupDir;
  return typeof d === 'string' && d ? d : null;
}
function mustBackupDir() {
  const d = backupDir();
  if (!d) throw new Error('Nessuna cartella di backup configurata');
  if (!fs.existsSync(d)) throw new Error(`Cartella non raggiungibile: ${d}`);
  return d;
}
function checkName(name) {
  if (typeof name !== 'string' || !AUTO_RE.test(name)) throw new Error('Nome file non valido');
  return name;
}

function registerIpc() {
  handle('mlos:info', () => ({ version: app.getVersion(), dataDir, portableData: isPortableData, platform: process.platform }));
  handle('mlos:backup:get', () => backupDir());
  handle('mlos:backup:choose', async (e) => {
    const win = BrowserWindow.fromWebContents(e.sender);
    const r = await dialog.showOpenDialog(win, {
      title: 'Cartella per il backup automatico',
      buttonLabel: 'Usa questa cartella',
      properties: ['openDirectory', 'createDirectory'],
      defaultPath: backupDir() || app.getPath('documents'),
    });
    if (r.canceled || !r.filePaths[0]) return null;
    writeConfig({ backupDir: r.filePaths[0] });
    return r.filePaths[0];
  });
  handle('mlos:backup:clear', () => {
    writeConfig({ backupDir: null });
    return true;
  });
  handle('mlos:backup:list', () => fs.readdirSync(mustBackupDir()).filter((n) => AUTO_RE.test(n)));
  handle('mlos:backup:write', (_e, name, text) => {
    const dir = mustBackupDir();
    if (typeof text !== 'string' || text.length > 2_000_000_000) throw new Error('Contenuto non valido');
    const target = path.join(dir, checkName(name));
    fs.writeFileSync(target + '.tmp', text, 'utf8'); // scrittura atomica
    fs.renameSync(target + '.tmp', target);
    return true;
  });
  handle('mlos:backup:remove', (_e, name) => {
    fs.rmSync(path.join(mustBackupDir(), checkName(name)), { force: true });
    return true;
  });
  handle('mlos:open:data', () => shell.openPath(dataDir));
  handle('mlos:open:backup', () => shell.openPath(mustBackupDir()));
}

// ───────────── Menu (nascosto: Alt per mostrarlo) ─────────────
function buildMenu() {
  return Menu.buildFromTemplate([
    { label: 'File', submenu: [{ role: 'quit', label: 'Esci' }] },
    {
      label: 'Modifica',
      submenu: [
        { role: 'undo', label: 'Annulla' },
        { role: 'redo', label: 'Ripeti' },
        { type: 'separator' },
        { role: 'cut', label: 'Taglia' },
        { role: 'copy', label: 'Copia' },
        { role: 'paste', label: 'Incolla' },
        { role: 'selectAll', label: 'Seleziona tutto' },
      ],
    },
    {
      label: 'Visualizza',
      submenu: [
        { role: 'zoomIn', label: 'Ingrandisci' },
        { role: 'zoomOut', label: 'Riduci' },
        { role: 'resetZoom', label: 'Dimensione reale' },
        { type: 'separator' },
        { role: 'togglefullscreen', label: 'Schermo intero' },
        { role: 'reload', label: 'Ricarica' },
      ],
    },
  ]);
}

// ───────────── Finestra ─────────────
function start() {
  protocol.handle(SCHEME, serve);
  registerIpc();
  Menu.setApplicationMenu(buildMenu());

  const ses = session.defaultSession;
  const ALLOWED = new Set(['clipboard-sanitized-write', 'fullscreen']);
  ses.setPermissionRequestHandler((_wc, perm, cb) => cb(ALLOWED.has(perm)));
  ses.on('will-download', (_e, item) => {
    item.setSaveDialogOptions({ title: 'Salva file', defaultPath: path.join(app.getPath('documents'), item.getFilename()) });
  });

  const saved = readConfig().window || {};
  const win = new BrowserWindow({
    width: saved.width || 1400,
    height: saved.height || 900,
    x: saved.x,
    y: saved.y,
    minWidth: 380,
    minHeight: 480,
    title: APP_NAME,
    backgroundColor: '#0e1014',
    icon: path.join(__dirname, 'icon.png'),
    autoHideMenuBar: true,
    show: false,
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      sandbox: true,
      nodeIntegration: false,
      spellcheck: true,
    },
  });
  if (saved.maximized) win.maximize();
  win.once('ready-to-show', () => win.show());

  // Link esterni → browser di sistema; nessuna navigazione fuori dall'app
  win.webContents.setWindowOpenHandler(({ url }) => {
    if (/^https?:\/\//i.test(url)) void shell.openExternal(url);
    return { action: 'deny' };
  });
  win.webContents.on('will-navigate', (e, url) => {
    if (url.startsWith(ORIGIN + '/')) return;
    e.preventDefault();
    if (/^https?:\/\//i.test(url)) void shell.openExternal(url);
  });

  // Alla chiusura: l'app completa il backup automatico (max 5 s), poi si chiude
  let ready = false;
  win.on('close', (e) => {
    if (ready) return;
    e.preventDefault();
    const b = win.isMaximized() ? readConfig().window || {} : win.getBounds();
    writeConfig({ window: { ...b, maximized: win.isMaximized() } });
    let done = false;
    const finish = () => {
      if (done) return;
      done = true;
      ready = true;
      ipcMain.removeListener('mlos:close-ready', onReady);
      win.close();
    };
    const onReady = (ev) => trusted(ev) && finish();
    ipcMain.on('mlos:close-ready', onReady);
    setTimeout(finish, 5000);
    win.webContents.send('mlos:before-close');
  });

  void win.loadURL(`${ORIGIN}/index.html`);
}

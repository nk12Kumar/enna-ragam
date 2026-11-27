// Desktop shell: starts the local API + library, then shows the app in its own window.
// The server is spawned with Electron's bundled Node (24.x), which has node:sqlite.
const { app, BrowserWindow, session, dialog, Menu, shell } = require('electron');
const { spawn } = require('node:child_process');
const net = require('node:net');
const path = require('node:path');
const fs = require('node:fs');

const SMOKE = process.argv.includes('--smoke');
const appRoot = app.isPackaged ? path.join(process.resourcesPath, 'app') : path.join(__dirname, '..');

// Portable build: keep everything beside the .exe so it can live on a stick.
const dataRoot = process.env.PORTABLE_EXECUTABLE_DIR || app.getPath('userData');
const dataDir = path.join(dataRoot, 'enna-ragam-data');
const logFile = path.join(dataDir, 'desktop.log');

fs.mkdirSync(dataDir, { recursive: true });
const log = (message) => {
  try { fs.appendFileSync(logFile, `[${new Date().toISOString()}] ${message}\n`); } catch { /* ignore */ }
};

let serverProcess = null;
let win = null;
let serverPort = 0;

function freePort() {
  return new Promise((resolve, reject) => {
    const srv = net.createServer();
    srv.unref();
    srv.on('error', reject);
    srv.listen(0, '127.0.0.1', () => {
      const { port } = srv.address();
      srv.close(() => resolve(port));
    });
  });
}

async function waitForHealth(port, timeoutMs = 40000) {
  const started = Date.now();
  while (Date.now() - started < timeoutMs) {
    try {
      const res = await fetch(`http://127.0.0.1:${port}/api/health`);
      if (res.ok) return await res.json();
    } catch { /* not up yet */ }
    await new Promise((r) => setTimeout(r, 250));
  }
  throw new Error(`Local API did not answer within ${Math.round(timeoutMs / 1000)}s. See ${logFile}`);
}

function startServer(port) {
  const entry = path.join(appRoot, 'server', 'index.mjs');
  if (!fs.existsSync(entry)) throw new Error(`Missing server entry: ${entry}`);
  serverProcess = spawn(process.execPath, [entry], {
    cwd: appRoot,
    env: {
      ...process.env,
      ELECTRON_RUN_AS_NODE: '1',
      PORT: String(port),
      HOST: '127.0.0.1',
      ENNA_DATA_DIR: dataDir,
      NODE_NO_WARNINGS: '1',
    },
    stdio: ['ignore', 'pipe', 'pipe'],
    windowsHide: true,
  });
  serverProcess.stdout?.on('data', (d) => log(`out: ${d.toString().trim()}`));
  serverProcess.stderr?.on('data', (d) => log(`err: ${d.toString().trim()}`));
  serverProcess.on('exit', (code) => log(`server exited with ${code}`));
}

function buildMenu() {
  const template = [
    ...(process.platform === 'darwin' ? [{ role: 'appMenu' }] : []),
    {
      label: 'File',
      submenu: [
        { label: 'Open data folder', click: () => shell.openPath(dataDir) },
        { label: 'Open in browser', click: () => serverPort && shell.openExternal(`http://127.0.0.1:${serverPort}/`) },
        { type: 'separator' },
        { role: 'quit' },
      ],
    },
    { label: 'View', submenu: [{ role: 'reload' }, { role: 'toggleDevTools' }, { type: 'separator' }, { role: 'resetZoom' }, { role: 'zoomIn' }, { role: 'zoomOut' }, { role: 'togglefullscreen' }] },
    {
      label: 'Help',
      submenu: [
        { label: 'Recognition key (Settings)', click: () => win?.loadURL(`http://127.0.0.1:${serverPort}/settings`) },
        { label: 'About Enna Ragam?', click: () => dialog.showMessageBox(win, {
          type: 'info',
          title: 'Enna Ragam?',
          message: `Enna Ragam? ${app.getVersion()}`,
          detail: 'Hear the music. Discover the raga.\n\nLibrary and data folder:\n' + dataDir,
        }) },
      ],
    },
  ];
  Menu.setApplicationMenu(Menu.buildFromTemplate(template));
}

async function createWindow() {
  serverPort = await freePort();
  log(`starting server on ${serverPort} (root ${appRoot}, data ${dataDir})`);
  startServer(serverPort);
  const health = await waitForHealth(serverPort);
  log(`health: ${JSON.stringify(health.counts ?? {})}`);

  if (SMOKE) {
    console.log(JSON.stringify({ ok: true, port: serverPort, dataDir, counts: health.counts, recognition: health.recognition }, null, 2));
    app.exit(0);
    return;
  }

  const ses = session.defaultSession;
  ses.setPermissionRequestHandler((_wc, permission, callback) => {
    callback(permission === 'media' || permission === 'microphone' || permission === 'audioCapture');
  });
  ses.setPermissionCheckHandler((_wc, permission) => permission === 'media' || permission === 'microphone' || permission === 'audioCapture');

  win = new BrowserWindow({
    width: 1280,
    height: 900,
    minWidth: 900,
    minHeight: 620,
    backgroundColor: '#100c0a',
    show: false,
    autoHideMenuBar: false,
    title: 'Enna Ragam?',
    icon: path.join(appRoot, 'build', 'icon.png'),
    webPreferences: { contextIsolation: true, nodeIntegration: false, sandbox: true },
  });
  win.once('ready-to-show', () => win.show());
  win.on('closed', () => { win = null; });
  // external links open in the real browser, never inside the app window
  win.webContents.setWindowOpenHandler(({ url }) => { shell.openExternal(url); return { action: 'deny' }; });
  buildMenu();
  await win.loadURL(`http://127.0.0.1:${serverPort}/`);
}

app.whenReady().then(() => {
  createWindow().catch((err) => {
    log(`fatal: ${err.stack || err.message}`);
    if (SMOKE) { console.error(err.message); app.exit(1); }
    else dialog.showErrorBox('Enna Ragam? could not start', `${err.message}\n\nLog: ${logFile}`);
  });
  app.on('activate', () => { if (BrowserWindow.getAllWindows().length === 0) createWindow().catch(() => {}); });
});

app.on('window-all-closed', () => { if (process.platform !== 'darwin') app.quit(); });
app.on('before-quit', () => { if (serverProcess && !serverProcess.killed) serverProcess.kill(); });
process.on('exit', () => { if (serverProcess && !serverProcess.killed) serverProcess.kill(); });

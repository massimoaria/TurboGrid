import { app, BrowserWindow, Menu, net, protocol } from 'electron';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

/** The built game, inside the app. */
const GAME = path.join(import.meta.dirname, '..', 'dist');
const ORIGIN = 'game://turbogrid';

// A real origin of its own: settings and saved games stay in the same place from version to version.
protocol.registerSchemesAsPrivileged([{ scheme: 'game', privileges: { standard: true, secure: true, supportFetchAPI: true } }]);

function serveGame() {
  protocol.handle('game', ({ url }) => {
    const { pathname } = new URL(url);
    const file = path.join(GAME, pathname === '/' ? 'index.html' : decodeURIComponent(pathname));
    if (!file.startsWith(GAME + path.sep)) return new Response(null, { status: 404 });
    return net.fetch(pathToFileURL(file).href);
  });
}

function createMenu() {
  const view = { label: 'Turbo Grid', submenu: [{ role: 'togglefullscreen', ...(process.platform === 'win32' && { accelerator: 'F11' }) }, { role: 'quit' }] };
  Menu.setApplicationMenu(Menu.buildFromTemplate(process.platform === 'darwin' ? [{ role: 'appMenu' }, { label: 'View', submenu: [{ role: 'togglefullscreen' }] }, { role: 'windowMenu' }] : [view]));
}

function createWindow() {
  const window = new BrowserWindow({
    width: 1600,
    height: 900,
    minWidth: 960,
    minHeight: 540,
    show: false,
    backgroundColor: '#14100d',
    autoHideMenuBar: true,
    webPreferences: {
      sandbox: true,
      contextIsolation: true,
      nodeIntegration: false,
      // So that a player who only has a controller hears the sound too.
      autoplayPolicy: 'no-user-gesture-required',
    },
  });
  // The game never leaves its own page.
  window.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  window.webContents.on('will-navigate', (event, url) => {
    if (!url.startsWith(`${ORIGIN}/`)) event.preventDefault();
  });
  window.once('ready-to-show', () => {
    window.maximize();
    window.show();
  });
  void window.loadURL(`${ORIGIN}/`);
}

// Two copies would write over each other's saved games.
if (app.requestSingleInstanceLock()) {
  app.on('second-instance', () => {
    const [window] = BrowserWindow.getAllWindows();
    if (window?.isMinimized()) window.restore();
    window?.focus();
  });
  app.on('window-all-closed', () => app.quit());
  void app.whenReady().then(() => {
    serveGame();
    createMenu();
    createWindow();
  });
} else app.quit();

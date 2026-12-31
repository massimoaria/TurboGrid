import { app, BrowserWindow, ipcMain, Menu, net, protocol, systemPreferences } from 'electron';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { computerName, createLan } from './lan.js';

/** The built game, inside the app. */
const GAME = path.join(import.meta.dirname, '..', 'dist');
const ORIGIN = 'game://turbogrid';
/** During development the game may come from its server. Never in the app given to the players. */
const START = (!app.isPackaged && process.env.TURBOGRID_URL) || `${ORIGIN}/`;

// A real origin of its own: settings and saved games stay in the same place from version to version.
protocol.registerSchemesAsPrivileged([{ scheme: 'game', privileges: { standard: true, secure: true, supportFetchAPI: true } }]);

// On a Mac a letter held down opens the menu of its accents, which may keep the keys that follow, releases included.
if (process.platform === 'darwin') systemPreferences.setUserDefault('ApplePressAndHoldEnabled', 'boolean', false);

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

/** Connections on the local network, asked for by the game. */
function connectLan(window) {
  const { webContents } = window;
  const lan = createLan((event) => {
    if (!webContents.isDestroyed()) webContents.send('lan', event);
  });
  /** The race of everybody goes on even if this window is covered. */
  const connected = (on) => webContents.setBackgroundThrottling(!on);
  const leave = () => {
    lan.leave();
    if (!webContents.isDestroyed()) connected(false);
  };
  ipcMain.handle('lan:host', async (_, info) => {
    const addresses = await lan.host(info);
    connected(true);
    return addresses;
  });
  ipcMain.handle('lan:join', async (_, address) => {
    await lan.join(String(address));
    connected(true);
  });
  ipcMain.on('lan:describe', (_, info) => lan.describe(info));
  ipcMain.on('lan:leave', leave);
  ipcMain.on('lan:search', () => void lan.search().catch(() => undefined));
  ipcMain.on('lan:send', (_, peer, text) => lan.send(peer, String(text)));
  ipcMain.on('lan:fast', (_, peer, data) => {
    if (data instanceof Uint8Array) lan.sendFast(peer, data);
  });
  webContents.on('did-start-navigation', ({ isMainFrame, isSameDocument }) => {
    if (isMainFrame && !isSameDocument) leave();
  });
  window.on('closed', leave);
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
      preload: path.join(import.meta.dirname, 'preload.cjs'),
      additionalArguments: [`--computer-name=${encodeURIComponent(computerName())}`],
      // So that a player who only has a controller hears the sound too.
      autoplayPolicy: 'no-user-gesture-required',
    },
  });
  connectLan(window);
  // The game never leaves its own page.
  window.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  window.webContents.on('will-navigate', (event, url) => {
    if (!url.startsWith(START)) event.preventDefault();
  });
  window.once('ready-to-show', () => {
    window.maximize();
    window.show();
  });
  void window.loadURL(START);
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

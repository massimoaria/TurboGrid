/* The only door between the game and the computer: connections on the local network. */
const { contextBridge, ipcRenderer } = require('electron');

const NAME = '--computer-name=';
const name = process.argv.find((a) => a.startsWith(NAME))?.slice(NAME.length) ?? '';
let listener = () => undefined;
ipcRenderer.on('lan', (_, event) => listener(event));

contextBridge.exposeInMainWorld('turboGridLan', {
  computerName: decodeURIComponent(name),
  host: (info) => ipcRenderer.invoke('lan:host', info),
  join: (address) => ipcRenderer.invoke('lan:join', address),
  describe: (info) => ipcRenderer.send('lan:describe', info),
  leave: () => ipcRenderer.send('lan:leave'),
  search: () => ipcRenderer.send('lan:search'),
  send: (peer, text) => ipcRenderer.send('lan:send', peer, text),
  sendFast: (peer, data) => ipcRenderer.send('lan:fast', peer, data),
  listen: (next) => {
    listener = next;
  },
});

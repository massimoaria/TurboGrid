import dgram from 'node:dgram';
import { randomInt } from 'node:crypto';
import net from 'node:net';
import os from 'node:os';

/** Both for the messages that must arrive (TCP) and for those that must be quick (UDP). */
export const PORT = 47810;
const QUESTION = Buffer.from('TurboGrid?');
const ANSWER = Buffer.from('TurboGrid!');
/** A silent connection is closed after this long; a sign of life is sent more often (ms). */
const SILENCE = 5000;
const HEARTBEAT = 1000;
const JOIN_TIMEOUT = 4000;
/** Longest text and quick message (bytes). */
const MAX_TEXT = 64 * 1024;
const MAX_FAST = 8 * 1024;
const MAX_PEERS = 8;
/** Text waiting to leave: beyond this the other side is stuck. */
const MAX_WAITING = 1024 * 1024;

function networks() {
  return Object.values(os.networkInterfaces())
    .flat()
    .filter((i) => i && i.family === 'IPv4' && !i.internal);
}

/** The address that reaches every computer of a network. */
function broadcastOf({ address, netmask }) {
  const mask = netmask.split('.').map(Number);
  return address.split('.').map((part, i) => (Number(part) & mask[i]) | (~mask[i] & 255)).join('.');
}

/** Splits a stream into lines. An empty line is only a sign of life. */
function onLines(socket, handle) {
  let rest = '';
  socket.setEncoding('utf8');
  socket.on('data', (chunk) => {
    const lines = (rest + chunk).split('\n');
    rest = lines.pop() ?? '';
    if (rest.length > MAX_TEXT) return socket.destroy();
    for (const line of lines) if (line && !socket.destroyed) handle(line);
  });
}

/** Keeps the connection alive, and notices when the other side is no longer there. */
function watch(socket, onBeat) {
  socket.setNoDelay(true);
  let heardAt = Date.now();
  socket.on('data', () => (heardAt = Date.now()));
  const timer = setInterval(() => {
    if (Date.now() - heardAt > SILENCE || socket.writableLength > MAX_WAITING) return socket.destroy();
    socket.write('\n');
    onBeat?.();
  }, HEARTBEAT);
  socket.on('close', () => clearInterval(timer));
  socket.on('error', () => socket.destroy());
}

const withToken = (token, data) => {
  const packet = Buffer.allocUnsafe(4 + data.length);
  packet.writeUInt32BE(token, 0);
  packet.set(data, 4);
  return packet;
};

/** The connections of this computer, as host or as guest. `emit` receives what happens. */
export function createLan(emit, port = PORT) {
  /** @type {{ close: () => void, send: (peer: number, text: string) => void, sendFast: (peer: number, data: Uint8Array) => void } | null} */
  let role = null;
  let info = {};
  let searcher = null;

  function leave() {
    const old = role;
    role = null;
    old?.close();
    searcher?.close();
    searcher = null;
  }

  function openUdp(options, onMessage) {
    return new Promise((resolve, reject) => {
      const udp = dgram.createSocket('udp4');
      udp.once('error', reject);
      udp.bind(options, () => {
        udp.off('error', reject);
        // Unreachable computers must not stop the game.
        udp.on('error', () => undefined);
        udp.on('message', onMessage);
        resolve(udp);
      });
    });
  }

  async function host(about) {
    leave();
    info = about;
    const peers = new Map();
    let nextId = 1;
    const server = net.createServer((socket) => {
      if (peers.size >= MAX_PEERS) return socket.destroy();
      const id = nextId++;
      const peer = { socket, token: randomInt(1, 2 ** 32), address: null };
      peers.set(id, peer);
      watch(socket);
      socket.write(`${JSON.stringify({ token: peer.token })}\n`);
      onLines(socket, (text) => emit({ type: 'text', peer: id, text }));
      socket.on('close', () => {
        peers.delete(id);
        if (role === self) emit({ type: 'close', peer: id });
      });
      emit({ type: 'open', peer: id });
    });
    const self = {
      close: () => {
        server.close();
        udp?.close();
        for (const { socket } of peers.values()) socket.destroy();
      },
      send: (id, text) => peers.get(id)?.socket.write(`${text}\n`),
      sendFast: (id, data) => {
        const peer = peers.get(id);
        if (peer?.address) udp.send(withToken(peer.token, data), peer.address.port, peer.address.address);
      },
    };
    let udp = null;
    await new Promise((resolve, reject) => {
      server.once('error', reject);
      server.listen(port, '0.0.0.0', resolve);
    });
    server.on('error', () => undefined);
    try {
      udp = await openUdp({ port, address: '0.0.0.0' }, (data, from) => {
        if (data.equals(QUESTION)) return udp.send(Buffer.concat([ANSWER, Buffer.from(JSON.stringify(info))]), from.port, from.address);
        if (data.length < 4 || data.length > MAX_FAST) return;
        const token = data.readUInt32BE(0);
        for (const [id, peer] of peers) {
          if (peer.token !== token) continue;
          peer.address = from;
          if (data.length > 4) emit({ type: 'fast', peer: id, data: new Uint8Array(data.subarray(4)) });
        }
      });
    } catch (error) {
      server.close();
      throw error;
    }
    role = self;
    return networks().map(({ address }) => address);
  }

  async function join(address) {
    leave();
    if (net.isIPv4(address) === false) throw new Error('address');
    let token = null;
    const udp = await openUdp({ port: 0, address: '0.0.0.0' }, (data, from) => {
      if (from.address !== address || data.length <= 4 || data.length > MAX_FAST || data.readUInt32BE(0) !== token) return;
      if (role === self) emit({ type: 'fast', peer: 0, data: new Uint8Array(data.subarray(4)) });
    });
    const socket = net.connect({ port, host: address });
    const sendFast = (data) => {
      if (token !== null) udp.send(withToken(token, data), port, address);
    };
    const self = {
      close: () => {
        socket.destroy();
        udp.close();
      },
      send: (_, text) => socket.write(`${text}\n`),
      sendFast: (_, data) => sendFast(data),
    };
    try {
      await new Promise((resolve, reject) => {
        const timer = setTimeout(() => reject(new Error('timeout')), JOIN_TIMEOUT);
        const settle = (then) => (value) => {
          clearTimeout(timer);
          then(value);
        };
        socket.once('error', settle(reject));
        socket.once('close', settle(() => reject(new Error('closed'))));
        // The first line opens the way for the quick messages.
        onLines(socket, (text) => {
          if (token !== null) return emit({ type: 'text', peer: 0, text });
          try {
            token = Number(JSON.parse(text).token);
          } catch {
            return socket.destroy();
          }
          sendFast(Buffer.alloc(0));
          role = self;
          settle(resolve)();
        });
        // The host must always know where to answer.
        watch(socket, () => sendFast(Buffer.alloc(0)));
      });
    } catch (error) {
      self.close();
      throw error;
    }
    socket.on('close', () => {
      if (role !== self) return;
      leave();
      emit({ type: 'close', peer: 0 });
    });
  }

  /** The host answers to who asks, so those who look for a game need no open door in their firewall. */
  async function search() {
    searcher ??= await openUdp({ port: 0, address: '0.0.0.0' }, (data, from) => {
      if (data.length > MAX_FAST || !data.subarray(0, ANSWER.length).equals(ANSWER)) return;
      try {
        emit({ type: 'found', address: from.address, info: JSON.parse(data.subarray(ANSWER.length).toString()) });
      } catch {
        // Not one of ours.
      }
    });
    searcher.setBroadcast(true);
    for (const address of new Set(['127.0.0.1', '255.255.255.255', ...networks().map(broadcastOf)])) searcher.send(QUESTION, port, address, () => undefined);
  }

  return {
    host,
    join,
    leave,
    search,
    describe: (about) => (info = about),
    send: (peer, text) => {
      if (text.length <= MAX_TEXT && !text.includes('\n')) role?.send(peer, text);
    },
    sendFast: (peer, data) => {
      if (data.length <= MAX_FAST - 4) role?.sendFast(peer, data);
    },
  };
}

export const computerName = () => os.hostname().replace(/\.(local|lan|home)$/i, '');

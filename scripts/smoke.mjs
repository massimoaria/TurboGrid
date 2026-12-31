/**
 * Starts the packaged app and checks that it draws, remembers, and that two copies can talk over the network.
 *   node scripts/smoke.mjs "release/mac-arm64/Turbo Grid.app/Contents/MacOS/Turbo Grid"
 */
import { spawn } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';

const [program] = process.argv.slice(2);
const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const folder = mkdtempSync(path.join(tmpdir(), 'turbogrid-'));
const running = new Set();

async function launch(name, port) {
  // The last switch draws without a graphics card, as on the computers of GitHub.
  const child = spawn(program, [`--remote-debugging-port=${port}`, `--user-data-dir=${path.join(folder, name)}`, '--enable-unsafe-swiftshader'], { stdio: 'ignore' });
  running.add(child);
  const ended = new Promise((resolve) => child.on('exit', resolve)).then(() => running.delete(child));
  let page;
  for (let i = 0; i < 100 && !page; i++) {
    await wait(300);
    const list = await fetch(`http://127.0.0.1:${port}/json`).then((r) => r.json(), () => []);
    page = list.find((t) => t.type === 'page');
  }
  if (!page) throw new Error(`${name}: the window did not open`);
  const socket = new WebSocket(page.webSocketDebuggerUrl);
  await new Promise((resolve) => (socket.onopen = resolve));
  const errors = [];
  const waiting = new Map();
  let id = 0;
  socket.onmessage = ({ data }) => {
    const message = JSON.parse(data);
    if (message.id) waiting.get(message.id)?.(message.result);
    else if (message.method === 'Runtime.exceptionThrown') errors.push(message.params.exceptionDetails.exception?.description ?? 'error');
  };
  const send = (method, params = {}) =>
    new Promise((resolve) => {
      waiting.set(++id, resolve);
      socket.send(JSON.stringify({ id, method, params }));
    });
  await send('Runtime.enable');
  const run = async (expression) => {
    const { result, exceptionDetails } = await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true });
    if (exceptionDetails) throw new Error(`${name}: ${exceptionDetails.exception?.description ?? exceptionDetails.text}`);
    return result.value;
  };
  const key = async (code, text) => {
    for (const type of ['keyDown', 'keyUp']) await send('Input.dispatchKeyEvent', { type, code, key: text });
    await wait(400);
  };
  for (let i = 0; i < 60 && !(await run('document.querySelector("canvas") !== null')); i++) await wait(500);
  await wait(2000);
  const shrink = () => send('Emulation.setDeviceMetricsOverride', { width: 320, height: 180, deviceScaleFactor: 1, mobile: false });
  return { run, key, errors, shrink, screenshot: async () => (await send('Page.captureScreenshot', { format: 'png' })).data.length, quit: () => (child.kill(), ended) };
}

function check(what, ok) {
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${what}`);
  if (!ok) process.exitCode = 1;
}

try {
  const [one, two] = await Promise.all([launch('one', 9411), launch('two', 9412)]);
  // An empty window makes a picture of a few KB.
  check('the menu is drawn', (await one.screenshot()) > 100_000);
  await one.key('Space', ' ');
  await one.key('KeyD', 'd');
  check('settings are saved', String(await one.run('localStorage["turboGrid.settings"]')).includes('"track"'));

  // Without a graphics card, two full windows leave no time for the network.
  await Promise.all([one.shrink(), two.shrink()]);
  await wait(2000);
  const listen = 'window.seen = []; turboGridLan.listen((e) => seen.push(e));';
  const heard = async (app, type) => {
    const start = Date.now();
    while (Date.now() - start < 20_000) {
      const found = await app.run(`JSON.stringify(seen.find((e) => e.type === "${type}") ?? null)`);
      if (found !== 'null') {
        console.log(`     "${type}" after ${Date.now() - start} ms`);
        return JSON.parse(found);
      }
      await wait(50);
    }
    console.log(`     no "${type}", only ${await app.run('JSON.stringify(seen.map((e) => e.type))')}`);
    return null;
  };
  const pace = 'new Promise((done) => { let n = 0; const f = () => (n++, requestAnimationFrame(f)); f(); setTimeout(() => done(n / 2), 2000); })';
  console.log(`     frames a second: ${await Promise.all([one.run(pace), two.run(pace)])}`);
  await one.run(`${listen} turboGridLan.host({ name: turboGridLan.computerName, build: 'x', players: 0 })`);
  await two.run(`${listen} turboGridLan.search()`);
  check('a game is found', (await heard(two, 'found'))?.info.build === 'x');
  const start = Date.now();
  await two.run('turboGridLan.join("127.0.0.1")');
  console.log(`     joined in ${Date.now() - start} ms`);
  const peer = (await heard(one, 'open'))?.peer;
  await two.run('turboGridLan.send(0, "hello")');
  check('text arrives', (await heard(one, 'text'))?.text === 'hello');
  await two.run('turboGridLan.sendFast(0, new Uint8Array([7]))');
  check('quick messages arrive', (await heard(one, 'fast')) !== null);
  await one.run(`turboGridLan.sendFast(${peer}, new Uint8Array([8]))`);
  check('and come back', (await heard(two, 'fast')) !== null);
  await two.quit();
  check('who leaves is noticed', peer !== undefined && (await heard(one, 'close'))?.peer === peer);
  check('no errors', one.errors.length + two.errors.length === 0);
  for (const error of [...one.errors, ...two.errors]) console.log(error);
  await one.quit();
} catch (error) {
  console.error(error);
  process.exitCode = 1;
} finally {
  for (const child of running) child.kill();
  await wait(1000);
  rmSync(folder, { recursive: true, force: true, maxRetries: 5, retryDelay: 500 });
}
process.exit();

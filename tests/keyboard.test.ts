import { describe, expect, it } from 'vitest';
import { combine } from '../src/input/gamepad';
import { bindKey, DEFAULT_KEYS, defaultKeys, parseKeys } from '../src/data/keys';
import { Keyboard } from '../src/input/keyboard';

function setup() {
  const target = new EventTarget();
  const keyboard = new Keyboard(target as unknown as Window);
  const send = (type: string, code = '', key = ''): void => {
    target.dispatchEvent(Object.assign(new Event(type), { code, key }));
  };
  return { send, keyboard, command: () => combine(keyboard.command(DEFAULT_KEYS.wasd), keyboard.command(DEFAULT_KEYS.arrows)) };
}

const IDLE = { throttle: 0, brake: 0, steer: 0, boost: false };

describe('keyboard', () => {
  it('maps both key sets to the same command', () => {
    for (const [gas, left] of [['KeyW', 'KeyA'], ['ArrowUp', 'ArrowLeft']] as const) {
      const { send, command } = setup();
      send('keydown', gas);
      send('keydown', left);
      expect(command()).toEqual({ ...IDLE, throttle: 1, steer: -1 });
      send('keyup', gas);
      send('keyup', left);
      expect(command()).toEqual(IDLE);
    }
  });

  it('obeys the last direction pressed, even if a release was lost', () => {
    const { send, keyboard, command } = setup();
    send('keydown', 'KeyA');
    send('keydown', 'KeyD');
    expect(command().steer).toBe(1);
    send('keyup', 'KeyD');
    send('keydown', 'KeyD');
    expect(command().steer).toBe(1);
    send('keyup', 'KeyD');
    expect(command().steer).toBe(-1);
    keyboard.release('KeyA');
    expect(command().steer).toBe(0);
  });

  it('never leaves keys stuck when their release is lost', () => {
    const { send, keyboard, command } = setup();
    const recoveries = [
      () => send('blur'),
      () => send('keyup', 'MetaLeft', 'Meta'),
      () => keyboard.releaseAll(),
      () => (send('keyup', 'PageUp'), send('keyup', 'Home')),
    ];
    for (const recover of recoveries) {
      send('keydown', 'ArrowUp');
      send('keydown', 'ArrowLeft');
      recover();
      expect(command()).toEqual(IDLE);
    }
  });
});

describe('chosen keys', () => {
  it('drive the car, and are handed over while choosing', () => {
    const { send, keyboard } = setup();
    const keys = defaultKeys();
    expect(bindKey(keys, 'wasd', 'boost', 'ShiftLeft')).toBe(true);
    send('keydown', 'ShiftLeft');
    expect(keyboard.command(keys.wasd).boost).toBe(true);
    const seen: string[] = [];
    keyboard.onCode = (code) => seen.push(code) > 0;
    send('keydown', 'KeyW');
    expect(seen).toEqual(['KeyW']);
    expect(keyboard.command(keys.wasd).throttle).toBe(0);
  });

  it('swap when already taken, and refuse those of the game', () => {
    const keys = defaultKeys();
    bindKey(keys, 'wasd', 'throttle', 'ArrowUp');
    expect([keys.wasd.throttle, keys.arrows.throttle]).toEqual(['ArrowUp', 'KeyW']);
    for (const code of ['Escape', 'KeyR', 'KeyQ', 'MetaLeft', '']) expect(bindKey(keys, 'wasd', 'boost', code)).toBe(false);
    expect(parseKeys(structuredClone(keys))).toEqual(keys);
  });

  it('go back to the usual ones if the saved ones are damaged', () => {
    const twice = defaultKeys();
    twice.arrows.boost = twice.wasd.boost;
    for (const bad of [null, 'x', {}, { wasd: { throttle: 3 } }, twice]) expect(parseKeys(bad)).toEqual(defaultKeys());
  });
});

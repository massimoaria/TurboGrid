import { describe, expect, it } from 'vitest';
import { Keyboard, SINGLE_PLAYER_KEYS } from '../src/input/keyboard';

function setup() {
  const target = new EventTarget();
  const keyboard = new Keyboard(target as unknown as Window);
  const send = (type: string, code = '', key = ''): void => {
    target.dispatchEvent(Object.assign(new Event(type), { code, key }));
  };
  return { send, keyboard, command: () => keyboard.command(SINGLE_PLAYER_KEYS) };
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

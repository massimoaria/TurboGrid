import { describe, expect, it, vi } from 'vitest';
import { combine, GamepadInput, readPad } from '../src/input/gamepad';
import { IDLE } from '../src/sim/car';

function fakePad(index = 0) {
  return {
    index,
    id: 'Xbox Wireless Controller (STANDARD GAMEPAD Vendor: 045e Product: 0b13)',
    axes: [0, 0, 0, 0],
    buttons: Array.from({ length: 17 }, () => ({ pressed: false, touched: false, value: 0 })),
  };
}
type FakePad = ReturnType<typeof fakePad>;
const press = (pad: FakePad, button: number, value = 1): void => {
  pad.buttons[button] = { pressed: value > 0, touched: value > 0, value };
};

describe('reading a controller', () => {
  it('uses analogue triggers and stick', () => {
    const pad = fakePad();
    press(pad, 7, 0.5);
    pad.axes[0] = -0.5;
    const { throttle, brake, steer } = readPad(pad);
    expect(throttle).toBeGreaterThan(0.4);
    expect(throttle).toBeLessThan(0.55);
    expect(brake).toBe(0);
    expect(steer).toBeLessThan(-0.2);
    expect(steer).toBeGreaterThan(-0.5);
  });

  it('ignores a drifting stick and reaches full lock at the end', () => {
    const pad = fakePad();
    pad.axes[0] = 0.1;
    expect(readPad(pad)).toEqual(IDLE);
    pad.axes[0] = 0.96;
    expect(readPad(pad).steer).toBe(1);
  });

  it('accepts D-pad steering, digital triggers and missing controls', () => {
    const pad = fakePad();
    press(pad, 14);
    pad.buttons[6] = { pressed: true, touched: true, value: 0 };
    expect(readPad(pad)).toMatchObject({ steer: -1, brake: 1 });
    expect(readPad({ index: 0, id: 'x', axes: [], buttons: [] })).toEqual(IDLE);
  });

  it('combines with the keyboard, strongest first', () => {
    const keys = { ...IDLE, steer: -1, throttle: 1 };
    const pad = { ...IDLE, steer: 0.4, brake: 0.3, boost: true };
    expect(combine(keys, pad)).toEqual({ throttle: 1, brake: 0.3, steer: -1, boost: true });
  });
});

describe('controller in use', () => {
  it('fires a button once per press and reports disconnection once', () => {
    const pads: (FakePad | null)[] = [fakePad()];
    const lost = vi.fn();
    const start = vi.fn();
    const input = new GamepadInput(() => pads, lost);
    input.onPress('start', start);
    input.poll();
    expect(input.name).toBeNull();

    press(pads[0]!, 9);
    input.poll();
    input.poll();
    expect(input.name).toBe('Xbox Wireless Controller');
    expect(start).toHaveBeenCalledTimes(1);

    press(pads[0]!, 7);
    input.poll();
    expect(input.command.throttle).toBe(1);
    pads[0] = null;
    input.poll();
    input.poll();
    expect(input.command).toEqual(IDLE);
    expect(lost).toHaveBeenCalledTimes(1);
  });

  it('switches to another controller when one of its buttons is pressed', () => {
    const pads = [fakePad(0), fakePad(1)];
    const input = new GamepadInput(() => pads, () => undefined);
    press(pads[0]!, 7);
    input.poll();
    press(pads[0]!, 7, 0);
    press(pads[1]!, 6);
    input.poll();
    expect(input.command).toMatchObject({ throttle: 0, brake: 1 });
  });
});

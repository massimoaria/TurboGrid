import { describe, expect, it, vi } from 'vitest';
import { combine, Gamepads, readPad } from '../src/input/gamepad';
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

describe('several controllers', () => {
  it('keeps them apart, firing each button once per press', () => {
    const pads: (FakePad | null)[] = [fakePad(0), null, fakePad(2)];
    const [pressed, lost] = [vi.fn(), vi.fn()];
    const input = new Gamepads(() => pads, pressed, lost);
    input.poll();
    expect(pressed).not.toHaveBeenCalled();
    expect(input.name(0)).toBe('Xbox Wireless Controller');

    press(pads[0]!, 9);
    press(pads[2]!, 0);
    pads[2]!.axes[1] = -1;
    input.poll();
    input.poll();
    expect(pressed.mock.calls).toEqual([[0, 'start'], [2, 'confirm'], [2, 'up']]);

    press(pads[0]!, 7);
    input.poll();
    expect(input.command(0).throttle).toBe(1);
    expect(input.command(2)).toMatchObject({ throttle: 0, boost: true });
    expect(input.anyCommand()).toMatchObject({ throttle: 1, boost: true });

    pads[0] = null;
    input.poll();
    input.poll();
    expect(lost.mock.calls).toEqual([[0]]);
    expect(input.command(0)).toEqual(IDLE);
    expect(input.isConnected(2)).toBe(true);
  });
});

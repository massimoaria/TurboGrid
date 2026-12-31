import type { DeviceId, MenuAction } from '../core/lobby';
import type { KeySets } from '../data/keys';
import type { Command } from '../sim/car';
import { combine, type Gamepads, type PadAction } from './gamepad';
import type { Keyboard } from './keyboard';

/** Menu meaning of the keys of the two sets. */
const MENU_KEYS: Readonly<Record<string, readonly [DeviceId, MenuAction]>> = {
  Space: ['wasd', 'confirm'],
  KeyW: ['wasd', 'up'],
  KeyS: ['wasd', 'down'],
  KeyA: ['wasd', 'left'],
  KeyD: ['wasd', 'right'],
  Enter: ['arrows', 'confirm'],
  ArrowUp: ['arrows', 'up'],
  ArrowDown: ['arrows', 'down'],
  ArrowLeft: ['arrows', 'left'],
  ArrowRight: ['arrows', 'right'],
};

export function onMenuKeys(keyboard: Keyboard, handler: (device: DeviceId, action: MenuAction) => void): void {
  for (const [code, [device, action]] of Object.entries(MENU_KEYS)) keyboard.onPress(code, () => handler(device, action));
}

export function padMenuAction(action: PadAction): MenuAction | null {
  if (action === 'start') return 'confirm';
  return action === 'top' ? null : action;
}

export const padIndex = (device: DeviceId): number | null => (device.startsWith('pad') ? Number(device.slice(3)) : null);

/** Driving command of one device. */
export function deviceCommand(device: DeviceId, keyboard: Keyboard, gamepads: Gamepads, keys: KeySets): Command {
  if (device === 'wasd' || device === 'arrows') return keyboard.command(keys[device]);
  return gamepads.command(padIndex(device) ?? -1);
}

/** Every device together: a single player can use any of them. */
export function anyCommand(keyboard: Keyboard, gamepads: Gamepads, sets: KeySets): Command {
  const keys = combine(keyboard.command(sets.wasd), keyboard.command(sets.arrows));
  return combine(keys, gamepads.anyCommand());
}

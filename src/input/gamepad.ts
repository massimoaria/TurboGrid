import { GAMEPAD } from '../data/input';
import { IDLE, type Command } from '../sim/car';
import { clamp } from '../sim/math';

/** Indices of the W3C "standard" layout, shared by Xbox, PlayStation and most controllers. */
const BUTTON = {
  /** Xbox A, PlayStation ✕ */
  bottom: 0,
  /** Xbox B, PlayStation ○ */
  right: 1,
  /** Xbox Y, PlayStation △ */
  top: 3,
  leftTrigger: 6,
  rightTrigger: 7,
  start: 9,
  dpadUp: 12,
  dpadDown: 13,
  dpadLeft: 14,
  dpadRight: 15,
} as const;
const STICK_X = 0;
const STICK_Y = 1;
/** Stick travel that counts as a press in the menus. */
const MENU_STICK = 0.6;

export type PadAction = 'confirm' | 'back' | 'top' | 'start' | 'up' | 'down' | 'left' | 'right';
type PadLike = Pick<Gamepad, 'index' | 'id' | 'axes' | 'buttons'>;

function trigger(pad: PadLike, index: number): number {
  const button = pad.buttons[index];
  if (!button) return 0;
  // Digital triggers may only report `pressed`.
  const value = button.value > 0 ? button.value : button.pressed ? 1 : 0;
  return clamp((value - GAMEPAD.triggerDeadzone) / (1 - GAMEPAD.triggerDeadzone), 0, 1);
}

function stick(value: number): number {
  const { stickDeadzone, stickFull, stickCurve } = GAMEPAD;
  const travel = clamp((Math.abs(value) - stickDeadzone) / (stickFull - stickDeadzone), 0, 1);
  return travel === 0 ? 0 : Math.sign(value) * travel ** stickCurve;
}

export function readPad(pad: PadLike): Command {
  const pressed = (index: number): boolean => pad.buttons[index]?.pressed ?? false;
  const dpad = Number(pressed(BUTTON.dpadRight)) - Number(pressed(BUTTON.dpadLeft));
  return {
    throttle: trigger(pad, BUTTON.rightTrigger),
    brake: trigger(pad, BUTTON.leftTrigger),
    steer: dpad !== 0 ? dpad : stick(pad.axes[STICK_X] ?? 0),
    boost: pressed(BUTTON.bottom),
  };
}

/** Strongest request wins, so keyboard and controller can be used interchangeably. */
export function combine(a: Command, b: Command): Command {
  return {
    throttle: Math.max(a.throttle, b.throttle),
    brake: Math.max(a.brake, b.brake),
    steer: Math.abs(a.steer) >= Math.abs(b.steer) ? a.steer : b.steer,
    boost: a.boost || b.boost,
  };
}

function pressedActions(pad: PadLike): Set<PadAction> {
  const on = (index: number): boolean => pad.buttons[index]?.pressed ?? false;
  const x = pad.axes[STICK_X] ?? 0;
  const y = pad.axes[STICK_Y] ?? 0;
  const state: Record<PadAction, boolean> = {
    confirm: on(BUTTON.bottom),
    back: on(BUTTON.right),
    top: on(BUTTON.top),
    start: on(BUTTON.start),
    up: on(BUTTON.dpadUp) || y < -MENU_STICK,
    down: on(BUTTON.dpadDown) || y > MENU_STICK,
    left: on(BUTTON.dpadLeft) || x < -MENU_STICK,
    right: on(BUTTON.dpadRight) || x > MENU_STICK,
  };
  return new Set((Object.keys(state) as PadAction[]).filter((action) => state[action]));
}

interface PadState {
  /** Readable name. */
  name: string;
  command: Command;
  down: Set<PadAction>;
}

/** Every connected controller, each on its own. */
export class Gamepads {
  private readonly pads = new Map<number, PadState>();

  constructor(
    private readonly getPads: () => readonly (PadLike | null)[],
    private readonly onPress: (index: number, action: PadAction) => void,
    private readonly onDisconnect: (index: number) => void,
  ) {}

  /** Call once per rendered frame: browsers refresh controller data at that pace. */
  poll(): void {
    const connected = this.getPads().filter((p) => p !== null);
    for (const index of [...this.pads.keys()]) {
      if (connected.some((p) => p.index === index)) continue;
      this.pads.delete(index);
      this.onDisconnect(index);
    }
    for (const pad of connected) {
      const before = this.pads.get(pad.index)?.down;
      const down = pressedActions(pad);
      // Browsers append vendor codes: "Xbox Wireless Controller (STANDARD GAMEPAD Vendor: 045e ...)".
      const name = pad.id.replace(/\s*\(.*$/, '').trim() || pad.id;
      this.pads.set(pad.index, { name, command: readPad(pad), down });
      for (const action of down) if (!before?.has(action)) this.onPress(pad.index, action);
    }
  }

  isConnected(index: number): boolean {
    return this.pads.has(index);
  }

  name(index: number): string {
    return this.pads.get(index)?.name ?? '';
  }

  command(index: number): Command {
    return this.pads.get(index)?.command ?? IDLE;
  }

  /** All controllers together, for a single player who may pick up any of them. */
  anyCommand(): Command {
    return [...this.pads.values()].reduce((sum, { command }) => combine(sum, command), IDLE as Command);
  }
}

import { GAMEPAD } from '../data/input';
import { IDLE, type Command } from '../sim/car';
import { clamp } from '../sim/math';

/** Indices of the W3C "standard" layout, shared by Xbox, PlayStation and most controllers. */
const BUTTON = {
  /** Xbox A, PlayStation ✕ */
  bottom: 0,
  /** Xbox Y, PlayStation △ */
  top: 3,
  leftTrigger: 6,
  rightTrigger: 7,
  start: 9,
  dpadLeft: 14,
  dpadRight: 15,
} as const;
const STICK_X = 0;

export type PadAction = 'start' | 'top';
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

/** Follows the controller in use: the last one on which a button was pressed. */
export class GamepadInput {
  command: Command = IDLE;
  /** Readable name of the controller in use, or null. */
  name: string | null = null;

  private activeIndex: number | null = null;
  private readonly down: Record<PadAction, boolean> = { start: false, top: false };
  private readonly pressHandlers = new Map<PadAction, () => void>();

  constructor(
    private readonly getPads: () => readonly (PadLike | null)[],
    private readonly onDisconnect: () => void,
  ) {}

  onPress(action: PadAction, handler: () => void): void {
    this.pressHandlers.set(action, handler);
  }

  /** Call once per rendered frame: browsers refresh controller data at that pace. */
  poll(): void {
    const pads = this.getPads().filter((p) => p !== null);
    const used = pads.find((p) => p.index !== this.activeIndex && p.buttons.some((b) => b.pressed));
    const current = pads.find((p) => p.index === this.activeIndex);
    // Switch only when the current controller is at rest, so two of them do not fight.
    const pad = current?.buttons.some((b) => b.pressed) ? current : (used ?? current);

    if (!pad) {
      const lost = this.activeIndex !== null;
      this.activeIndex = null;
      this.name = null;
      this.command = IDLE;
      this.down.start = this.down.top = false;
      if (lost) this.onDisconnect();
      return;
    }
    this.activeIndex = pad.index;
    // Browsers append vendor codes: "Xbox Wireless Controller (STANDARD GAMEPAD Vendor: 045e ...)".
    this.name = pad.id.replace(/\s*\(.*$/, '').trim() || pad.id;
    this.command = readPad(pad);
    for (const action of ['start', 'top'] as const) {
      const pressed = pad.buttons[BUTTON[action]]?.pressed ?? false;
      const isNew = pressed && !this.down[action];
      this.down[action] = pressed;
      if (isNew) this.pressHandlers.get(action)?.();
    }
  }
}

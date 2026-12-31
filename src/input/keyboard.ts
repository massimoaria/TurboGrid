import type { Command } from '../sim/car';

type Action = 'throttle' | 'brake' | 'left' | 'right' | 'boost';
export type KeyBindings = Record<Action, readonly string[]>;

/** Single player: both key sets work. Values are `KeyboardEvent.code`. */
export const SINGLE_PLAYER_KEYS: KeyBindings = {
  throttle: ['KeyW', 'ArrowUp'],
  brake: ['KeyS', 'ArrowDown'],
  left: ['KeyA', 'ArrowLeft'],
  right: ['KeyD', 'ArrowRight'],
  boost: ['Space', 'Enter'],
};

export class Keyboard {
  private readonly held = new Set<string>();
  private readonly pressHandlers = new Map<string, () => void>();

  constructor(target: Window) {
    target.addEventListener('keydown', (e) => {
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      if (e.code === 'Space' || e.code.startsWith('Arrow')) e.preventDefault();
      if (!e.repeat) this.pressHandlers.get(e.code)?.();
      this.held.add(e.code);
    });
    target.addEventListener('keyup', (e) => {
      this.held.delete(e.code);
      // macOS does not send keyup for keys released while Cmd is down.
      if (e.key === 'Meta') this.held.clear();
    });
    target.addEventListener('blur', () => this.held.clear());
  }

  onPress(code: string, handler: () => void): void {
    this.pressHandlers.set(code, handler);
  }

  command(keys: KeyBindings): Command {
    const on = (action: Action): number => (keys[action].some((c) => this.held.has(c)) ? 1 : 0);
    return {
      throttle: on('throttle'),
      brake: on('brake'),
      steer: on('right') - on('left'),
      boost: on('boost') === 1,
    };
  }
}

import type { Command } from '../sim/car';

type Action = 'throttle' | 'brake' | 'left' | 'right' | 'boost';
export type KeyBindings = Record<Action, readonly string[]>;

/** Values are `KeyboardEvent.code`, so they do not depend on the layout. */
export const KEY_SETS = {
  wasd: { throttle: ['KeyW'], brake: ['KeyS'], left: ['KeyA'], right: ['KeyD'], boost: ['Space'] },
  arrows: { throttle: ['ArrowUp'], brake: ['ArrowDown'], left: ['ArrowLeft'], right: ['ArrowRight'], boost: ['Enter'] },
} as const satisfies Record<string, KeyBindings>;

/**
 * On Mac laptops Fn turns arrows into these keys: an arrow pressed before Fn and released
 * after it reports the other code, and would otherwise stay held forever.
 */
const FN_ARROWS: Readonly<Record<string, string>> = {
  Home: 'ArrowLeft',
  End: 'ArrowRight',
  PageUp: 'ArrowUp',
  PageDown: 'ArrowDown',
};

export class Keyboard {
  private readonly held = new Set<string>();
  private readonly pressHandlers = new Map<string, () => void>();

  /** Receives the typed text before anything else; returns true to keep the key for itself. */
  onType: ((key: string) => boolean) | null = null;

  constructor(target: Pick<Window, 'addEventListener'>) {
    target.addEventListener('keydown', (e) => {
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      // A key held down writes once, but goes on deleting.
      if (this.onType?.(e.repeat && e.key !== 'Backspace' ? '' : e.key)) {
        e.preventDefault();
        return;
      }
      if (e.code === 'Space' || e.code.startsWith('Arrow')) e.preventDefault();
      if (!e.repeat) this.pressHandlers.get(e.code)?.();
      this.held.add(e.code);
    });
    target.addEventListener('keyup', (e) => {
      this.held.delete(e.code);
      this.held.delete(FN_ARROWS[e.code] ?? '');
      // macOS does not send keyup for keys released while Cmd is down.
      if (e.key === 'Meta') this.releaseAll();
    });
    target.addEventListener('blur', () => this.releaseAll());
  }

  /** Forgets every held key. Needed whenever a release may have gone to another window. */
  releaseAll(): void {
    this.held.clear();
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

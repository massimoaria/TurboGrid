import type { KeyAction, KeyBindings } from '../data/keys';
import type { Command } from '../sim/car';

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
  /** Receives each key (`code`) before anything else, to choose new ones; returns true to keep it for itself. */
  onCode: ((code: string) => boolean) | null = null;

  constructor(target: Pick<Window, 'addEventListener'>) {
    target.addEventListener('keydown', (e) => {
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      if (!e.repeat && this.onCode?.(e.code)) {
        e.preventDefault();
        return;
      }
      // A key held down writes once, but goes on deleting.
      if (this.onType?.(e.repeat && e.key !== 'Backspace' ? '' : e.key)) {
        e.preventDefault();
        return;
      }
      if (/^(Space|Arrow|Tab|Slash|Quote|Backspace|F\d)/.test(e.code)) e.preventDefault();
      if (!e.repeat) {
        this.pressHandlers.get(e.code)?.();
        // Last in the set: see `command`.
        this.held.delete(e.code);
      }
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

  /** Forgets one key, until it is pressed again or repeats. */
  release(code: string): void {
    this.held.delete(code);
  }

  onPress(code: string, handler: () => void): void {
    this.pressHandlers.set(code, handler);
  }

  command(keys: Readonly<KeyBindings>): Command {
    const on = (action: KeyAction): number => (this.held.has(keys[action]) ? 1 : 0);
    // With both directions held the last pressed wins: a lost release cannot block the steering.
    const turn = [...this.held].findLast((code) => code === keys.left || code === keys.right);
    return {
      throttle: on('throttle'),
      brake: on('brake'),
      steer: turn === undefined ? 0 : turn === keys.right ? 1 : -1,
      boost: on('boost') === 1,
    };
  }
}

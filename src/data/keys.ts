/** Driving keys. Values are `KeyboardEvent.code`: they do not depend on the layout. */
export const KEY_ACTIONS = ['throttle', 'brake', 'left', 'right', 'boost'] as const;
export type KeyAction = (typeof KEY_ACTIONS)[number];
export type KeyBindings = Record<KeyAction, string>;
export const KEY_SET_IDS = ['wasd', 'arrows'] as const;
export type KeySetId = (typeof KEY_SET_IDS)[number];
export type KeySets = Record<KeySetId, KeyBindings>;

export const DEFAULT_KEYS: Readonly<Record<KeySetId, Readonly<KeyBindings>>> = {
  wasd: { throttle: 'KeyW', brake: 'KeyS', left: 'KeyA', right: 'KeyD', boost: 'Space' },
  arrows: { throttle: 'ArrowUp', brake: 'ArrowDown', left: 'ArrowLeft', right: 'ArrowRight', boost: 'Enter' },
};

/** Used by the game during a race, or never seen by it. */
const RESERVED = /^(Escape|KeyR|KeyQ|KeyM|KeyN|CapsLock|Fn|(Meta|Control|Alt|OS).*)$/;

export const defaultKeys = (): KeySets => ({ wasd: { ...DEFAULT_KEYS.wasd }, arrows: { ...DEFAULT_KEYS.arrows } });

/** Gives a key to an action. If another action had it, the two swap. Returns false for the keys that cannot be used. */
export function bindKey(sets: KeySets, set: KeySetId, action: KeyAction, code: string): boolean {
  if (code === '' || RESERVED.test(code)) return false;
  for (const id of KEY_SET_IDS) {
    for (const other of KEY_ACTIONS) if (sets[id][other] === code) sets[id][other] = sets[set][action];
  }
  sets[set][action] = code;
  return true;
}

/** Checks saved keys: ten different ones, all usable. */
export function parseKeys(value: unknown): KeySets {
  const keys = defaultKeys();
  const saved = value as Partial<Record<KeySetId, Partial<Record<KeyAction, unknown>>>> | null | undefined;
  const used = new Set<string>();
  for (const set of KEY_SET_IDS) {
    for (const action of KEY_ACTIONS) {
      const code = saved?.[set]?.[action];
      if (typeof code !== 'string' || code === '' || RESERVED.test(code) || used.has(code)) return defaultKeys();
      used.add(code);
      keys[set][action] = code;
    }
  }
  return keys;
}

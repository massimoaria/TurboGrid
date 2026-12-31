import { nextOf } from '../../core/lobby';
import { bindKey, defaultKeys, DEFAULT_KEYS, KEY_ACTIONS, KEY_SET_IDS, type KeyAction, type KeyBindings, type KeySetId, type KeySets } from '../../data/keys';
import { t, type TextKey } from '../../i18n';
import { centred } from '../../render/overlays';
import { COLOR, createPage, MenuList, type Screen } from './common';
import { WORLD_WIDTH } from '../../data/world';

const NAMES: Readonly<Record<string, TextKey>> = {
  Space: 'keySpace', Enter: 'keyEnter', ShiftLeft: 'keyShiftLeft', ShiftRight: 'keyShiftRight',
};
const SYMBOLS: Readonly<Record<string, string>> = {
  ArrowUp: '↑', ArrowDown: '↓', ArrowLeft: '←', ArrowRight: '→', Comma: ',', Period: '.', Slash: '/', Minus: '-', Equal: '=',
  Semicolon: ';', Quote: "'", BracketLeft: '[', BracketRight: ']', Backslash: '\\', Backquote: '`',
};

/** Readable name of a key, from its position on the keyboard. */
export function keyName(code: string): string {
  const known = NAMES[code];
  if (known) return t(known);
  if (code.startsWith('Numpad')) return `${t('keyNumpad')} ${code.slice(6)}`;
  return SYMBOLS[code] ?? code.replace(/^(Key|Digit)/, '');
}

/** The four driving keys of a set, in short. */
export function keySetName(keys: KeyBindings): string {
  const { throttle, left, brake, right } = keys;
  const usual = DEFAULT_KEYS.arrows;
  if ([throttle, left, brake, right].every((code) => Object.values(usual).includes(code))) return t('arrowKeys');
  return [throttle, left, brake, right].map(keyName).join(' ');
}

/** Choice of the driving keys. The menus always answer to the usual ones, so nobody can lock themselves out. */
export function createKeysScreen(keys: KeySets, save: () => void, back: () => void): Screen {
  const view = createPage(t('keys'));
  let set: KeySetId = 'wasd';
  let waiting: KeyAction | null = null;
  let refused: KeyAction | null = null;
  const list = new MenuList(
    [
      { label: t('keySet'), value: () => String(KEY_SET_IDS.indexOf(set) + 1), change: (step) => (set = nextOf(KEY_SET_IDS, set, step)) },
      ...KEY_ACTIONS.map((action) => ({
        label: t(action === 'boost' ? 'boostKey' : action),
        info: () => (waiting === action ? t('keyPress') : refused === action ? t('keyTaken') : keyName(keys[set][action])),
        confirm: () => (waiting = action),
      })),
      { label: t('keysReset'), confirm: () => Object.assign(keys, defaultKeys()) },
      { label: t('back'), confirm: back },
    ],
    900,
  );
  list.view.position.set(WORLD_WIDTH / 2 - 450, 190);
  view.addChild(list.view, centred(t('keysText'), 925, 24, COLOR.muted));
  return {
    view,
    press: (_, action) => {
      refused = null;
      // From a controller, while waiting for a key: any button gives up.
      if (waiting) waiting = null;
      else if (action === 'back') back();
      else list.press(action);
    },
    update: () => list.update(),
    capture: (code) => {
      if (!waiting) return false;
      if (code !== 'Escape' && !bindKey(keys, set, waiting, code)) refused = waiting;
      waiting = null;
      save();
      return true;
    },
  };
}

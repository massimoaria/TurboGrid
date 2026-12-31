import { AUDIO_MODES, type AudioMode } from '../data/audio';
import { DIFFICULTY_IDS, type DifficultyId } from '../data/difficulty';
import { ENGINE_IDS, type EngineId } from '../data/engines';
import { DEFAULT_LAPS, LAP_CHOICES } from '../data/race';

export interface Settings {
  difficulty: DifficultyId;
  laps: number;
  aids: boolean;
  audio: AudioMode;
  engine: EngineId;
}

const KEY = 'turboGrid.settings';
const DEFAULTS: Settings = { difficulty: 'base', laps: DEFAULT_LAPS, aids: true, audio: 'all', engine: 'v6' };

type Store = Pick<Storage, 'getItem' | 'setItem'>;

/** Reads the saved settings; anything missing or damaged falls back to its default. */
export function loadSettings(store: Store): Settings {
  let saved: Partial<Record<keyof Settings, unknown>> = {};
  try {
    const parsed: unknown = JSON.parse(store.getItem(KEY) ?? '{}');
    if (typeof parsed === 'object' && parsed !== null) saved = parsed;
  } catch {
    // Damaged data or storage not allowed: play with the defaults.
  }
  const pick = <T>(choices: readonly T[], value: unknown, fallback: T): T =>
    choices.includes(value as T) ? (value as T) : fallback;
  return {
    difficulty: pick(DIFFICULTY_IDS, saved.difficulty, DEFAULTS.difficulty),
    laps: pick(LAP_CHOICES, saved.laps, DEFAULTS.laps),
    aids: pick([true, false], saved.aids, DEFAULTS.aids),
    audio: pick(AUDIO_MODES, saved.audio, DEFAULTS.audio),
    engine: pick(ENGINE_IDS, saved.engine, DEFAULTS.engine),
  };
}

export function saveSettings(store: Store, settings: Settings): void {
  try {
    store.setItem(KEY, JSON.stringify(settings));
  } catch {
    // Storage full or not allowed: the choice lasts until the page is closed.
  }
}

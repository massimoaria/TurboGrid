import { readName } from '../core/playerName';
import { CAR_IDS, type CarId } from '../data/cars';
import { DIFFICULTY_IDS, type DifficultyId } from '../data/difficulty';
import { DEFAULT_COLORS, DRIVERS } from '../data/drivers';
import { ENGINE_IDS, type EngineId } from '../data/engines';
import { parseKeys, type KeySets } from '../data/keys';
import { IMPACT_IDS, type ImpactId } from '../data/impacts';
import { DEFAULT_LAPS, LAP_CHOICES } from '../data/race';
import { TRACKS } from '../data/tracks';
import { WEATHER_CHOICES, type WeatherChoice } from '../data/weather';

export const LANGUAGES = ['it', 'en'] as const;
export type Language = (typeof LANGUAGES)[number];

export interface PlayerSetup {
  /** Empty until the player writes one. */
  name: string;
  car: CarId;
  /** Index of `DRIVERS`; different for each player. */
  color: number;
  aids: boolean;
}

export interface Settings {
  track: string;
  difficulty: DifficultyId;
  laps: number;
  weather: WeatherChoice;
  /** Upgrades between the races of a championship. */
  workshop: boolean;
  /** Choices of P1 to P4. */
  players: PlayerSetup[];
  /** Volumes, 0 to 10. */
  music: number;
  effects: number;
  engine: EngineId;
  impact: ImpactId;
  keys: KeySets;
  /** The screen shakes when a player's car is hit, and lights flash around the track. */
  shake: boolean;
  /** Moving surroundings and all the particles; off for slower computers. */
  fullDetail: boolean;
  language: Language;
}

export const MAX_VOLUME = 10;
const DEFAULT_VOLUME = 8;
const KEY = 'turboGrid.settings';

export type Store = Pick<Storage, 'getItem' | 'setItem'>;

/** Reads a saved object; damaged data or forbidden storage give an empty one. */
export function readStore(store: Store, key: string): Record<string, unknown> {
  try {
    const parsed: unknown = JSON.parse(store.getItem(key) ?? '{}');
    return typeof parsed === 'object' && parsed !== null ? (parsed as Record<string, unknown>) : {};
  } catch {
    return {};
  }
}

export function writeStore(store: Store, key: string, value: unknown): void {
  try {
    store.setItem(key, JSON.stringify(value));
  } catch {
    // Storage full or not allowed: the data last until the page is closed.
  }
}

const pick = <T>(choices: readonly T[], value: unknown, fallback: T): T =>
  choices.includes(value as T) ? (value as T) : fallback;

function loadPlayers(saved: Record<string, unknown>): PlayerSetup[] {
  const list: unknown[] = Array.isArray(saved.players) ? saved.players : [];
  const taken = new Set<number>();
  return DEFAULT_COLORS.map((defaultColor, slot) => {
    const entry = (list[slot] ?? {}) as Partial<Record<keyof PlayerSetup, unknown>>;
    // Older versions only had the driving aids, one choice each or one for everybody.
    const oldAids: unknown = Array.isArray(saved.aids) ? saved.aids[slot] : saved.aids;
    const free = DRIVERS.map((_, i) => i).filter((i) => !taken.has(i));
    const color = pick(free, entry.color, free.includes(defaultColor) ? defaultColor : (free[0] ?? 0));
    taken.add(color);
    return { name: readName(entry.name), car: pick(CAR_IDS, entry.car, 'lince'), color, aids: pick([true, false], entry.aids ?? oldAids, true) };
  });
}

/** Reads the saved settings; anything missing or damaged falls back to its default. `calm`: the system asks for less motion. */
export function loadSettings(store: Store, calm = false): Settings {
  const saved = readStore(store, KEY);
  const volume = (value: unknown, silent: boolean): number => {
    if (typeof value === 'number' && Number.isInteger(value) && value >= 0 && value <= MAX_VOLUME) return value;
    return silent ? 0 : DEFAULT_VOLUME;
  };
  return {
    track: pick(TRACKS.map((t) => t.id), saved.track, (TRACKS[0] as (typeof TRACKS)[number]).id),
    difficulty: pick(DIFFICULTY_IDS, saved.difficulty, 'base'),
    laps: pick(LAP_CHOICES, saved.laps, DEFAULT_LAPS),
    weather: pick(WEATHER_CHOICES, saved.weather, 'typical'),
    workshop: pick([true, false], saved.workshop, true),
    players: loadPlayers(saved),
    // Older versions had one switch for both.
    music: volume(saved.music, saved.audio === 'effects' || saved.audio === 'off'),
    effects: volume(saved.effects, saved.audio === 'music' || saved.audio === 'off'),
    engine: pick(ENGINE_IDS, saved.engine, 'v6'),
    impact: pick(IMPACT_IDS, saved.impact, 'metal'),
    keys: parseKeys(saved.keys),
    shake: pick([true, false], saved.shake, !calm),
    fullDetail: pick([true, false], saved.fullDetail, true),
    language: pick(LANGUAGES, saved.language, 'it'),
  };
}

export function saveSettings(store: Store, settings: Settings): void {
  writeStore(store, KEY, settings);
}

/** Seats the players of a loaded championship; the free places keep their choices, with other colours if needed. */
export function adoptPlayers(settings: Settings, humans: readonly PlayerSetup[]): void {
  const taken = new Set(humans.map((h) => h.color));
  settings.players = settings.players.map((setup, slot) => {
    const human = humans[slot];
    if (human) return { ...human };
    const color = taken.has(setup.color) ? DRIVERS.findIndex((_, i) => !taken.has(i) && !settings.players.some((p) => p.color === i)) : setup.color;
    taken.add(color);
    return { ...setup, color };
  });
}

import { readName } from '../core/playerName';
import { CAR_IDS } from '../data/cars';
import { UPGRADE_IDS, WORKSHOP, type UpgradeId } from '../data/championship';
import { DIFFICULTY_IDS } from '../data/difficulty';
import { DRIVERS, MAX_PLAYERS } from '../data/drivers';
import { CAR_COUNT, LAP_CHOICES } from '../data/race';
import { WEATHER_CHOICES } from '../data/weather';
import { isFinished, ROUNDS, type Championship, type Competitor, type HumanSetup, type Outfit } from '../sim/championship';
import { readStore, writeStore, type Store } from './settings';

/** `auto` is written by the game after every race; the others when the player wants. */
export const SLOTS = ['auto', '1', '2', '3'] as const;
export type SlotId = (typeof SLOTS)[number];

export interface SavedGame {
  championship: Championship;
  /** When it was saved (ms since 1970). */
  savedAt: number;
}

const keyOf = (slot: SlotId): string => `turboGrid.save.${slot}`;

/** Championships saved in the browser. */
export class Saves {
  constructor(private readonly store: Store) {}

  /** Null if the slot is empty, damaged or from an unknown version. */
  read(slot: SlotId): SavedGame | null {
    const saved = readStore(this.store, keyOf(slot));
    const championship = parseChampionship(saved.championship);
    return championship && { championship, savedAt: whole(saved.savedAt, 0, Number.MAX_SAFE_INTEGER) ?? 0 };
  }

  /** Returns false if the browser refused to store it. */
  write(slot: SlotId, championship: Championship, savedAt: number): boolean {
    const game: SavedGame = { championship, savedAt };
    writeStore(this.store, keyOf(slot), game);
    return JSON.stringify(readStore(this.store, keyOf(slot))) === JSON.stringify(game);
  }

  clear(slot: SlotId): void {
    writeStore(this.store, keyOf(slot), null);
  }

  get isEmpty(): boolean {
    return SLOTS.every((slot) => this.read(slot) === null);
  }
}

const isObject = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value);
const isOneOf = <T>(choices: readonly T[], value: unknown): value is T => choices.includes(value as T);
const whole = (value: unknown, min: number, max: number): number | null =>
  typeof value === 'number' && Number.isInteger(value) && value >= min && value <= max ? value : null;

/** A championship to go on with: a finished one is not. */
export function parseChampionship(value: unknown): Championship | null {
  const championship = readChampionship(value);
  return championship && !isFinished(championship) ? championship : null;
}

/** Checks every value: damaged data, from a file or from the network, must not reach the game. */
export function readChampionship(value: unknown): Championship | null {
  if (!isObject(value) || value.version !== 1) return null;
  const { difficulty, laps, workshop, results } = value;
  const seed = whole(value.seed, 0, 2 ** 32);
  if (seed === null || !isOneOf(DIFFICULTY_IDS, difficulty) || !isOneOf(LAP_CHOICES, laps) || typeof workshop !== 'boolean') return null;
  // Missing in the games saved before the weather existed.
  const weather = value.weather ?? 'typical';
  if (!isOneOf(WEATHER_CHOICES, weather)) return null;
  if (!Array.isArray(value.competitors) || value.competitors.length !== CAR_COUNT) return null;
  const competitors = value.competitors.map(parseCompetitor).filter((c) => c !== null);
  if (competitors.length !== CAR_COUNT || new Set(competitors.map((c) => c.driver)).size !== CAR_COUNT) return null;
  // Humans come first: their place in the list is their player number.
  const humans = competitors.filter((c) => c.human).length;
  if (humans > MAX_PLAYERS || competitors.slice(0, humans).some((c) => !c.human)) return null;
  if (!Array.isArray(results) || results.length > ROUNDS) return null;
  const isOrder = (order: unknown): order is number[] =>
    Array.isArray(order) && order.length === CAR_COUNT && competitors.every((_, i) => order.includes(i));
  if (!results.every(isOrder)) return null;
  return { version: 1, seed, difficulty, laps, workshop, weather, competitors, results };
}

function parseCompetitor(value: unknown): Competitor | null {
  if (!isObject(value)) return null;
  const driver = whole(value.driver, 0, DRIVERS.length - 1);
  const money = whole(value.money, 0, 1e6);
  const outfit = readOutfit(value);
  const { car, talent } = value;
  if (driver === null || money === null || !outfit || !isOneOf(CAR_IDS, car)) return null;
  if (typeof talent !== 'number' || !(talent >= 0 && talent <= 1)) return null;
  let human: HumanSetup | null = null;
  if (value.human !== null) {
    if (!isObject(value.human)) return null;
    human = { name: readName(value.human.name), car, color: driver, aids: value.human.aids !== false };
  }
  return { driver, human, car, talent, money, ...outfit };
}

export function readOutfit(value: unknown): Outfit | null {
  if (!isObject(value) || !isObject(value.upgrades)) return null;
  const extraBoost = whole(value.extraBoost, 0, WORKSHOP.maxBoost);
  if (extraBoost === null) return null;
  const upgrades = {} as Record<UpgradeId, number>;
  for (const id of UPGRADE_IDS) {
    const level = whole(value.upgrades[id], 0, WORKSHOP.prices.length);
    if (level === null) return null;
    upgrades[id] = level;
  }
  return { upgrades, extraBoost };
}

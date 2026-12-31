import { createRng } from '../core/rng';
import type { Difficulty } from '../data/difficulty';
import { CAR_IDS, CARS, type CarId } from '../data/cars';
import { DEFAULT_COLORS, DRIVERS, MAX_PLAYERS, playerLivery, type DriverDef, type Livery } from '../data/drivers';
import { INCIDENTS } from '../data/incidents';
import { CAR_COUNT, GRID_CHANCE, REFERENCE_LAPS, START } from '../data/race';
import type { Controller, Participant, PlannedFault } from '../sim/race';
import { IDLE } from '../sim/car';
import type { Track } from '../sim/track';
import { createAiDriver } from './driver';
import type { RacingLine } from './racingLine';

export interface FieldEntry extends Participant {
  livery: Livery;
  name: string;
  model: CarId;
}

export interface HumanEntry {
  controller: Controller;
  model: CarId;
  /** Index of `DRIVERS`. */
  color: number;
  /** P1 to P4 if empty or missing. */
  name?: string;
}

interface FieldOptions {
  track: Track;
  lines: readonly RacingLine[];
  difficulty: Difficulty;
  seed: number;
  /** Human players (up to 4), who start from the back. A bare controller gets a standard car. */
  humans: readonly (HumanEntry | Controller)[];
  laps?: number;
  /** Set to false for races without breakdowns. */
  faults?: boolean;
}

function planFaults(rng: () => number, length: number): PlannedFault[] {
  const between = ([min, max]: readonly [number, number]): number => min + (max - min) * rng();
  const planned: PlannedFault[] = [];
  if (rng() < INCIDENTS.powerLossChance * length) {
    planned.push({ kind: 'powerLoss', at: between(INCIDENTS.window), duration: between(INCIDENTS.powerLossTime) });
  }
  if (rng() < INCIDENTS.retirementChance * length) {
    planned.push({ kind: 'retirement', at: between(INCIDENTS.window), duration: INCIDENTS.retireTime });
  }
  return planned.sort((a, b) => a.at - b.at);
}

function shuffle<T>(items: readonly T[], rng: () => number): T[] {
  const out = [...items];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [out[i], out[j]] = [out[j] as T, out[i] as T];
  }
  return out;
}

/** Fills the grid: AI drivers in random order, then the humans. */
export function createField({ track, lines, difficulty, seed, humans, laps = REFERENCE_LAPS, faults = true }: FieldOptions): FieldEntry[] {
  const rng = createRng(seed);
  const players = humans.slice(0, MAX_PLAYERS).map((human, slot): HumanEntry =>
    typeof human === 'function' ? { controller: human, model: 'lince', color: DEFAULT_COLORS[slot] ?? slot } : human,
  );
  const order = shuffle(DRIVERS.filter((_, i) => players.every((p) => p.color !== i)), rng);
  // Every model is on track, dealt at random: no driver has a better car for good.
  const models = shuffle(Array.from({ length: CAR_COUNT }, (_, i) => CAR_IDS[i % CAR_IDS.length] as CarId), rng);
  const ai = (personality: DriverDef['personality'], form: number): Controller =>
    createAiDriver({ track, lines, difficulty, personality, form, seed: Math.floor(rng() * 2 ** 31) });
  const entries: FieldEntry[] = order
    .slice(0, CAR_COUNT - players.length)
    .map((driver, i) => {
      const form = rng();
      return { driver, model: models[i] as CarId, form, place: form + GRID_CHANCE * rng() };
    })
    // Those in form tend to start behind: more overtaking, and the grid does not decide the race.
    .sort((a, b) => b.place - a.place)
    .map(({ driver, model, form }) => {
      const drive = ai(driver.personality, form);
      const [quickest, slowest] = START.aiReaction;
      const reaction = quickest + (slowest - quickest) * rng();
      const controller: Controller = (race, i) => (race.time < reaction ? IDLE : drive(race, i));
      const planned = faults ? planFaults(rng, laps / REFERENCE_LAPS) : [];
      return { controller, coolDown: controller, human: false, model, stats: CARS[model], livery: driver, name: driver.name, faults: planned };
    });
  players.forEach(({ controller, model, color, name }, slot) => {
    const livery = playerLivery(slot, color);
    const calm = ai({ aggression: 0, consistency: 1, boostEagerness: 0 }, 0);
    entries.push({ controller, coolDown: calm, human: true, model, stats: CARS[model], livery, name: name || livery.code });
  });
  return entries;
}

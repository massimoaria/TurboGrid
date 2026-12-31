import { createRng } from '../core/rng';
import type { Difficulty } from '../data/difficulty';
import { DEFAULT_TUNING } from '../data/tuning';
import { CAR_IDS, CARS, tuningFor, type CarId, type CarSpec } from '../data/cars';
import { TALENT_WEIGHT } from '../data/championship';
import { DEFAULT_COLORS, DRIVERS, MAX_PLAYERS, playerLivery, type DriverDef, type Livery } from '../data/drivers';
import { INCIDENTS } from '../data/incidents';
import { CAR_COUNT, GRID_CHANCE, REFERENCE_LAPS, START } from '../data/race';
import type { Controller, Participant, PlannedFault } from '../sim/race';
import { IDLE } from '../sim/car';
import { shuffle } from '../sim/math';
import type { Track } from '../sim/track';
import { createAiDriver, estimateLap } from './driver';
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

/** One place of a grid decided by the championship. */
export interface GridPlace {
  /** Index of `DRIVERS`. */
  driver: number;
  /** Player number from 0, or null for the AI. */
  player: number | null;
  model: CarId;
  stats: CarSpec;
  talent: number;
}

interface FieldOptions {
  track: Track;
  lines: readonly RacingLine[];
  difficulty: Difficulty;
  seed: number;
  /** Human players (up to 4), who start from the back. A bare controller gets a standard car. */
  humans: readonly (HumanEntry | Controller)[];
  /** From first to last. */
  grid?: readonly GridPlace[];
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

/** At most one short loss of power per race, however long it is. */
function planHumanFaults(rng: () => number, chance: number): PlannedFault[] {
  const [from, to] = INCIDENTS.window;
  if (rng() >= chance) return [];
  return [{ kind: 'powerLoss', at: from + (to - from) * rng(), duration: INCIDENTS.humanPowerLossTime }];
}

/** Fills the grid: AI drivers in random order, then the humans. Or as given, in a championship. */
export function createField(options: FieldOptions): FieldEntry[] {
  const { track, lines, difficulty, seed, humans, grid, laps = REFERENCE_LAPS, faults = true } = options;
  const rng = createRng(seed);
  // Separate, so the luck of the humans does not change the race of the others.
  const humanLuck = createRng(seed ^ 0x5f3759df);
  const ai = (personality: DriverDef['personality'], form: number): Controller =>
    createAiDriver({ track, lines, difficulty, personality, form, seed: Math.floor(rng() * 2 ** 31) });

  const ideal = lines.find((line) => line.shift === 0) ?? (lines[0] as RacingLine);

  const createRival = (driver: DriverDef, model: CarId, stats: CarSpec, form: number): FieldEntry => {
    const drive = ai(driver.personality, form);
    const [quickest, slowest] = START.aiReaction;
    const reaction = quickest + (slowest - quickest) * rng();
    const controller: Controller = (race, i) => (race.time < reaction ? IDLE : drive(race, i));
    const planned = faults ? planFaults(rng, laps / REFERENCE_LAPS) : [];
    return { controller, coolDown: controller, human: false, model, stats, livery: driver, name: driver.name, faults: planned, lapEstimate: estimateLap(ideal, tuningFor(DEFAULT_TUNING, stats), difficulty, form) };
  };
  const createPlayer = ({ controller, model, color, name }: HumanEntry, player: number, stats: CarSpec): FieldEntry => {
    const livery = playerLivery(player, color);
    const calm = ai({ aggression: 0, consistency: 1, boostEagerness: 0 }, 0);
    const planned = faults ? planHumanFaults(humanLuck, difficulty.humanPowerLoss) : [];
    return { controller, coolDown: calm, human: true, player, model, stats, livery, name: name || livery.code, faults: planned };
  };

  const players = humans.slice(0, MAX_PLAYERS).map((human, slot): HumanEntry =>
    typeof human === 'function' ? { controller: human, model: 'lince', color: DEFAULT_COLORS[slot] ?? slot } : human,
  );
  if (grid) {
    return grid.map(({ driver, player, model, stats, talent }) => {
      const human = player === null ? undefined : players[player];
      if (human && player !== null) return createPlayer(human, player, stats);
      const form = TALENT_WEIGHT * talent + (1 - TALENT_WEIGHT) * rng();
      return createRival(DRIVERS[driver] as DriverDef, model, stats, form);
    });
  }

  const order = shuffle(DRIVERS.filter((_, i) => players.every((p) => p.color !== i)), rng);
  // Every model is on track, dealt at random: no driver has a better car for good.
  const models = shuffle(Array.from({ length: CAR_COUNT }, (_, i) => CAR_IDS[i % CAR_IDS.length] as CarId), rng);
  const rivals = order
    .slice(0, CAR_COUNT - players.length)
    .map((driver, i) => {
      const form = rng();
      return { driver, model: models[i] as CarId, form, place: form + GRID_CHANCE * rng() };
    })
    // Those in form tend to start behind: more overtaking, and the grid does not decide the race.
    .sort((a, b) => b.place - a.place)
    .map(({ driver, model, form }) => createRival(driver, model, CARS[model], form));
  return [...rivals, ...players.map((human, slot) => createPlayer(human, slot, CARS[human.model]))];
}

import { createRng } from '../core/rng';
import type { Difficulty } from '../data/difficulty';
import { DRIVERS, PLAYER_LIVERIES, type DriverDef, type Livery } from '../data/drivers';
import { INCIDENTS } from '../data/incidents';
import { CAR_COUNT, REFERENCE_LAPS, START } from '../data/race';
import type { Controller, Participant, PlannedFault } from '../sim/race';
import { IDLE } from '../sim/car';
import type { Track } from '../sim/track';
import { createAiDriver } from './driver';
import type { RacingLine } from './racingLine';

export interface FieldEntry extends Participant {
  livery: Livery;
  name: string;
}

interface FieldOptions {
  track: Track;
  lines: readonly RacingLine[];
  difficulty: Difficulty;
  seed: number;
  /** Controllers of the human players (up to 4), who start from the back. */
  humans: readonly Controller[];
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

/** Fills the grid: AI drivers in random order, then the humans. */
export function createField({ track, lines, difficulty, seed, humans, laps = REFERENCE_LAPS, faults = true }: FieldOptions): FieldEntry[] {
  const rng = createRng(seed);
  const players = PLAYER_LIVERIES.slice(0, humans.length);
  const order = DRIVERS.filter((d) => players.every((p) => p.color !== d.color));
  for (let i = order.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [order[i], order[j]] = [order[j] as DriverDef, order[i] as DriverDef];
  }
  const ai = (personality: DriverDef['personality']): Controller =>
    createAiDriver({ track, lines, difficulty, personality, seed: Math.floor(rng() * 2 ** 31) });
  const entries: FieldEntry[] = order.slice(0, CAR_COUNT - humans.length).map((driver) => {
    const drive = ai(driver.personality);
    const [quickest, slowest] = START.aiReaction;
    const reaction = quickest + (slowest - quickest) * rng();
    const controller: Controller = (race, i) => (race.time < reaction ? IDLE : drive(race, i));
    const planned = faults ? planFaults(rng, laps / REFERENCE_LAPS) : [];
    return { controller, coolDown: controller, human: false, livery: driver, name: driver.name, faults: planned };
  });
  humans.slice(0, players.length).forEach((controller, i) => {
    const livery = players[i] as Livery;
    const calm = ai({ aggression: 0, consistency: 1, boostEagerness: 0 });
    entries.push({ controller, coolDown: calm, human: true, livery, name: livery.code });
  });
  return entries;
}

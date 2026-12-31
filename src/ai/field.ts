import { createRng } from '../core/rng';
import type { Difficulty } from '../data/difficulty';
import { DRIVERS, PLAYER_LIVERIES, type DriverDef, type Livery } from '../data/drivers';
import { CAR_COUNT } from '../data/race';
import type { Controller, Participant } from '../sim/race';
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
}

/** Fills the grid: AI drivers in random order, then the humans. */
export function createField({ track, lines, difficulty, seed, humans }: FieldOptions): FieldEntry[] {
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
    const controller = ai(driver.personality);
    return { controller, coolDown: controller, human: false, livery: driver, name: driver.name };
  });
  humans.slice(0, players.length).forEach((controller, i) => {
    const livery = players[i] as Livery;
    const calm = ai({ aggression: 0, consistency: 1, boostEagerness: 0 });
    entries.push({ controller, coolDown: calm, human: true, livery, name: livery.code });
  });
  return entries;
}

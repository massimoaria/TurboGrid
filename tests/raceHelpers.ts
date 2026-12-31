import { createField } from '../src/ai/field';
import { buildRacingLines } from '../src/ai/racingLine';
import { DIFFICULTIES, type DifficultyId } from '../src/data/difficulty';
import { SUN_OVAL } from '../src/data/tracks/sunOval';
import { DEFAULT_TUNING as T } from '../src/data/tuning';
import { Race, type Controller } from '../src/sim/race';
import { buildTrack } from '../src/sim/track';

export const track = buildTrack(SUN_OVAL);
export const lines = buildRacingLines(track);

export function createRace(difficulty: DifficultyId, seed: number, laps = 5, humans: Controller[] = [], faults = false): Race {
  return new Race(track, T, createField({ track, lines, difficulty: DIFFICULTIES[difficulty], seed, humans, faults }), laps);
}
export function runToEnd(race: Race, each?: () => void): Race {
  for (let i = 0; i < 120 * 60 * 10 && race.phase !== 'over'; i++) {
    race.step();
    each?.();
  }
  return race;
}

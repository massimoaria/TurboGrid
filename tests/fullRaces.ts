import { expect, it } from 'vitest';
import { createField } from '../src/ai/field';
import { buildRacingLines } from '../src/ai/racingLine';
import { DIFFICULTIES, DIFFICULTY_IDS } from '../src/data/difficulty';
import { TRACKS } from '../src/data/tracks';
import { DEFAULT_TUNING } from '../src/data/tuning';
import { Race } from '../src/sim/race';
import { buildTrack } from '../src/sim/track';
import { runToEnd } from './raceHelpers';

/** 12 AI cars complete 5 laps at every difficulty. One file per group of tracks: they run in parallel. */
export function testFullRaces(from: number, to: number): void {
  for (const def of TRACKS.slice(from, to)) {
    const track = buildTrack(def);
    const lines = buildRacingLines(track);
    it.each(DIFFICULTY_IDS)(`${def.id}: 12 AI cars finish 5 laps at %s`, { timeout: 60_000 }, (id) => {
      const field = createField({ track, lines, difficulty: DIFFICULTIES[id], seed: 11, humans: [], faults: false });
      const race = runToEnd(new Race(track, DEFAULT_TUNING, field, 5));
      expect(race.phase).toBe('over');
      race.world.entrants.forEach(({ lap }) => expect(lap.completed).toBeGreaterThanOrEqual(5));
      expect(race.world.entrants.reduce((sum, e) => sum + e.resets, 0)).toBeLessThanOrEqual(2);
    });
  }
}

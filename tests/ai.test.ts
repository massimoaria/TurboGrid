import { describe, expect, it } from 'vitest';
import { speedProfile } from '../src/ai/racingLine';
import { DIFFICULTY_IDS } from '../src/data/difficulty';
import { CAR_COUNT } from '../src/data/race';
import { DEFAULT_TUNING as T } from '../src/data/tuning';
import { createRace, lines, runToEnd, track } from './raceHelpers';

describe('AI', () => {
  it('has lines within the asphalt and profiles within the limits of the car', () => {
    for (const line of lines) {
      line.lateral.forEach((o, i) => expect(Math.abs(o)).toBeLessThan(track.samples[i]!.halfWidth - 9));
      const speeds = speedProfile(line, T, 1);
      speeds.forEach((v, i) => {
        expect(v).toBeLessThanOrEqual(T.topSpeed * T.boostTopSpeed * 1.05);
        expect(v ** 2 * line.curvature[i]!).toBeLessThanOrEqual(T.lateralGrip * 1.001);
      });
    }
  });

  it('completes 5 laps with 12 cars at every difficulty, faster at each level', { timeout: 60_000 }, () => {
    let previous = Infinity;
    for (const difficulty of DIFFICULTY_IDS) {
      let [total, resets] = [0, 0];
      for (const seed of [1, 2, 3]) {
        const race = runToEnd(createRace(difficulty, seed));
        expect(race.finishTimes).not.toContain(null);
        total += race.finishTimes.reduce<number>((sum, t) => sum + (t ?? 0), 0);
        resets += race.world.entrants.reduce((sum, e) => sum + e.resets, 0);
      }
      expect(resets / (3 * CAR_COUNT)).toBeLessThan(0.2);
      expect(total).toBeLessThan(previous);
      previous = total;
    }
  });
});

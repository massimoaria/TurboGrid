import { describe, expect, it } from 'vitest';
import { TRACKS } from '../src/data/tracks';
import { DEFAULT_TUNING } from '../src/data/tuning';
import { DIFFICULTIES, DIFFICULTY_IDS } from '../src/data/difficulty';
import { difficultyUnder, isDark, resolveWeather, underWeather, WEATHER, WEATHER_IDS } from '../src/data/weather';
import { growPatches, patchAt, planPatches } from '../src/sim/patches';
import { buildTrack, sampleAt } from '../src/sim/track';

describe('weather', () => {
  it('draws every kind with its own chance', () => {
    const total = 10_000;
    const drawn = Array.from({ length: total }, (_, i) => resolveWeather('random', 'desert', i / total));
    for (const id of WEATHER_IDS) expect(drawn.filter((d) => d === id).length / total).toBeCloseTo(WEATHER[id].chance, 2);
    expect(WEATHER_IDS.reduce((sum, id) => sum + WEATHER[id].chance, 0)).toBeCloseTo(1);
  });

  it('makes the AI use more of its margin on a slippery road, never more than the car has', () => {
    for (const id of DIFFICULTY_IDS) {
      const dry = DIFFICULTIES[id];
      expect(difficultyUnder(dry, 'sun')).toEqual(dry);
      const wet = difficultyUnder(dry, 'snow');
      expect(wet.cornerQuota).toBeGreaterThanOrEqual(dry.cornerQuota);
      expect(wet.cornerQuota).toBeLessThanOrEqual(1);
      expect(wet.speedQuota).toBeLessThanOrEqual(1);
    }
    expect(difficultyUnder(DIFFICULTIES.base, 'snow').cornerQuota).toBeGreaterThan(DIFFICULTIES.base.cornerQuota);
  });

  it('keeps the night tracks dark, unless the sun is asked for', () => {
    expect(resolveWeather('typical', 'neon', 0)).toBe('night');
    expect(resolveWeather('typical', 'desert', 0)).toBe('sun');
    expect(isDark('heavyRain', 'neon')).toBe(true);
    expect(isDark('sun', 'neon')).toBe(false);
    expect(isDark('heavyRain', 'desert')).toBe(false);
  });

  it('takes grip away from dry to snow, and never by night', () => {
    const grip = (['night', 'lightRain', 'heavyRain', 'snow'] as const).map((id) => underWeather(DEFAULT_TUNING, id).lateralGrip);
    expect(grip[0]).toBe(DEFAULT_TUNING.lateralGrip);
    expect(grip).toEqual([...grip].sort((a, b) => b - a));
  });
});

describe('puddles and ice', () => {
  const track = buildTrack(TRACKS[0]!);

  it('are the same for the same seed, and never form in the dry', () => {
    expect(planPatches(track, 'heavyRain', 5)).toEqual(planPatches(track, 'heavyRain', 5));
    expect(planPatches(track, 'heavyRain', 5)).not.toEqual(planPatches(track, 'heavyRain', 6));
    expect(planPatches(track, 'sun', 5)).toEqual([]);
    expect(planPatches(track, 'night', 5)).toEqual([]);
  });

  it.each(TRACKS.map((def) => def.id))('stay on the road and leave a way around on %s', (id) => {
    const road = buildTrack(TRACKS.find((def) => def.id === id)!);
    for (const patch of [...planPatches(road, 'heavyRain', 3), ...planPatches(road, 'snow', 4)]) {
      const { halfWidth } = sampleAt(road, patch.progress);
      expect(Math.abs(patch.lateral) + patch.size).toBeLessThan(halfWidth);
      expect(Math.max(halfWidth - patch.lateral, halfWidth + patch.lateral) - patch.size).toBeGreaterThan(30);
    }
  });

  it('form little by little during the race', () => {
    const patches = planPatches(track, 'snow', 8);
    const [first] = patches;
    expect(patches.length).toBeGreaterThan(4);
    expect(patchAt(patches, track, first!.progress, first!.lateral)).toBeNull();
    for (let i = 0; i < 120 * 10; i++) growPatches(patches, 0.4);
    expect(patchAt(patches, track, first!.progress, first!.lateral)?.surface).toBe('ice');
    const formed = patches.filter((p) => p.grown === 1).length;
    expect(formed).toBeGreaterThan(0);
    expect(formed).toBeLessThan(patches.length);
  });
});

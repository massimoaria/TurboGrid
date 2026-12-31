import { describe, expect, it } from 'vitest';
import { enginePitch } from '../src/audio/engineSound';
import { MUSIC } from '../src/data/music';
import { boostChargesFor, LAP_CHOICES } from '../src/data/race';
import { DEFAULT_TUNING as T } from '../src/data/tuning';
import { loadSettings, saveSettings, type Settings } from '../src/storage/settings';
import { createRace, runToEnd } from './raceHelpers';

function memory(initial?: string) {
  let value = initial ?? null;
  return { getItem: () => value, setItem: (_: string, v: string) => void (value = v) };
}

describe('settings', () => {
  it('are saved and restored', () => {
    const store = memory();
    const settings: Settings = { difficulty: 'pro', laps: 15, aids: false, audio: 'music' };
    saveSettings(store, settings);
    expect(loadSettings(store)).toEqual(settings);
  });

  it('survive damaged, partial or forbidden storage', () => {
    const defaults = loadSettings(memory());
    for (const bad of ['{', 'null', '[]', '"x"', '{"laps":7,"difficulty":"god","audio":3}']) {
      expect(loadSettings(memory(bad))).toEqual(defaults);
    }
    expect(loadSettings(memory('{"laps":10}'))).toEqual({ ...defaults, laps: 10 });
    const forbidden = { getItem: () => { throw new Error('denied'); }, setItem: () => { throw new Error('denied'); } };
    expect(loadSettings(forbidden)).toEqual(defaults);
    expect(() => saveSettings(forbidden, defaults)).not.toThrow();
  });
});

describe('race length', () => {
  it('scales the boost charges', () => {
    expect(LAP_CHOICES.map((laps) => boostChargesFor(laps, T.boostCharges))).toEqual([3, 6, 9]);
  });

  it('allows a full 15-lap race with lapped cars', { timeout: 60_000 }, () => {
    const race = runToEnd(createRace('base', 4, 15, [], true));
    expect(race.phase).toBe('over');
    race.world.entrants.forEach(({ out, lap }, i) => {
      if (!out) expect(lap.completed).toBeGreaterThanOrEqual(15);
      expect(race.finishTimes[i] === null).toBe(out);
    });
  });
});

describe('sound', () => {
  it('raises the engine pitch within each gear, in an audible range', () => {
    expect(enginePitch(0.3)).toBeLessThan(enginePitch(0.33));
    expect(enginePitch(0.34)).toBeLessThan(enginePitch(0.33));
    for (let v = 0; v <= 1.25; v += 0.01) {
      expect(enginePitch(v)).toBeGreaterThan(80);
      expect(enginePitch(v)).toBeLessThan(400);
    }
  });

  it('has a well-formed tune', () => {
    for (const row of [MUSIC.bass, MUSIC.arpeggio, MUSIC.kick, MUSIC.snare, MUSIC.hat]) expect(row).toHaveLength(16);
    for (const [bar, step, , length] of MUSIC.melody) {
      expect(bar).toBeLessThan(MUSIC.chords.length);
      expect(step + length).toBeLessThanOrEqual(16);
    }
  });
});

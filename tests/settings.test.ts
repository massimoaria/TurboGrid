import { describe, expect, it } from 'vitest';
import { engineRevs, selectGear } from '../src/audio/engineSound';
import { ENGINE_IDS, ENGINES, GEAR_TOPS } from '../src/data/engines';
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
    const settings: Settings = { difficulty: 'pro', laps: 15, aids: [false, true, true, false], audio: 'music', engine: 'v10' };
    saveSettings(store, settings);
    expect(loadSettings(store)).toEqual(settings);
  });

  it('survive damaged, partial or forbidden storage', () => {
    const defaults = loadSettings(memory());
    for (const bad of ['{', 'null', '[]', '"x"', '{"laps":7,"difficulty":"god","audio":3}']) {
      expect(loadSettings(memory(bad))).toEqual(defaults);
    }
    expect(loadSettings(memory('{"laps":10}'))).toEqual({ ...defaults, laps: 10 });
    // Before the multiplayer version there was one choice for everybody.
    expect(loadSettings(memory('{"aids":false}')).aids).toEqual([false, false, false, false]);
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
  it('climbs through the gears, dropping revs at each up-shift', () => {
    for (const id of ENGINE_IDS) {
      const spec = ENGINES[id];
      let gear = 0;
      let revs = 0;
      let shifts = 0;
      for (let v = 0; v <= 1.25; v += 0.005) {
        const next = selectGear(gear, v);
        const now = engineRevs(spec, next, v);
        if (next > gear) {
          shifts++;
          expect(now).toBeLessThan(revs);
        } else {
          expect(now).toBeGreaterThanOrEqual(revs);
        }
        [gear, revs] = [next, now];
        expect(now).toBeLessThanOrEqual(spec.redline * 1.06);
      }
      expect(shifts).toBe(GEAR_TOPS.length - 1);
    }
  });

  it('does not hunt between two gears at a steady speed', () => {
    const top = GEAR_TOPS[2];
    const up = selectGear(2, top + 0.001);
    expect(up).toBe(3);
    expect(selectGear(up, top - 0.001)).toBe(3);
  });

  it('has a well-formed tune', () => {
    for (const row of [MUSIC.bass, MUSIC.arpeggio, MUSIC.kick, MUSIC.snare, MUSIC.hat]) expect(row).toHaveLength(16);
    for (const [bar, step, , length] of MUSIC.melody) {
      expect(bar).toBeLessThan(MUSIC.chords.length);
      expect(step + length).toBeLessThanOrEqual(16);
    }
  });
});

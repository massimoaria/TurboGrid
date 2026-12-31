import { describe, expect, it } from 'vitest';
import { engineRevs, selectGear } from '../src/audio/engineSound';
import { ENGINE_IDS, ENGINES, GEAR_TOPS } from '../src/data/engines';
import { MUSIC } from '../src/data/music';
import { boostChargesFor, LAP_CHOICES } from '../src/data/race';
import { DEFAULT_TUNING as T } from '../src/data/tuning';
import { loadSettings, saveSettings, type Settings } from '../src/storage/settings';
import { Records } from '../src/storage/records';
import { createRace, runToEnd } from './raceHelpers';

function memory(initial?: string) {
  let value = initial ?? null;
  return { getItem: () => value, setItem: (_: string, v: string) => void (value = v) };
}

describe('settings', () => {
  it('are saved and restored', () => {
    const store = memory();
    const settings: Settings = {
      ...loadSettings(memory()),
      track: 'volcano', difficulty: 'pro', laps: 15, music: 0, effects: 10, engine: 'v10', shake: false, fullDetail: false, language: 'en',
    };
    settings.players[2] = { name: 'ZOË', car: 'toro', color: 7, aids: false };
    saveSettings(store, settings);
    expect(loadSettings(store)).toEqual(settings);
  });

  it('survive damaged, partial or forbidden storage', () => {
    const defaults = loadSettings(memory());
    for (const bad of ['{', 'null', '[]', '"x"', '{"laps":7,"difficulty":"god","music":99,"track":"x","players":[{"car":"x","color":77,"name":3}]}']) {
      expect(loadSettings(memory(bad))).toEqual(defaults);
    }
    expect(loadSettings(memory('{"laps":10}'))).toEqual({ ...defaults, laps: 10 });
    // Older versions: one choice of aids for everybody or one each, one switch for the sound.
    const aids = (saved: string) => loadSettings(memory(saved)).players.map((p) => p.aids);
    expect(aids('{"aids":false}')).toEqual([false, false, false, false]);
    expect(aids('{"aids":[true,false,true,true]}')).toEqual([true, false, true, true]);
    expect(loadSettings(memory('{"audio":"effects"}'))).toMatchObject({ music: 0, effects: defaults.effects });
    // Two players never have the same colour.
    const twins = loadSettings(memory('{"players":[{"color":1},{"color":1},{"color":1},{"color":10}]}'));
    expect(new Set(twins.players.map((p) => p.color)).size).toBe(4);
    const forbidden = { getItem: () => { throw new Error('denied'); }, setItem: () => { throw new Error('denied'); } };
    expect(loadSettings(forbidden)).toEqual(defaults);
    expect(() => saveSettings(forbidden, defaults)).not.toThrow();
  });
});

describe('lap records', () => {
  it('keep only the best lap of each track', () => {
    const store = memory();
    const lap = { time: 15, car: 'lince', difficulty: 'base', name: 'ANNA' } as const;
    const records = new Records(store);
    expect(records.submit('lagoon', lap)).toBe(true);
    expect(records.submit('lagoon', { ...lap, time: 16 })).toBe(false);
    expect(records.submit('volcano', { ...lap, time: 16 })).toBe(true);
    expect(new Records(store).get('lagoon')).toEqual(lap);
    expect(new Records(store).get('sunOval')).toBeNull();
  });

  it('ignore damaged data', () => {
    for (const bad of ['{', '[]', '{"lagoon":3}', '{"lagoon":{"time":"x"}}', '{"lagoon":{"time":9,"car":"x","difficulty":"base"}}']) {
      expect(new Records(memory(bad)).get('lagoon')).toBeNull();
    }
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

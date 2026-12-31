import { describe, expect, it } from 'vitest';
import { renderImpact } from '../src/audio/impactSound';
import { createField } from '../src/ai/field';
import { buildRacingLines } from '../src/ai/racingLine';
import { Lobby } from '../src/core/lobby';
import { CARS } from '../src/data/cars';
import { PRIZES, UPGRADE_IDS, WORKSHOP } from '../src/data/championship';
import { DIFFICULTIES } from '../src/data/difficulty';
import { IMPACT_IDS, IMPACTS } from '../src/data/impacts';
import { CAR_COUNT } from '../src/data/race';
import { TRACKS } from '../src/data/tracks';
import { DEFAULT_TUNING as T } from '../src/data/tuning';
import * as C from '../src/sim/championship';
import { Race } from '../src/sim/race';
import { buildTrack } from '../src/sim/track';
import { parseChampionship, Saves } from '../src/storage/saves';
import { adoptPlayers, loadSettings } from '../src/storage/settings';
import { autopilot } from './autopilot';
import { runToEnd } from './raceHelpers';

function memory() {
  const data = new Map<string, string>();
  return { data, getItem: (k: string) => data.get(k) ?? null, setItem: (k: string, v: string) => void data.set(k, v) };
}
const anna: C.HumanSetup = { name: 'ANNA', car: 'toro', color: 4, aids: true };
const luca: C.HumanSetup = { name: '', car: 'falco', color: 0, aids: false };
const create = (humans = [anna, luca], seed = 5): C.Championship =>
  C.createChampionship({ seed, difficulty: 'base', laps: 5, workshop: true, weather: 'random' }, humans);
/** Arrival order with the given competitors in front. */
const order = (...first: number[]): number[] => [...first, ...Array.from({ length: CAR_COUNT }, (_, i) => i).filter((i) => !first.includes(i))];

it('lets a faster AI car pass a slower one that started ahead', { timeout: 30_000 }, () => {
  const def = TRACKS.find((t) => t.id === 'neonCity')!;
  const track = buildTrack(def);
  const lines = buildRacingLines(track);
  const place = (driver: number, talent: number) => ({ driver, player: null, model: 'lince' as const, stats: CARS.lince, talent });
  const difficulty = { ...DIFFICULTIES.pro, mistakesPerLap: 0, offsPerRace: 0 };
  const passed = [1, 2, 3, 4].filter((seed) => {
    const field = createField({ track, lines, difficulty, seed, humans: [], faults: false, grid: [place(0, 1), place(1, 0)] });
    return field[1]!.lapEstimate! < field[0]!.lapEstimate! && runToEnd(new Race(track, T, field, 5)).standings[0] === 1;
  });
  expect(passed.length).toBeGreaterThanOrEqual(3);
});

describe('championship rules', () => {
  it('has twelve different drivers, humans first', () => {
    const c = create();
    expect(c.competitors).toHaveLength(CAR_COUNT);
    expect(new Set(c.competitors.map((x) => x.driver)).size).toBe(CAR_COUNT);
    expect(c.competitors.map((x) => x.human !== null)).toEqual([true, true, ...Array<boolean>(10).fill(false)]);
  });

  it('gives points to the first ten only', () => {
    const c = create();
    C.recordRace(c, order(3));
    expect(C.standings(c).map((i) => C.pointsOf(c, i))).toEqual([25, 18, 15, 12, 10, 8, 6, 4, 2, 1, 0, 0]);
  });

  it('breaks ties by wins, then by second places and so on', () => {
    const c = create();
    // 0: first and sixth (33). 1: second and third (33). The win decides.
    c.results = [order(0, 1), order(2, 3, 1, 4, 5, 0)];
    expect([C.pointsOf(c, 0), C.pointsOf(c, 1)]).toEqual([33, 33]);
    expect(C.standings(c).indexOf(0)).toBeLessThan(C.standings(c).indexOf(1));
    // No points and same places, in a different order: the last race decides.
    c.results = [[...order(0, 1).slice(0, 10), 10, 11], [...order(0, 1).slice(0, 10), 11, 10]];
    expect(C.standings(c).slice(-2)).toEqual([11, 10]);
  });

  it('draws the first grid, then starts the leader last', () => {
    const c = create();
    expect([...C.gridOrder(c)].sort((a, b) => a - b)).toEqual(order());
    expect(C.gridOrder(c)).toEqual(C.gridOrder(create()));
    C.recordRace(c, order(1, 0));
    expect(C.gridOrder(c).slice(-2)).toEqual([0, 1]);
  });
});

describe('workshop', () => {
  it('sells upgrades up to the limit, and takes back only what was just bought', () => {
    const c = create();
    const car = c.competitors[0]!;
    expect(C.buy(car, 'speed')).toBe(false);
    car.money = 10_000;
    for (let i = 0; i < 5; i++) C.buy(car, 'speed');
    expect(car.upgrades.speed).toBe(3);
    expect(car.money).toBe(10_000 - WORKSHOP.prices.reduce((a, b) => a + b));
    const before = structuredClone(car);
    C.buy(car, 'grip');
    C.buy(car, 'boost');
    expect([C.giveBack(car, 'grip', before), C.giveBack(car, 'boost', before), C.giveBack(car, 'speed', before)]).toEqual([true, true, false]);
    expect(car).toEqual(before);
    expect(C.specOf(car).speed).toBeCloseTo(CARS.toro.speed + 3 * WORKSHOP.pointsPerLevel);
  });

  it('pays everyone and lets the AI spend by the same rules', () => {
    const c = create();
    for (let r = 0; r < 7; r++) C.recordRace(c, order(5, 0));
    const spent = ({ upgrades }: C.Competitor): number => UPGRADE_IDS.reduce((sum, id) => sum + WORKSHOP.prices.slice(0, upgrades[id]).reduce((a, b) => a + b, 0), 0);
    expect(c.competitors[0]!.money).toBe(7 * PRIZES[1]!);
    expect(spent(c.competitors[0]!)).toBe(0);
    const best = c.competitors[5]!;
    expect(best.money).toBeGreaterThanOrEqual(0);
    expect(spent(best)).toBeGreaterThan(3000);
    expect(spent(best) + best.money).toBeLessThanOrEqual(7 * PRIZES[0]!);
  });

  it('can be switched off', () => {
    const c = { ...create(), workshop: false };
    C.recordRace(c, order());
    expect(c.competitors.every((x) => x.money === 0 && UPGRADE_IDS.every((id) => x.upgrades[id] === 0))).toBe(true);
  });
});

describe('saved games', () => {
  it('come back identical and independent', () => {
    const saves = new Saves(memory());
    expect(saves.isEmpty).toBe(true);
    const c = create();
    C.recordRace(c, order(4, 2, 0));
    C.buy(c.competitors[0]!, 'grip');
    expect(saves.write('2', c, 1234)).toBe(true);
    const saved = structuredClone(c);
    C.recordRace(c, order(1));
    expect(saves.read('2')).toEqual({ championship: saved, savedAt: 1234 });
    expect(saves.read('1')).toBeNull();
    saves.clear('2');
    expect(saves.isEmpty).toBe(true);
  });

  it('report a browser that refuses', () => {
    const saves = new Saves({ getItem: () => null, setItem: () => { throw new Error('full'); } });
    expect(saves.write('1', create(), 0)).toBe(false);
  });

  it('ignore damaged data', () => {
    const good = JSON.parse(JSON.stringify(create())) as Record<string, unknown>;
    expect(parseChampionship(good)).not.toBeNull();
    const damage: ((c: Record<string, unknown>) => unknown)[] = [
      (c) => ({ ...c, version: 2 }),
      (c) => ({ ...c, difficulty: 'god' }),
      (c) => ({ ...c, laps: 7 }),
      (c) => ({ ...c, competitors: (c.competitors as unknown[]).slice(1) }),
      (c) => ({ ...c, competitors: (c.competitors as object[]).map((x) => ({ ...x, driver: 3 })) }),
      (c) => ({ ...c, competitors: (c.competitors as object[]).map((x) => ({ ...x, money: -1 })) }),
      (c) => ({ ...c, competitors: (c.competitors as object[]).map((x) => ({ ...x, upgrades: { speed: 9 } })) }),
      (c) => ({ ...c, competitors: [...(c.competitors as object[])].reverse() }),
      (c) => ({ ...c, results: [[0, 0, 0]] }),
      (c) => ({ ...c, results: Array.from({ length: C.ROUNDS }, () => order()) }),
      () => null,
      () => [],
      () => 'x',
    ];
    for (const change of damage) expect(parseChampionship(change(good))).toBeNull();
    const store = memory();
    store.setItem('turboGrid.save.1', '{"championship":');
    expect(new Saves(store).read('1')).toBeNull();
  });

  it('seat the same players again', () => {
    const settings = loadSettings(memory());
    adoptPlayers(settings, [anna, luca]);
    expect(settings.players.slice(0, 2)).toEqual([anna, luca]);
    expect(new Set(settings.players.map((p) => p.color)).size).toBe(4);
    const lobby = new Lobby(settings);
    lobby.reopen(2);
    lobby.press('pad0', 'confirm');
    expect(lobby.press('pad0', 'confirm')).toBeNull();
    lobby.press('wasd', 'confirm');
    lobby.press('wasd', 'right');
    lobby.press('arrows', 'confirm');
    expect(lobby.players).toHaveLength(2);
    expect(settings.players[1]).toEqual({ ...luca, aids: true });
    expect(lobby.press('wasd', 'confirm')).toBe('go');
  });
});

it('reaches the prize-giving, and a resumed championship ends like an uninterrupted one', { timeout: 60_000 }, () => {
  const tracks = TRACKS.map((def) => {
    const track = buildTrack(def);
    return { track, lines: buildRacingLines(track) };
  });
  const play = (c: C.Championship): void => {
    const round = c.results.length;
    const { track, lines } = tracks[round]!;
    expect(C.nextTrack(c)).toBe(track.id);
    const controller = (race: Race, i: number) => autopilot(race.world, i);
    const humans = [{ controller, model: anna.car, color: anna.color, name: anna.name }];
    const field = createField({ track, lines, difficulty: DIFFICULTIES[c.difficulty], seed: 70 + round, humans, grid: C.gridOf(c) });
    const race = runToEnd(new Race(track, T, field, c.laps));
    const grid = C.gridOrder(c);
    expect(field[race.players[0]!]!.name).toBe('ANNA');
    expect(grid[race.players[0]!]).toBe(0);
    C.recordRace(c, race.standings.map((car) => grid[car]!));
  };
  const straight = create([anna]);
  let resumed = create([anna]);
  const saves = new Saves(memory());
  while (!C.isFinished(straight)) play(straight);
  while (!C.isFinished(resumed)) {
    if (resumed.results.length % 3 === 0) {
      saves.write('auto', resumed, 1);
      resumed = saves.read('auto')!.championship;
    }
    play(resumed);
  }
  expect(resumed).toEqual(straight);
  expect(straight.results).toHaveLength(8);
});

describe('crash sounds', () => {
  it('are short, clean and have no dominant note', () => {
    for (const id of IMPACT_IDS) {
      const samples = renderImpact(24_000, IMPACTS[id], true, 3);
      const level = (from: number, to: number): number => {
        const part = samples.slice(from * 24_000, to * 24_000);
        return Math.sqrt(part.reduce((sum, v) => sum + v * v, 0) / part.length);
      };
      expect(samples.every((v) => Math.abs(v) <= 1)).toBe(true);
      expect(level(0, 0.03)).toBeGreaterThan(4 * level(0.3, 0.4));
      expect(Math.abs(samples.at(-1)!)).toBeLessThan(0.001);
    }
  });
});

describe('weather', () => {
  it('stays the same after loading, and changes from race to race', () => {
    const c = create();
    const rounds = Array.from({ length: C.ROUNDS }, (_, i) => C.nextWeather({ ...c, results: Array(i).fill([]) }));
    expect(C.nextWeather(structuredClone(c))).toBe(rounds[0]);
    expect(new Set(rounds).size).toBeGreaterThan(1);
  });

  it('is the usual one of the track in games saved by older versions', () => {
    const old = { ...create(), weather: undefined };
    const loaded = parseChampionship(old);
    expect(loaded?.weather).toBe('typical');
    expect(parseChampionship({ ...old, weather: 'hail' })).toBeNull();
  });
});

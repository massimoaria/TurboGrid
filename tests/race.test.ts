import { describe, expect, it } from 'vitest';
import { createField } from '../src/ai/field';
import { createRng } from '../src/core/rng';
import { DIFFICULTIES } from '../src/data/difficulty';
import { CAR_COUNT, COLLISION, RACE } from '../src/data/race';
import { DEFAULT_TUNING as T } from '../src/data/tuning';
import { CAR_LENGTH, SIM_DT } from '../src/data/world';
import { IDLE, type Command } from '../src/sim/car';
import { collideWalls } from '../src/sim/collisions';
import { locate, pointAt, sampleAt } from '../src/sim/track';
import { World } from '../src/sim/world';
import { autopilot } from './autopilot';
import { createRace, lines, runToEnd, track } from './raceHelpers';

function place(world: World, i: number, progress: number, lateral: number, turn: number, speed: number): void {
  const { car } = world.entrants[i]!;
  const s = sampleAt(track, progress);
  const heading = Math.atan2(s.ty, s.tx) + turn;
  Object.assign(car, pointAt(track, progress, lateral), {
    heading,
    vx: Math.cos(heading) * speed,
    vy: Math.sin(heading) * speed,
    yawRate: 0,
  });
  world.entrants[i]!.position = locate(track, car.x, car.y);
}
const GAS: Command = { ...IDLE, throttle: 1 };

describe('walls', () => {
  it('hold at top boosted speed, from any angle and with any steering', () => {
    const rng = createRng(5);
    const world = new World(track, T, 1);
    const { car } = world.entrants[0]!;
    for (let k = 0; k < 300; k++) {
      place(world, 0, rng() * track.length, rng() * 60 - 30, rng() * 6.28, T.topSpeed * T.boostTopSpeed * 1.04);
      const steer = rng() * 2 - 1;
      for (let i = 0; i < 180; i++) {
        world.step([{ ...GAS, steer, boost: true }]);
        const { lateral, sample } = locate(track, car.x, car.y);
        expect(lateral).toBeLessThan(sample.wallRight - COLLISION.circleRadius + 1);
        expect(lateral).toBeGreaterThan(-sample.wallLeft + COLLISION.circleRadius - 1);
      }
    }
  });

  it('cost little when grazed and a lot head-on', () => {
    // One contact, measured alone: no drag, grass or steering involved.
    const speedKept = (turn: number): number => {
      const world = new World(track, T, 1);
      const { car } = world.entrants[0]!;
      place(world, 0, 100, 76, turn, 400);
      expect(collideWalls(car, track)).toBeGreaterThan(0);
      return Math.hypot(car.vx, car.vy) / 400;
    };
    expect(speedKept(0.12)).toBeGreaterThan(0.93);
    expect(speedKept(Math.PI / 2)).toBeLessThan(0.3);
  });

  it('put a stuck car back on track, briefly untouchable', () => {
    const world = new World(track, T, 1);
    const { car } = world.entrants[0]!;
    place(world, 0, 100, 75, Math.PI / 2, 0);
    let resets = 0;
    for (let i = 0; i < 120 * 4 && resets === 0; i++) {
      for (const e of world.step([GAS])) if (e.type === 'reset') resets++;
    }
    expect(resets).toBe(1);
    expect(Math.abs(locate(track, car.x, car.y).lateral)).toBeLessThan(5);
    expect(car.immunity).toBeCloseTo(RACE.resetImmunity, 1);
  });

  it('do not hold whoever presses keys at random, or none', () => {
    const tap = (i: number): Command => ({ ...IDLE, throttle: i % 60 < 40 ? 1 : 0, steer: i % 120 < 60 ? 1 : -1 });
    for (const press of [tap, () => IDLE]) {
      const world = new World(track, T, 1);
      const { car } = world.entrants[0]!;
      place(world, 0, 100, 75, Math.PI / 2, 0);
      for (let i = 0; i < 120 * (RACE.stuckTime + 0.1); i++) world.step([press(i)]);
      expect(world.entrants[0]!.resets).toBe(1);
      expect(Math.abs(locate(track, car.x, car.y).lateral)).toBeLessThan(15);
    }
  });

  it('let the car drive off straight afterwards', () => {
    const world = new World(track, T, 1);
    const entrant = world.entrants[0]!;
    place(world, 0, 100, 75, Math.PI / 2, 0);
    while (entrant.resets === 0) world.step([{ ...GAS, steer: 1 }]);
    const start = entrant.car.heading;
    for (let i = 0; i < 120; i++) world.step([GAS]);
    expect(Math.abs(entrant.car.heading - start)).toBeLessThan(0.05);
    expect(Math.hypot(entrant.car.vx, entrant.car.vy)).toBeGreaterThan(150);
  });

  it('leave alone a car standing on the track', () => {
    const world = new World(track, T, 1);
    for (let i = 0; i < 120 * 6; i++) world.step([IDLE]);
    expect(world.entrants[0]!.resets).toBe(0);
  });
});

describe('contacts between cars', () => {
  it('push the slower car, conserve momentum and separate them', () => {
    const world = new World(track, T, 2);
    place(world, 0, 100, 0, 0, 300);
    place(world, 1, 145, 0, 0, 100);
    let hit = 0;
    for (let i = 0; i < 60; i++) for (const e of world.step([IDLE, IDLE])) if (e.type === 'collision') hit++;
    const [a, b] = world.entrants.map((e) => e.car) as [typeof world.entrants[0]['car'], typeof world.entrants[0]['car']];
    expect(hit).toBeGreaterThanOrEqual(2);
    expect(b.vx).toBeGreaterThan(a.vx);
    expect(b.vx).toBeGreaterThan(150);
    expect(Math.hypot(a.x - b.x, a.y - b.y)).toBeGreaterThan(CAR_LENGTH - 1);
  });

  it('give a tow to the car behind', () => {
    const world = new World(track, T, 2);
    place(world, 0, 100, 0, 0, 300);
    place(world, 1, 170, 0, 0, 300);
    for (let i = 0; i < 60; i++) world.step([GAS, GAS]);
    expect(world.entrants[0]!.car.draft).toBeGreaterThan(0.5);
    expect(world.entrants[1]!.car.draft).toBe(0);
  });
});

describe('grid', () => {
  it('holds every car without overlaps, on asphalt', () => {
    const { entrants } = new World(track, T, CAR_COUNT);
    expect(entrants).toHaveLength(12);
    entrants.forEach(({ car }, i) => {
      expect(car.surface).toBe('asphalt');
      for (const other of entrants.slice(i + 1)) {
        expect(Math.hypot(car.x - other.car.x, car.y - other.car.y)).toBeGreaterThan(CAR_LENGTH);
      }
    });
  });

  it('accepts one to four humans at the back, with unique colours', () => {
    for (let humans = 0; humans <= 4; humans++) {
      const field = createField({
        track, lines, difficulty: DIFFICULTIES.pro, seed: 1, humans: Array.from({ length: humans }, () => () => IDLE),
      });
      expect(field).toHaveLength(CAR_COUNT);
      expect(field.map((e) => e.human)).toEqual([...Array(CAR_COUNT - humans).fill(false), ...Array(humans).fill(true)]);
      expect(new Set(field.map((e) => e.livery.color)).size).toBe(CAR_COUNT);
    }
  });
});

describe('race rules', () => {
  it('holds the cars during the countdown', () => {
    const race = createRace('pro', 1);
    const before = race.world.entrants.map((e) => e.car.x);
    for (let i = 0; i < 120 * (RACE.countdown - 0.1); i++) race.step();
    expect(race.phase).toBe('countdown');
    expect(race.world.entrants.map((e) => e.car.x)).toEqual(before);
  });

  it('warns a car going the wrong way, not one that reverses briefly', () => {
    const world = new World(track, T, 1);
    place(world, 0, 1000, 0, Math.PI, 200);
    for (let i = 0; i < 20; i++) world.step([GAS]);
    expect(world.entrants[0]!.wrongWay).toBe(false);
    for (let i = 0; i < 100; i++) world.step([GAS]);
    expect(world.entrants[0]!.wrongWay).toBe(true);
  });

  it('ends within 10 s of the last human, keeping the order on track', () => {
    // A human as good as the autopilot, against slow opponents.
    const race = createRace('base', 3, 2, [(r, i) => autopilot(r.world, i)]);
    const human = CAR_COUNT - 1;
    runToEnd(race);
    expect(race.finishTimes[human]).not.toBeNull();
    expect(race.time - race.finishTimes[human]!).toBeLessThanOrEqual(RACE.finishWindow + SIM_DT);
    const key = race.standings.map((i) => race.finishTimes[i] ?? 1e6 - race.world.entrants[i]!.lap.distance);
    expect(key).toEqual([...key].sort((a, b) => a - b));
  });

  it('can be concluded as soon as every human has finished, not before', () => {
    const race = createRace('base', 3, 2, [(r, i) => autopilot(r.world, i)]);
    const human = CAR_COUNT - 1;
    for (let i = 0; i < 120 * 10; i++) race.step();
    race.conclude();
    race.step();
    expect(race.phase).toBe('racing');
    expect(race.waiting).toBeNull();
    while (race.waiting === null) race.step();
    race.conclude();
    expect(race.step().at(-1)).toEqual({ type: 'over' });
    expect(race.time - race.finishTimes[human]!).toBeLessThan(0.1);
    expect(race.standings).toHaveLength(CAR_COUNT);
  });

  it('is deterministic', () => {
    const result = (seed: number): unknown => {
      const race = runToEnd(createRace('intermediate', seed, 2));
      return [race.standings, race.finishTimes, race.world.entrants.map((e) => e.car)];
    };
    expect(result(11)).toEqual(result(11));
    expect(result(11)).not.toEqual(result(12));
  });
});

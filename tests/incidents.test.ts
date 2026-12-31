import { describe, expect, it } from 'vitest';
import { withAssist } from '../src/ai/assist';
import { createField } from '../src/ai/field';
import { DIFFICULTIES, DIFFICULTY_IDS } from '../src/data/difficulty';
import { CAR_COUNT } from '../src/data/race';
import { DEFAULT_TUNING as T } from '../src/data/tuning';
import { IDLE } from '../src/sim/car';
import { Race, type Controller, type PlannedFault } from '../src/sim/race';
import { autopilot } from './autopilot';
import { createRace, lines, runToEnd, track } from './raceHelpers';

const driver: Controller = (race, i) => autopilot(race.world, i);
const withFault = (fault: PlannedFault): Race =>
  new Race(track, T, [driver, driver].map((controller, i) => ({
    controller, coolDown: controller, human: false, faults: i === 0 ? [fault] : [],
  })), 3);

describe('breakdowns', () => {
  it('slow a car down for a while, then let it finish', () => {
    // Alone on track: with company, the car behind would push it along.
    const alone = (faults: PlannedFault[]): number => {
      const race = new Race(track, T, [{ controller: driver, coolDown: driver, human: false, faults }], 3);
      const kinds: string[] = [];
      while (race.phase !== 'over') for (const e of race.step()) if (e.type === 'fault') kinds.push(e.kind);
      expect(kinds).toEqual(faults.map((f) => f.kind));
      return race.finishTimes[0]!;
    };
    const lost = alone([{ kind: 'powerLoss', at: 0.3, duration: 5 }]) - alone([]);
    expect(lost).toBeGreaterThan(1);
    expect(lost).toBeLessThan(5);
  });

  it('take a retired car out of the race, last and untouchable', () => {
    const race = withFault({ kind: 'retirement', at: 0.3, duration: 7 });
    runToEnd(race);
    expect(race.world.entrants[0]!.out).toBe(true);
    expect(race.finishTimes[0]).toBeNull();
    expect(race.standings).toEqual([1, 0]);
  });

  it('strike AI cars now and then', () => {
    let [losses, retirements] = [0, 0];
    const fields = 200;
    for (let seed = 0; seed < fields; seed++) {
      const field = createField({ track, lines, difficulty: DIFFICULTIES.pro, seed, humans: [() => IDLE] });
      for (const { faults = [] } of field.filter((e) => !e.human)) {
        for (const f of faults) if (f.kind === 'retirement') retirements++;
          else losses++;
      }
    }
    expect(losses / fields).toBeGreaterThan(0.8);
    expect(losses / fields).toBeLessThan(2);
    expect(retirements / fields).toBeGreaterThan(0.25);
    expect(retirements / fields).toBeLessThan(1);
  });

  it('make humans lose power for 3 s, more often at the higher levels, and nothing else', () => {
    const races = 1500;
    const shares = DIFFICULTY_IDS.map((id) => {
      let hit = 0;
      for (let seed = 0; seed < races; seed++) {
        const faults = createField({ track, lines, difficulty: DIFFICULTIES[id], seed, humans: [() => IDLE] }).at(-1)!.faults!;
        for (const f of faults) expect(f).toMatchObject({ kind: 'powerLoss', duration: 3 });
        hit += faults.length;
      }
      return hit / races;
    });
    [0.1, 0.125, 0.15, 0.175, 0.2].forEach((chance, i) => expect(Math.abs(shares[i]! - chance)).toBeLessThan(0.03));
  }, 30_000);

  it('always lead to a complete classification', () => {
    for (const seed of [1, 2, 3, 4]) {
      const race = runToEnd(createRace('base', seed, 3, [], true));
      expect([...race.standings].sort((a, b) => a - b)).toEqual(Array.from({ length: CAR_COUNT }, (_, i) => i));
      race.world.entrants.forEach(({ out }, i) => expect(race.finishTimes[i] === null).toBe(out));
    }
  });
});

describe('driving aids', () => {
  const ideal = lines.find((l) => l.shift === 0)!;
  /** Someone who only knows how to hold the throttle down. */
  const flatOut: Controller = () => ({ ...IDLE, throttle: 1 });
  const lapsIn = (controller: Controller, seconds: number): number => {
    const race = new Race(track, T, [{ controller, coolDown: controller, human: true }], 99);
    for (let i = 0; i < seconds * 120; i++) race.step();
    return race.world.entrants[0]!.lap.completed;
  };

  /** Steers the right way, but late and only with full left or right, like a child on a keyboard. */
  const beginner = (): Controller => {
    const late: number[] = [];
    return (race, i) => {
      const { steer } = autopilot(race.world, i);
      late.push(Math.abs(steer) > 0.4 ? Math.sign(steer) : 0);
      return { ...IDLE, throttle: 1, steer: late.length > 30 ? late.shift()! : 0 };
    };
  };
  const base = (controller: Controller): Controller => withAssist(controller, DIFFICULTIES.base.assist, track, ideal);

  it('at Base never drive for someone who does not steer', () => {
    expect(lapsIn(base(() => IDLE), 20)).toBeLessThanOrEqual(0);
    expect(lapsIn(base(flatOut), 70)).toBeLessThanOrEqual(lapsIn(flatOut, 70));
  });

  it('at Base help a beginner who steers late', () => {
    const helped = lapsIn(base(beginner()), 70);
    expect(helped).toBeGreaterThanOrEqual(3);
    expect(helped).toBeGreaterThan(lapsIn(beginner(), 70));
  });

  it('do nothing at the higher levels', () => {
    for (const id of ['advanced', 'pro', 'superPro'] as const) {
      expect(withAssist(flatOut, DIFFICULTIES[id].assist, track, ideal)).toBe(flatOut);
    }
  });

  it('never prevent the driver from steering the other way', () => {
    const left: Controller = () => ({ ...IDLE, throttle: 1, steer: -1 });
    const helped = withAssist(left, DIFFICULTIES.base.assist, track, ideal);
    const race = new Race(track, T, [{ controller: helped, coolDown: helped, human: true }], 3);
    for (let i = 0; i < 120 * 4; i++) race.step();
    expect(helped(race, 0).steer).toBeLessThan(0);
  });
});

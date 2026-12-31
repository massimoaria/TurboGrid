import { describe, expect, it } from 'vitest';
import { FixedStepper } from '../src/core/loop';
import { createRng } from '../src/core/rng';
import { SUN_OVAL } from '../src/data/tracks/sunOval';
import { DEFAULT_TUNING } from '../src/data/tuning';
import { CURB_WIDTH, HUD_HEIGHT, SIM_DT, WORLD_HEIGHT, WORLD_WIDTH } from '../src/data/world';
import { IDLE, type Command } from '../src/sim/car';
import { createLapState, stepLap } from '../src/sim/laps';
import { buildTrack, locate, pointAt } from '../src/sim/track';
import { World } from '../src/sim/world';
import { autopilot } from './autopilot';

const track = buildTrack(SUN_OVAL);
/** Wall thickness as drawn (u). */
const WALL = 6;

describe('track', () => {
  it('fits the screen below the HUD, with bends wider than the track', () => {
    for (const s of track.samples) {
      for (const offset of [-s.wallLeft - WALL, s.wallRight + WALL]) {
        const [x, y] = [s.x - s.ty * offset, s.y + s.tx * offset];
        expect(Math.min(x, WORLD_WIDTH - x, y - HUD_HEIGHT, WORLD_HEIGHT - y)).toBeGreaterThanOrEqual(0);
      }
      expect(Math.min(s.wallLeft, s.wallRight)).toBeGreaterThan(s.halfWidth + CURB_WIDTH);
      // The wall on the inside of a bend must not fold over itself.
      const inner = s.curvature > 0 ? s.wallRight : s.wallLeft;
      expect(1 / Math.abs(s.curvature)).toBeGreaterThan(inner);
    }
  });

  it('locates points by progress, side and surface', () => {
    for (let s = 5; s < track.length; s += 97) {
      const p = pointAt(track, s, 30);
      const found = locate(track, p.x, p.y);
      expect(Math.abs(found.progress - s)).toBeLessThan(track.spacing);
      expect(found.lateral).toBeCloseTo(30, 0);
      expect(found.surface).toBe('asphalt');
    }
    expect(locate(track, 960, 600).surface).toBe('grass');
  });
});

describe('laps', () => {
  const drive = (lap: ReturnType<typeof createLapState>, from: number, to: number): number => {
    let done = 0;
    const dir = Math.sign(to - from);
    for (let s = from; s * dir <= to * dir; s += dir) {
      if (stepLap(lap, ((s % 1000) + 1000) % 1000, 1000, SIM_DT)) done++;
    }
    return done;
  };

  it('counts complete laps after the first line crossing', () => {
    const lap = createLapState(20);
    expect(drive(lap, -20, 2010)).toBe(2);
    expect(lap.completed).toBe(2);
    expect(lap.best).toBeCloseTo(1000 * SIM_DT, 1);
  });

  it('ignores reversing over the line and skipped sectors', () => {
    const lap = createLapState(20);
    drive(lap, -20, 50);
    drive(lap, 50, -50);
    drive(lap, -50, 100);
    expect(lap.completed).toBe(0);
    drive(lap, 700, 1050);
    expect(lap.completed).toBe(0);
  });
});

describe('world', () => {
  it('is deterministic', () => {
    const simulate = (seed: number): unknown => {
      const world = new World(track, DEFAULT_TUNING, 2);
      const rng = createRng(seed);
      let commands = [0, 1].map(() => ({ throttle: 1, brake: 0, steer: 0, boost: false }));
      for (let i = 0; i < 6000; i++) {
        if (i % 20 === 0) {
          commands = commands.map(() => ({
            throttle: rng(),
            brake: rng() > 0.8 ? 1 : 0,
            steer: rng() * 2 - 1,
            boost: rng() > 0.95,
          }));
        }
        world.step(commands);
      }
      return world.entrants;
    };
    expect(simulate(7)).toEqual(simulate(7));
    expect(simulate(7)).not.toEqual(simulate(8));
  });

  it('lets a simple driver lap in 12-22 s without leaving the track', () => {
    const world = new World(track, DEFAULT_TUNING, 1);
    const times: number[] = [];
    let offTrack = 0;
    for (let i = 0; i < 120 * 70; i++) {
      for (const e of world.step([autopilot(world)])) if (e.type === 'lap') times.push(e.time);
      if (world.entrants[0]!.car.surface === 'grass') offTrack++;
    }
    expect(times.length).toBeGreaterThanOrEqual(3);
    for (const t of times) {
      expect(t).toBeGreaterThan(12);
      expect(t).toBeLessThan(22);
    }
    expect(offTrack).toBe(0);
  });
});

describe('keyboard driving', () => {
  it('stays on track with on/off keys and a 100 ms reaction time', () => {
    const world = new World(track, DEFAULT_TUNING, 1);
    const pending: Command[] = [];
    let offTrack = 0;
    const steps = 120 * 60;
    for (let i = 0; i < steps; i++) {
      const wanted = autopilot(world);
      pending.push({ ...wanted, steer: Math.abs(wanted.steer) > 0.5 ? Math.sign(wanted.steer) : 0 });
      world.step([pending.length > 12 ? (pending.shift() as Command) : IDLE]);
      if (world.entrants[0]!.car.surface === 'grass') offTrack++;
    }
    expect(world.entrants[0]!.lap.completed).toBeGreaterThanOrEqual(3);
    expect(offTrack / steps).toBeLessThan(0.02);
  });
});

describe('fixed stepper', () => {
  it('runs the same number of steps at any frame rate', () => {
    const count = (fps: number): number => {
      let steps = 0;
      const stepper = new FixedStepper(SIM_DT, () => steps++);
      for (let i = 0; i < fps * 5; i++) stepper.advance(1 / fps);
      return steps;
    };
    for (const fps of [30, 60, 144, 240]) expect(Math.abs(count(fps) - 600)).toBeLessThanOrEqual(1);
  });

  it('does not chase time lost while the tab was hidden', () => {
    let steps = 0;
    new FixedStepper(SIM_DT, () => steps++).advance(60);
    expect(steps).toBeLessThanOrEqual(12);
  });
});

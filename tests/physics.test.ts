import { describe, expect, it } from 'vitest';
import { DEFAULT_TUNING as T } from '../src/data/tuning';
import type { Surface } from '../src/data/surfaces';
import { SIM_DT, SIM_HZ } from '../src/data/world';
import { createCar, IDLE, stepCar, type CarState, type Command } from '../src/sim/car';

const cmd = (c: Partial<Command>): Command => ({ ...IDLE, ...c });
const speedOf = (car: CarState): number => Math.hypot(car.vx, car.vy);
const slipOf = (car: CarState): number =>
  Math.abs(Math.asin(Math.min(1, car.slide / Math.max(speedOf(car), 1))));

function newCar(speed = 0, surface: Surface = 'asphalt'): CarState {
  const car = createCar(0, 0, 0, T);
  car.vx = speed;
  car.surface = surface;
  return car;
}

function run(car: CarState, command: Command, seconds: number, each?: () => void): CarState {
  for (let i = 0; i < Math.round(seconds * SIM_HZ); i++) {
    stepCar(car, command, T, SIM_DT);
    each?.();
  }
  return car;
}

describe('straight line', () => {
  it('approaches top speed without exceeding it', () => {
    const speed = speedOf(run(newCar(), cmd({ throttle: 1 }), 8));
    expect(speed).toBeGreaterThan(T.topSpeed * 0.98);
    expect(speed).toBeLessThanOrEqual(T.topSpeed);
  });

  it('brakes in the expected distance', () => {
    const car = newCar(T.topSpeed);
    run(car, cmd({ brake: 1 }), T.topSpeed / T.braking);
    expect(car.x).toBeCloseTo(T.topSpeed ** 2 / (2 * T.braking), -1);
  });

  it('reverses when the brake is held at standstill', () => {
    const car = run(newCar(), cmd({ brake: 1 }), 2);
    expect(car.vx).toBeCloseTo(-T.reverseSpeed, 3);
  });

  it('loses speed on grass', () => {
    const car = run(newCar(T.topSpeed, 'grass'), cmd({ throttle: 1 }), 3);
    expect(speedOf(car)).toBeLessThan(T.topSpeed * 0.57);
  });
});

describe('boost', () => {
  it('raises speed, uses one charge per press and wears off', () => {
    const car = newCar(T.topSpeed);
    run(car, cmd({ throttle: 1, boost: true }), T.boostDuration);
    expect(speedOf(car)).toBeGreaterThan(T.topSpeed * 1.1);
    run(car, cmd({ throttle: 1, boost: true }), 4);
    expect(car.boostCharges).toBe(T.boostCharges - 1);
    expect(speedOf(car)).toBeLessThan(T.topSpeed * 1.01);
  });
});

describe('steering', () => {
  it('does nothing at standstill', () => {
    expect(run(newCar(), cmd({ steer: 1 }), 1).heading).toBe(0);
  });

  it('turns right with positive steer, inverted in reverse', () => {
    expect(run(newCar(200), cmd({ throttle: 1, steer: 1 }), 0.3).heading).toBeGreaterThan(0.1);
    expect(run(newCar(-80), cmd({ brake: 1, steer: 1 }), 0.3).heading).toBeLessThan(-0.05);
  });

  it('grips at moderate lock and slides, within limits, at full lock', () => {
    const settled = (steer: number): number => {
      const car = newCar(300);
      let slip = 0;
      run(car, cmd({ throttle: 1, steer }), 2, () => (slip = Math.max(slip, slipOf(car))));
      return slip;
    };
    expect(settled(0.6)).toBeLessThan(0.03);
    expect(settled(1)).toBeGreaterThan(0.08);
    expect(settled(1)).toBeLessThan(0.6);
  });

  it('never spins and recovers quickly from the hardest slide', () => {
    for (const surface of ['asphalt', 'grass'] as const) {
      const car = newCar(T.topSpeed * (surface === 'grass' ? 0.55 : 1), surface);
      let worst = 0;
      run(car, cmd({ brake: 0.3, steer: 1 }), 0.6, () => (worst = Math.max(worst, slipOf(car))));
      expect(worst).toBeLessThan(0.9);
      run(car, cmd({ throttle: 1 }), 0.8);
      expect(slipOf(car)).toBeLessThan(0.03);
      expect(Math.abs(car.yawRate)).toBeLessThan(0.1);
    }
  });
});

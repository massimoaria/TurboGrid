import { SURFACES, type Surface } from '../data/surfaces';
import { DRAFT } from '../data/race';
import type { Tuning } from '../data/tuning';
import { approach, clamp, wrapAngle } from './math';

/** What a driver, human or AI, asks of the car. */
export interface Command {
  /** 0..1 */
  throttle: number;
  /** 0..1. When stopped, it engages reverse. */
  brake: number;
  /** -1 (left) .. 1 (right) */
  steer: number;
  boost: boolean;
}

export const IDLE: Readonly<Command> = { throttle: 0, brake: 0, steer: 0, boost: false };

export interface CarState {
  x: number;
  y: number;
  /** Radians; 0 points right, positive turns clockwise on screen. */
  heading: number;
  vx: number;
  vy: number;
  yawRate: number;
  /** Smoothed steering position, -1..1. */
  steer: number;
  braking: boolean;
  /** Sideways speed relative to the car (u/s): how much it is sliding. */
  slide: number;
  surface: Surface;
  boostLeft: number;
  boostCharges: number;
  /** Boost button state in the previous step: one press uses one charge. */
  boostHeld: boolean;
  /** Tow from the car ahead, 0..1. */
  draft: number;
  /** Seconds left without car-to-car contacts, after being put back on track. */
  immunity: number;
}

/** Slip angle beyond which self-alignment stops growing (rad). */
const MAX_ALIGN_SLIP = 0.8;
/** Below this forward speed self-alignment is off (u/s). */
const ALIGN_MIN_SPEED = 30;

export function createCar(x: number, y: number, heading: number, tuning: Tuning): CarState {
  return {
    x,
    y,
    heading,
    vx: 0,
    vy: 0,
    yawRate: 0,
    steer: 0,
    braking: false,
    slide: 0,
    surface: 'asphalt',
    boostLeft: 0,
    boostCharges: tuning.boostCharges,
    boostHeld: false,
    draft: 0,
    immunity: 0,
  };
}

/** Highest rotation speed at full lock for a given forward speed (rad/s, signed in reverse). */
export function fullLockYaw(speed: number, grip: number, braking: boolean, t: Tuning): number {
  const lowSpeed = speed / t.minTurnRadius;
  // The square root keeps some steering authority on slippery ground, where the car slides wide.
  const demand = t.lateralGrip * Math.sqrt(grip) * t.steerOverGrip * (braking ? t.brakeTurnIn : 1);
  const highSpeed = demand / Math.max(Math.abs(speed), 1);
  return clamp(lowSpeed, -highSpeed, highSpeed);
}

/** Advances one car by `dt`. Returns true if a boost started in this step. */
export function stepCar(car: CarState, cmd: Command, t: Tuning, dt: number): boolean {
  const throttle = clamp(cmd.throttle, 0, 1);
  const brake = clamp(cmd.brake, 0, 1);
  const steerInput = clamp(cmd.steer, -1, 1);
  const surface = SURFACES[car.surface];

  // Boost
  const boostStarted =
    cmd.boost && !car.boostHeld && car.boostLeft <= 0 && car.boostCharges > 0;
  if (boostStarted) {
    car.boostLeft = t.boostDuration;
    car.boostCharges--;
  }
  car.boostHeld = cmd.boost;
  const boosting = car.boostLeft > 0;
  car.boostLeft = Math.max(0, car.boostLeft - dt);

  // Rotation
  const turningIn = steerInput * car.steer >= 0 && Math.abs(steerInput) > Math.abs(car.steer);
  car.steer = approach(car.steer, steerInput, (turningIn ? t.steerAttack : t.steerRelease) * dt);
  let forward = car.vx * Math.cos(car.heading) + car.vy * Math.sin(car.heading);
  let lateral = car.vy * Math.cos(car.heading) - car.vx * Math.sin(car.heading);
  car.braking = brake > 0 && forward > 1;
  let yawTarget = car.steer * fullLockYaw(forward, surface.grip, car.braking, t);
  if (forward > ALIGN_MIN_SPEED) {
    const slip = Math.atan2(lateral, forward);
    yawTarget += t.selfAlign * clamp(slip, -MAX_ALIGN_SLIP, MAX_ALIGN_SLIP);
  }
  car.yawRate += (yawTarget - car.yawRate) * (1 - Math.exp(-t.yawResponse * dt));
  car.heading = wrapAngle(car.heading + car.yawRate * dt);

  // Split velocity along the new heading
  const cos = Math.cos(car.heading);
  const sin = Math.sin(car.heading);
  forward = car.vx * cos + car.vy * sin;
  lateral = car.vy * cos - car.vx * sin;

  // Tyres cancel sideways speed up to their limit; the rest is slide
  lateral = approach(lateral, 0, t.lateralGrip * surface.grip * dt);
  car.slide = Math.abs(lateral);

  // Engine, brakes, drag
  const topSpeed =
    t.topSpeed *
    surface.topSpeed *
    (boosting ? t.boostTopSpeed : 1) *
    (1 + DRAFT.topSpeed * car.draft);
  if (brake > 0) {
    if (forward > 0) forward = Math.max(0, forward - t.braking * surface.grip * brake * dt);
    else if (throttle === 0) {
      const target = -t.reverseSpeed * brake;
      forward = approach(forward, target, t.reverseAcceleration * dt);
    }
  } else if (throttle > 0 && forward < topSpeed) {
    const fade = 1 - (Math.max(forward, 0) / topSpeed) ** 2;
    const power = t.acceleration * (boosting ? t.boostAcceleration : 1);
    forward = Math.min(topSpeed, forward + power * throttle * fade * dt);
  } else if (throttle === 0) {
    forward = approach(forward, 0, t.coastDrag * dt);
  }
  if (forward > topSpeed) {
    forward = topSpeed + (forward - topSpeed) * Math.exp(-t.overspeedDrag * dt);
  }

  car.vx = forward * cos - lateral * sin;
  car.vy = forward * sin + lateral * cos;
  car.x += car.vx * dt;
  car.y += car.vy * dt;
  return boostStarted;
}

import type { Tuning } from './tuning';

export interface CarStats {
  speed: number;
  acceleration: number;
  grip: number;
  brakes: number;
  toughness: number;
  /**
   * Balance of performance: small correction of top speed and grip (share), so that no model is
   * the best overall. Found with the simulator; to be measured again if the effects change.
   */
  trim?: number;
}

/** A car on the grid: its points, upgrades included, and boost charges bought for this race. */
export interface CarSpec extends CarStats {
  extraBoost?: number;
}

/** Six models with 30 points each: none is the best everywhere. */
export const CARS = {
  falco: { speed: 9, acceleration: 6, grip: 5, brakes: 5, toughness: 5, trim: -0.011 },
  vipera: { speed: 6, acceleration: 9, grip: 6, brakes: 5, toughness: 4, trim: -0.0145 },
  mantide: { speed: 5, acceleration: 6, grip: 9, brakes: 7, toughness: 3, trim: -0.017 },
  toro: { speed: 6, acceleration: 5, grip: 5, brakes: 6, toughness: 8, trim: 0.016 },
  lince: { speed: 6, acceleration: 6, grip: 6, brakes: 6, toughness: 6, trim: 0 },
  cometa: { speed: 8, acceleration: 7, grip: 4, brakes: 4, toughness: 7, trim: -0.001 },
} as const satisfies Record<string, CarStats>;

export type CarId = keyof typeof CARS;
export const CAR_IDS = Object.keys(CARS) as CarId[];

/** Points that leave the base tuning unchanged. */
const NEUTRAL = 6;
/** Change for four points above or below neutral (share). */
export const CAR_EFFECT = {
  topSpeed: 0.06,
  acceleration: 0.2,
  lateralGrip: 0.07,
  braking: 0.3,
  mass: 0.5,
  contactLoss: -0.5,
};

export function tuningFor(base: Tuning, stats: CarSpec): Tuning {
  const scale = (points: number, effect: number): number => 1 + (effect * (points - NEUTRAL)) / 4;
  const trim = 1 + (stats.trim ?? 0);
  return {
    ...base,
    topSpeed: base.topSpeed * trim * scale(stats.speed, CAR_EFFECT.topSpeed),
    acceleration: base.acceleration * scale(stats.acceleration, CAR_EFFECT.acceleration),
    lateralGrip: base.lateralGrip * trim * scale(stats.grip, CAR_EFFECT.lateralGrip),
    braking: base.braking * scale(stats.brakes, CAR_EFFECT.braking),
    mass: base.mass * scale(stats.toughness, CAR_EFFECT.mass),
    contactLoss: base.contactLoss * scale(stats.toughness, CAR_EFFECT.contactLoss),
    boostCharges: base.boostCharges + (stats.extraBoost ?? 0),
  };
}

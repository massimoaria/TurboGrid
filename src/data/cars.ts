import type { Tuning } from './tuning';

export interface CarStats {
  speed: number;
  acceleration: number;
  grip: number;
  brakes: number;
  toughness: number;
}

/** Six models with 30 points each: none is the best everywhere. */
export const CARS = {
  falco: { speed: 9, acceleration: 6, grip: 5, brakes: 5, toughness: 5 },
  vipera: { speed: 6, acceleration: 9, grip: 6, brakes: 5, toughness: 4 },
  mantide: { speed: 5, acceleration: 6, grip: 9, brakes: 7, toughness: 3 },
  toro: { speed: 6, acceleration: 5, grip: 5, brakes: 6, toughness: 8 },
  lince: { speed: 6, acceleration: 6, grip: 6, brakes: 6, toughness: 6 },
  cometa: { speed: 8, acceleration: 7, grip: 4, brakes: 4, toughness: 7 },
} as const satisfies Record<string, CarStats>;

export type CarId = keyof typeof CARS;
export const CAR_IDS = Object.keys(CARS) as CarId[];

/** Points that leave the base tuning unchanged. */
const NEUTRAL = 6;
/** Change for four points above or below neutral (share). */
export const CAR_EFFECT = {
  topSpeed: 0.075,
  acceleration: 0.12,
  lateralGrip: 0.11,
  braking: 0.12,
  mass: 0.35,
  contactLoss: -0.4,
};

export function tuningFor(base: Tuning, stats: CarStats): Tuning {
  const scale = (points: number, effect: number): number => 1 + (effect * (points - NEUTRAL)) / 4;
  return {
    ...base,
    topSpeed: base.topSpeed * scale(stats.speed, CAR_EFFECT.topSpeed),
    acceleration: base.acceleration * scale(stats.acceleration, CAR_EFFECT.acceleration),
    lateralGrip: base.lateralGrip * scale(stats.grip, CAR_EFFECT.lateralGrip),
    braking: base.braking * scale(stats.brakes, CAR_EFFECT.braking),
    mass: base.mass * scale(stats.toughness, CAR_EFFECT.mass),
    contactLoss: base.contactLoss * scale(stats.toughness, CAR_EFFECT.contactLoss),
  };
}

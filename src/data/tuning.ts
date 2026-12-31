/** Driving constants. Units: u = world units, s = seconds, rad = radians. */
export interface Tuning {
  /** Top speed on asphalt, without boost (u/s). */
  topSpeed: number;
  /** Acceleration from standstill (u/s²); fades to zero at top speed. */
  acceleration: number;
  /** Braking on asphalt (u/s²). */
  braking: number;
  /** Deceleration with no pedal pressed (u/s²). */
  coastDrag: number;
  /** How fast speed above the current limit is lost, e.g. on grass (1/s). */
  overspeedDrag: number;
  /** Top speed in reverse (u/s). */
  reverseSpeed: number;
  /** Acceleration in reverse (u/s²). */
  reverseAcceleration: number;

  /** Maximum lateral acceleration the tyres can give on asphalt (u/s²). */
  lateralGrip: number;
  /** Full-lock cornering demand relative to grip. Above 1 the car slides at full lock. */
  steerOverGrip: number;
  /** Extra rotation while braking: helps start a drift. 1 = none. */
  brakeTurnIn: number;
  /** Tightest turning radius, reached at low speed (u). */
  minTurnRadius: number;
  /** How fast the car takes up the requested rotation (1/s). */
  yawResponse: number;
  /** How strongly the nose realigns with the direction of travel in a slide (1/s). */
  selfAlign: number;
  /** Speed of the steering when turning in: full lock takes 1/value seconds (1/s). */
  steerAttack: number;
  /** Same, when the key is released or reversed (1/s). */
  steerRelease: number;

  /** Weight in the contacts between cars, relative to a standard car. */
  mass: number;
  /** Speed lost against the walls, relative to a standard car. */
  contactLoss: number;

  boostTopSpeed: number;
  boostAcceleration: number;
  /** Boost duration (s). */
  boostDuration: number;
  /** Charges in a race of the reference length (5 laps). */
  boostCharges: number;
}

export const DEFAULT_TUNING: Readonly<Tuning> = {
  topSpeed: 420,
  acceleration: 260,
  braking: 500,
  coastDrag: 70,
  overspeedDrag: 2.2,
  reverseSpeed: 90,
  reverseAcceleration: 180,

  lateralGrip: 450,
  steerOverGrip: 1.25,
  brakeTurnIn: 1.15,
  minTurnRadius: 45,
  yawResponse: 16,
  selfAlign: 2,
  steerAttack: 14,
  steerRelease: 16,

  mass: 1,
  contactLoss: 1,

  boostTopSpeed: 1.2,
  boostAcceleration: 1.6,
  boostDuration: 2,
  boostCharges: 3,
};

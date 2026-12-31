export const CAR_COUNT = 12;
/** Short, medium and long race. */
export const LAP_CHOICES: readonly number[] = [5, 10, 15];
export const DEFAULT_LAPS = 5;
/** Quantities given "per race" refer to this length and grow with longer ones. */
export const REFERENCE_LAPS = 5;

export function boostChargesFor(laps: number, perReference: number): number {
  return Math.max(1, Math.round((perReference * laps) / REFERENCE_LAPS));
}

/** Grid, measured back from the start line (u). */
/** How much chance counts in the grid of the AI, against starting the drivers in form behind. */
export const GRID_CHANCE = 0.6;

export const GRID = { firstSlot: 40, spacing: 32, lateral: 26 };

/** Start procedure: red lights come on one by one, stay on for a while, then go out. */
export const START = {
  lights: 5,
  lightInterval: 0.5,
  /** Shortest wait with every light on, and the most that chance can add (s). */
  hold: 0.5,
  extraHold: 1,
  /** Holding more throttle than this when the lights go out is a jump start (0..1). */
  jumpThrottle: 0.3,
  /** Time without power after a jump start (s). */
  jumpPenalty: 1,
  /** AI drivers react within this range (s). */
  aiReaction: [0.1, 0.35] as const,
};

export const RACE = {
  /** From the first moment on the grid to the start, without the extra wait (s). */
  countdown: START.lights * START.lightInterval + START.hold,
  /** Once every human has finished, the others have this long (s). */
  finishWindow: 10,
  /** Safety limit per lap for races without humans (s). */
  maxLapTime: 60,
  /**
   * A car that stays within `stuckRadius` (u) for this long (s) is put back on track. The time counts while
   * it is off the asphalt or across the track, or while its driver tries to move: standing still on the track is allowed.
   */
  stuckTime: 2,
  stuckRadius: 60,
  resetImmunity: 1.5,
  /** Driving backwards faster than this for `wrongWayTime` triggers the warning. */
  wrongWaySpeed: 40,
  wrongWayTime: 0.7,
};

export const DRAFT = {
  /** Extra top speed with a full tow. */
  topSpeed: 0.04,
  minGap: 25,
  maxGap: 260,
  halfWidth: 15,
  /** How fast the tow builds up and fades (1/s). */
  response: 3,
};

/** Cars are approximated by three circles along their axis. */
export const COLLISION = {
  /** Cars farther apart than this along the track are on different roads (u). */
  sameRoad: 200,
  circleRadius: 9,
  circleOffsets: [11, 0, -11],
  carRestitution: 0.3,
  /** Rotation given by an off-centre hit (rad per u of lever × u/s of impact). */
  carSpin: 0.0009,
  wallRestitution: 0.25,
  /** Speed lost along the wall per unit of impact speed: grazing is cheap, head-on is not. */
  wallFriction: 0.35,
  wallSpin: 0.0012,
  /** Softest contact reported as a collision (u/s). */
  minImpact: 25,
  /** Pause between two reported collisions of the same car (s). */
  eventCooldown: 0.4,
};

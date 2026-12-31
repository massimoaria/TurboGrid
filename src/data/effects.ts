/** Look of the effects: rates in particles per second for each car. */
export const EFFECTS = {
  /** Particles alive at the same time; the oldest ones are reused. */
  pool: 620,
  lightPool: 260,
  /** Share of the particles with reduced details. */
  reduced: 0.4,

  /** Tyre smoke: sideways speed at which it starts and is thickest (u/s). */
  smokeFrom: 22,
  smokeFull: 110,
  smokeRate: 46,
  /** Wheelspin at the start (s). */
  launchTime: 0.7,
  launchRate: 30,
  dustRate: 48,
  sprayRate: 60,
  /** Spray in heavy rain, compared with a puddle. */
  rainSpray: 0.6,
  powderRate: 34,
  boostRate: 70,
  faultRate: 26,

  /** Sparks for the hardest hit, and impact that gives them all (u/s). */
  sparks: 26,
  fullImpact: 220,
  confetti: 130,

  /** Screen shake: largest shift (u) and how fast it settles (1/s). */
  shake: 7,
  shakeDecay: 7,
} as const;

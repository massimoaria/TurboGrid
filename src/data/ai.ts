/** AI behaviour shared by every driver. */
export const AI = {
  /** Distance kept between the car's axis and the asphalt edge (u). */
  edgeMargin: 15,
  /** Share of full braking used when planning. */
  brakingShare: 0.8,
  /** Excess speed at which the brake is fully pressed (u/s). */
  brakeSoftness: 12,
  /** Point followed on the line: base distance plus a time ahead. */
  lookaheadBase: 38,
  lookaheadTime: 0.15,
  /** Lateral shifts from the ideal line considered when overtaking (u). */
  laneShifts: [-66, -44, -22, 0, 22, 44, 66],
  /** Steps between two lane decisions. */
  decisionInterval: 10,
  /** Fastest lane change (u/s). */
  laneChangeSpeed: 70,
  /** Stretch over which a driver weighs an overtaking move (u), and cost of moving sideways (s/u). */
  passHorizon: 700,
  laneChangeCost: 0.0008,
  /** What driving over a puddle or ice seems to cost, compared with other lanes (s). */
  patchCost: 0.25,
  /** Lateral distance needed to pass another car (u). */
  passClearance: 25,
  /** Bumper-to-bumper distance: centre to centre (u). */
  contactGap: 42,
  /** Gap to the humans at which waiting or chasing is at its strongest (laps). */
  humanGapRange: 0.3,
  /**
   * Between AI cars: with a faster one closer than `pressureGap` (u), a driver holds on for a time
   * in this range (s), then runs wide and slows down for a moment. Without it nobody could pass,
   * because the cars are too alike, and the grid would decide every race. Never because of a human.
   */
  pressureGap: 150,
  patience: [0.8, 3] as const,
  pressedTime: 1.3,
  pressedPace: 0.78,
  /** Typical lap duration used to spread mistakes over time (s). */
  mistakeLapTime: 14,
  /** Free road needed before spending a boost (s). */
  boostClearTime: 1.6,
  /** Same, when attacking the car ahead (s). */
  boostAttackTime: 0.8,
  /** Share of the race a charge waits for a target before being used alone. */
  boostSoloDelay: 0.12,
  /** How far ahead a car is worth attacking with a boost (u). */
  boostAttackRange: 190,

  /** Steering input from which the steering aid works in full (0..1). */
  assistFullTouch: 0.4,
  /** How long the steering aid takes to fade once the driver lets go (s). */
  assistFade: 1,
};

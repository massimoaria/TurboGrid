/** AI behaviour shared by every driver. */
export const AI = {
  /** Distance kept between the car's axis and the asphalt edge (u). */
  edgeMargin: 15,
  /** Share of full braking used when planning. */
  brakingShare: 0.8,
  /** Point followed on the line: base distance plus a time ahead. */
  lookaheadBase: 38,
  lookaheadTime: 0.15,
  /** Lateral shifts from the ideal line considered when overtaking (u). */
  laneShifts: [-66, -44, -22, 0, 22, 44, 66],
  /** Steps between two lane decisions. */
  decisionInterval: 10,
  /** Fastest lane change (u/s). */
  laneChangeSpeed: 70,
  /** Lateral distance needed to pass another car (u). */
  passClearance: 25,
  /** Bumper-to-bumper distance: centre to centre (u). */
  contactGap: 42,
  /** Largest loss of pace on a driver's bad day, in bends and on straights (share). */
  formCorners: 0.06,
  formStraights: 0.04,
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
};

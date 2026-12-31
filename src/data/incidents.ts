/** Mishaps of the AI cars. Humans never have breakdowns: they make their own mistakes. */
export const INCIDENTS = {
  /** Chance per car, every 5 laps, that the engine loses power for a while. */
  powerLossChance: 0.12,
  /** Chance per car, every 5 laps, of having to retire. */
  retirementChance: 0.05,
  /** Part of the race in which breakdowns happen (share of the distance). */
  window: [0.12, 0.92],
  powerLossTime: [3.5, 6.5],
  /** Speed a car can still hold during a power loss (share of its top speed). */
  limpSpeed: 0.5,
  /** A retiring car is taken out where it is after this long, if it has not stopped yet (s). */
  retireTime: 7,
  /** Going off: how long the driver misses the line (s). */
  offTime: [0.6, 1.1],
} as const;

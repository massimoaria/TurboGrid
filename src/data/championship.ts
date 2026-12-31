/** Points of the first ten. */
export const POINTS: readonly number[] = [25, 18, 15, 12, 10, 8, 6, 4, 2, 1];

/** Prize money by finishing place: much flatter than the points, so that those behind can catch up. */
export const PRIZES: readonly number[] = [900, 840, 790, 750, 720, 690, 660, 640, 620, 600, 580, 560];

export const UPGRADE_IDS = ['speed', 'acceleration', 'grip', 'brakes'] as const;
export type UpgradeId = (typeof UPGRADE_IDS)[number];

export const WORKSHOP = {
  /** Price of each level. */
  prices: [350, 600, 900] as readonly number[],
  /** Points added to the car by each level (cars have 1-10 points). */
  pointsPerLevel: 0.7,
  boostPrice: 250,
  /** Extra boost charges for the next race, at most. */
  maxBoost: 2,
};

/** Pace of an AI driver in a race: how much depends on their season, the rest on the day (0..1). */
export const TALENT_WEIGHT = 0.55;

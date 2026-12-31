export type DifficultyId = 'base' | 'intermediate' | 'advanced' | 'pro' | 'superPro';

/** Help given to human drivers, 0 = none, 1 = strongest. */
export interface Assist {
  /** Pulls the steering towards the direction of the track. */
  steering: number;
  /** Slows the car when it is too fast for the next bend. */
  braking: number;
}

export interface Difficulty {
  /** Share of the top speed the best AI driver looks for on the straights. */
  speedQuota: number;
  /** Share of the cornering speed limit the AI uses. */
  cornerQuota: number;
  /** Extra loss of pace of the weakest driver of the day, compared with the best (share). */
  spread: number;
  mistakesPerLap: number;
  /** Times every 5 laps a car goes off the track by itself. */
  offsPerRace: number;
  /** 0..1, combined with the driver's own aggression. */
  aggression: number;
  /** 0 = boost at random, 1 = only where it pays most. */
  boostSkill: number;
  /** How much the AI slows down for humans who are behind (share). */
  waitForHumans: number;
  /** How much it speeds up when they are ahead (share), within the limits of the car. */
  chaseHumans: number;
  /** Chance per race, for each human, that the engine loses power for a while. */
  humanPowerLoss: number;
  assist: Assist;
}

const NO_ASSIST: Assist = { steering: 0, braking: 0 };

export const DIFFICULTIES: Record<DifficultyId, Difficulty> = {
  /** For children and first-time players. */
  base: {
    speedQuota: 0.74,
    cornerQuota: 0.66,
    spread: 0.14,
    mistakesPerLap: 1.5,
    offsPerRace: 0.35,
    aggression: 0.1,
    boostSkill: 0,
    waitForHumans: 0.14,
    chaseHumans: 0.03,
    humanPowerLoss: 0.1,
    assist: { steering: 0.85, braking: 1 },
  },
  intermediate: {
    speedQuota: 0.8,
    cornerQuota: 0.75,
    spread: 0.1,
    mistakesPerLap: 1,
    offsPerRace: 0.3,
    aggression: 0.3,
    boostSkill: 0.35,
    waitForHumans: 0.08,
    // Large: this level is for very different people, and whoever is quick must still have a race.
    chaseHumans: 0.2,
    humanPowerLoss: 0.125,
    assist: { steering: 0, braking: 0.6 },
  },
  advanced: {
    speedQuota: 0.9,
    cornerQuota: 0.9,
    spread: 0.07,
    mistakesPerLap: 0.5,
    offsPerRace: 0.25,
    aggression: 0.5,
    boostSkill: 0.65,
    waitForHumans: 0.03,
    chaseHumans: 0.02,
    humanPowerLoss: 0.15,
    assist: NO_ASSIST,
  },
  pro: {
    speedQuota: 0.96,
    cornerQuota: 0.97,
    spread: 0.05,
    mistakesPerLap: 0.2,
    offsPerRace: 0.2,
    aggression: 0.75,
    boostSkill: 0.85,
    waitForHumans: 0,
    chaseHumans: 0,
    humanPowerLoss: 0.175,
    assist: NO_ASSIST,
  },
  superPro: {
    speedQuota: 1,
    cornerQuota: 1,
    spread: 0.03,
    mistakesPerLap: 0.05,
    offsPerRace: 0.12,
    aggression: 0.95,
    boostSkill: 1,
    waitForHumans: 0,
    chaseHumans: 0,
    humanPowerLoss: 0.2,
    assist: NO_ASSIST,
  },
};

export const DIFFICULTY_IDS = Object.keys(DIFFICULTIES) as DifficultyId[];

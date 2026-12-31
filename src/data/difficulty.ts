export type DifficultyId = 'base' | 'intermediate' | 'advanced' | 'pro' | 'superPro';

export interface Difficulty {
  /** Share of the cornering speed limit the AI uses. */
  cornerQuota: number;
  mistakesPerLap: number;
  /** 0..1, combined with the driver's own aggression. */
  aggression: number;
  /** 0 = boost at random, 1 = only where it pays most. */
  boostSkill: number;
  /** Largest change of the pace sought by the AI, depending on the gap to the humans. */
  rubberBand: number;
}

export const DIFFICULTIES: Record<DifficultyId, Difficulty> = {
  base: { cornerQuota: 0.8, mistakesPerLap: 1.5, aggression: 0.1, boostSkill: 0, rubberBand: 0.06 },
  intermediate: { cornerQuota: 0.87, mistakesPerLap: 1, aggression: 0.3, boostSkill: 0.35, rubberBand: 0.04 },
  advanced: { cornerQuota: 0.93, mistakesPerLap: 0.5, aggression: 0.5, boostSkill: 0.65, rubberBand: 0.02 },
  pro: { cornerQuota: 0.97, mistakesPerLap: 0.2, aggression: 0.75, boostSkill: 0.85, rubberBand: 0 },
  superPro: { cornerQuota: 1, mistakesPerLap: 0.05, aggression: 0.95, boostSkill: 1, rubberBand: 0 },
};

export const DIFFICULTY_IDS = Object.keys(DIFFICULTIES) as DifficultyId[];

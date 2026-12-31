import type { Difficulty } from './difficulty';
import type { ThemeId } from './tracks/types';
import type { Tuning } from './tuning';

export const WEATHER_IDS = ['sun', 'night', 'lightRain', 'heavyRain', 'snow'] as const;
export type WeatherId = (typeof WEATHER_IDS)[number];
/** What the player can ask for: the usual conditions of each track, one for all, or a surprise. */
export const WEATHER_CHOICES = ['typical', ...WEATHER_IDS, 'random'] as const;
export type WeatherChoice = (typeof WEATHER_CHOICES)[number];

export interface Weather {
  /** Multipliers, the same for every car. */
  grip: number;
  braking: number;
  acceleration: number;
  topSpeed: number;
  /** How likely it is when drawn at random. */
  chance: number;
  /** How hard it rains, 0..1. */
  rain: number;
  snow: boolean;
  /** How much of the squeal of the tyres is left. */
  squeal: number;
  /** What forms on the road during the race, and how many for 1000 u of track. */
  patches: { surface: 'puddle' | 'ice'; perThousand: number } | null;
}

/** Puddles and sheets of ice. */
export const PATCHES = {
  /** Half width (u), and how much longer than wide. */
  size: [11, 21] as const,
  stretch: 1.6,
  /** Kept free from the edge of the road, and between two of them along the track (u). */
  margin: 6,
  spacing: 130,
  /** Shares of the race between which they appear, one after the other. */
  window: [0.06, 0.85] as const,
  /** Time to form (s). */
  growth: 6,
};

const DRY = { grip: 1, braking: 1, acceleration: 1, topSpeed: 1, rain: 0, snow: false, squeal: 1, patches: null };

export const WEATHER: Record<WeatherId, Weather> = {
  sun: { ...DRY, chance: 0.3 },
  night: { ...DRY, chance: 0.2 },
  lightRain: { grip: 0.88, braking: 0.88, acceleration: 0.96, topSpeed: 0.98, chance: 0.2, rain: 0.45, snow: false, squeal: 0.6, patches: { surface: 'puddle', perThousand: 1.3 } },
  heavyRain: { grip: 0.75, braking: 0.75, acceleration: 0.9, topSpeed: 0.95, chance: 0.15, rain: 1, snow: false, squeal: 0.3, patches: { surface: 'puddle', perThousand: 2.6 } },
  snow: { grip: 0.62, braking: 0.62, acceleration: 0.82, topSpeed: 0.92, chance: 0.15, rain: 0, snow: true, squeal: 0.12, patches: { surface: 'ice', perThousand: 2 } },
};

/**
 * On a slippery road everybody is slower, and the unused margin of the easy levels would become too large:
 * the AI uses this much more of it for each unit of lost grip. It never goes beyond the limits of the car.
 */
export const SLIPPERY_PACE = 0.5;

export function difficultyUnder(difficulty: Difficulty, id: WeatherId): Difficulty {
  const used = SLIPPERY_PACE * (1 - WEATHER[id].grip);
  const raise = (quota: number): number => quota + (1 - quota) * used;
  return { ...difficulty, cornerQuota: raise(difficulty.cornerQuota), speedQuota: raise(difficulty.speedQuota) };
}

/** Themes made for the night: it is dark there unless the sun is asked for. */
export const NIGHT_THEMES: readonly ThemeId[] = ['neon', 'stadium'];

export const isDark = (weather: WeatherId, theme: ThemeId): boolean =>
  weather === 'night' || (weather !== 'sun' && NIGHT_THEMES.includes(theme));

/** `draw` is a random number in 0..1. */
export function resolveWeather(choice: WeatherChoice, theme: ThemeId, draw: number): WeatherId {
  if (choice === 'typical') return NIGHT_THEMES.includes(theme) ? 'night' : 'sun';
  if (choice !== 'random') return choice;
  let left = draw;
  return WEATHER_IDS.find((id) => (left -= WEATHER[id].chance) < 0) ?? 'sun';
}

/** The weather changes the tuning of all the cars, so AI drivers and driving aids adapt to it by themselves. */
export function underWeather(tuning: Tuning, id: WeatherId): Tuning {
  const { grip, braking, acceleration, topSpeed } = WEATHER[id];
  return {
    ...tuning,
    lateralGrip: tuning.lateralGrip * grip,
    braking: tuning.braking * braking,
    acceleration: tuning.acceleration * acceleration,
    topSpeed: tuning.topSpeed * topSpeed,
  };
}

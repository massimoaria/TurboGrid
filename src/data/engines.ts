export interface EngineSpec {
  cylinders: number;
  /** Revolutions per minute when standing still and at the limiter. */
  idle: number;
  redline: number;
  /** 0..1: uneven firing. Low is a smooth howl, high a deep burble. */
  roughness: number;
  /** Highest frequency let through at full throttle (Hz). */
  brightness: number;
  /** Exhaust and body resonances: [frequency (Hz), gain (dB)]. */
  resonances: readonly (readonly [number, number])[];
  /** Air drawn in at full throttle. */
  intake: number;
  /** Turbo whistle. */
  whistle: number;
  /** Evens out the loudness of the different engines. */
  level: number;
}

export const ENGINES = {
  v8: {
    cylinders: 8, idle: 1500, redline: 6800, roughness: 0.75, brightness: 2600,
    resonances: [[95, 10], [240, 6], [900, 3]], intake: 0.16, whistle: 0, level: 1,
  },
  v10: {
    cylinders: 10, idle: 2500, redline: 9000, roughness: 0.4, brightness: 3600,
    resonances: [[150, 8], [450, 6], [1500, 2]], intake: 0.14, whistle: 0, level: 0.85,
  },
  v6: {
    cylinders: 6, idle: 2500, redline: 10500, roughness: 0.35, brightness: 3200,
    resonances: [[120, 7], [430, 5], [1300, 3]], intake: 0.2, whistle: 0.05, level: 1,
  },
} as const satisfies Record<string, EngineSpec>;

export type EngineId = keyof typeof ENGINES;
export const ENGINE_IDS = Object.keys(ENGINES) as EngineId[];

/** Speed at which each gear reaches the limiter, relative to top speed. */
export const GEAR_TOPS = [0.24, 0.4, 0.56, 0.72, 0.88, 1.05] as const;
/** Down-shift a little below the up-shift speed, or the box would hunt between two gears. */
export const DOWNSHIFT_MARGIN = 0.06;

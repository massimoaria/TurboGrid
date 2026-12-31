import type { Surface } from '../surfaces';

export interface TrackPoint {
  x: number;
  y: number;
  /** Full track width at this point (u). */
  width: number;
}

/** Part of a lap, as shares of its length (0..1). `from` may be greater than `to`: across the line. */
export interface Stretch {
  from: number;
  to: number;
}

export interface SurfaceZone extends Stretch {
  surface: Surface;
  /** `road` covers the asphalt, or one half of it; the others are the ground beside it. */
  area: 'road' | 'roadLeft' | 'roadRight' | 'left' | 'right' | 'sides';
}

export type ThemeId = 'desert' | 'harbour' | 'forest' | 'neon' | 'alpine' | 'tropical' | 'volcano' | 'stadium';

export interface TrackDef {
  id: string;
  theme: ThemeId;
  /** Control points of a closed spline, in driving order. The start line is at the first point. */
  points: readonly TrackPoint[];
  /** Ground between the asphalt edge and the wall, on each side in driving direction (u). */
  runoff: { left: number; right: number };
  zones?: readonly SurfaceZone[];
  /** Stretch that passes over another part of the track. */
  bridge?: Stretch;
}

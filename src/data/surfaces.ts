export type Surface = 'asphalt' | 'curb' | 'wet' | 'puddle' | 'ice' | 'grass' | 'gravel';

export interface SurfaceProps {
  /** Multiplier on lateral grip and braking. */
  grip: number;
  /** Multiplier on top speed. */
  topSpeed: number;
}

export const SURFACES: Record<Surface, SurfaceProps> = {
  asphalt: { grip: 1, topSpeed: 1 },
  curb: { grip: 0.92, topSpeed: 1 },
  wet: { grip: 0.7, topSpeed: 0.95 },
  // Formed during the race, on top of a road that is already slippery
  puddle: { grip: 0.6, topSpeed: 0.93 },
  ice: { grip: 0.42, topSpeed: 1 },
  grass: { grip: 0.55, topSpeed: 0.55 },
  gravel: { grip: 0.45, topSpeed: 0.4 },
};

/** Ground beside the track, where the car sinks in and slows down. */
export function isLoose(surface: Surface): boolean {
  return surface === 'grass' || surface === 'gravel';
}

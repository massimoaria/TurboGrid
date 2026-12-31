import { ALPINE_PASS, BLACK_FOREST, GRAND_FINALE, LAGOON, NEON_CITY, OLD_HARBOUR, VOLCANO } from './circuits';
import { SUN_OVAL } from './sunOval';
import type { TrackDef } from './types';

/** In championship order. */
export const TRACKS: readonly TrackDef[] = [
  SUN_OVAL,
  OLD_HARBOUR,
  BLACK_FOREST,
  NEON_CITY,
  ALPINE_PASS,
  LAGOON,
  VOLCANO,
  GRAND_FINALE,
];

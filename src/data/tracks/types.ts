export interface TrackPoint {
  x: number;
  y: number;
  /** Full track width at this point (u). */
  width: number;
}

export interface TrackDef {
  id: string;
  /** Closed centreline, in driving order. The start line is at the first point. */
  points: readonly TrackPoint[];
}

import { clamp, wrapDistance } from './math';

/** Checkpoints per lap, to be passed in order: cutting the track does not count. */
const CHECKPOINTS = 8;

export interface LapState {
  /** Completed laps; -1 until the start line is crossed for the first time. */
  completed: number;
  /** Last checkpoint passed in the right order. */
  checkpoint: number;
  /** Distance raced since the start line, used for the standings; negative on the grid. */
  distance: number;
  /** Time since the current lap began (s). */
  time: number;
  last: number | null;
  best: number | null;
}

export function createLapState(gridOffset: number): LapState {
  return {
    completed: -1,
    checkpoint: CHECKPOINTS - 1,
    distance: -gridOffset,
    time: 0,
    last: null,
    best: null,
  };
}

/** Returns true when a timed lap is completed in this step. */
export function stepLap(lap: LapState, progress: number, trackLength: number, dt: number): boolean {
  if (lap.completed >= 0) lap.time += dt;
  const spacing = trackLength / CHECKPOINTS;
  const section = Math.min(CHECKPOINTS - 1, Math.floor(progress / spacing));
  let completedLap = false;
  if (section === (lap.checkpoint + 1) % CHECKPOINTS) {
    lap.checkpoint = section;
    if (section === 0) {
      lap.completed++;
      if (lap.completed > 0) {
        lap.last = lap.time;
        lap.best = Math.min(lap.best ?? Infinity, lap.time);
        completedLap = true;
      }
      lap.time = 0;
    }
  }
  // Measured from the last valid checkpoint: neither shortcuts nor reversing over the line gain.
  const start = lap.checkpoint * spacing;
  const ahead = clamp(wrapDistance(progress - start, trackLength), -trackLength / 2, spacing);
  lap.distance = lap.completed * trackLength + start + ahead;
  return completedLap;
}

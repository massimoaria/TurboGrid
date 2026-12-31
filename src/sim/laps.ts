/** The lap is split in sectors that must be entered in order: cutting the track does not count. */
const SECTORS = 8;

export interface LapState {
  /** Completed laps; -1 until the start line is crossed for the first time. */
  completed: number;
  /** Last sector entered in the right order. */
  sector: number;
  /** Time since the current lap began (s). */
  time: number;
  last: number | null;
  best: number | null;
}

export function createLapState(): LapState {
  return { completed: -1, sector: SECTORS - 1, time: 0, last: null, best: null };
}

/** Returns true when a timed lap is completed in this step. */
export function stepLap(lap: LapState, progress: number, trackLength: number, dt: number): boolean {
  if (lap.completed >= 0) lap.time += dt;
  const sector = Math.min(SECTORS - 1, Math.floor((progress / trackLength) * SECTORS));
  if (sector !== (lap.sector + 1) % SECTORS) return false;
  lap.sector = sector;
  if (sector !== 0) return false;

  lap.completed++;
  if (lap.completed === 0) return false;
  lap.last = lap.time;
  lap.best = lap.best === null ? lap.time : Math.min(lap.best, lap.time);
  lap.time = 0;
  return true;
}

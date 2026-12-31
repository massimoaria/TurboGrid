import { readName } from '../core/playerName';
import { CAR_IDS, type CarId } from '../data/cars';
import { DIFFICULTY_IDS, type DifficultyId } from '../data/difficulty';
import { TRACKS } from '../data/tracks';
import { readStore, writeStore, type Store } from './settings';

export interface LapRecord {
  time: number;
  car: CarId;
  difficulty: DifficultyId;
  /** Name of the player, empty if not given. */
  name: string;
}

const KEY = 'turboGrid.records';

/** Best lap by a human player on each track. */
export class Records {
  private readonly best = new Map<string, LapRecord>();

  constructor(private readonly store: Store) {
    const saved = readStore(store, KEY);
    for (const { id } of TRACKS) {
      const entry = saved[id] as Partial<LapRecord> | null | undefined;
      if (typeof entry !== 'object' || entry === null) continue;
      const { time, car, difficulty } = entry;
      if (typeof time !== 'number' || !(time > 0) || !car || !difficulty) continue;
      if (CAR_IDS.includes(car) && DIFFICULTY_IDS.includes(difficulty)) this.best.set(id, { time, car, difficulty, name: readName(entry.name) });
    }
  }

  get(track: string): LapRecord | null {
    return this.best.get(track) ?? null;
  }

  /** Returns true if the lap is a new record. */
  submit(track: string, lap: LapRecord): boolean {
    if (lap.time >= (this.best.get(track)?.time ?? Infinity)) return false;
    this.best.set(track, lap);
    writeStore(this.store, KEY, Object.fromEntries(this.best));
    return true;
  }
}

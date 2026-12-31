import type { Surface } from '../data/surfaces';
import type { Race, RacePhase } from '../sim/race';
import { locate } from '../sim/track';
import { ByteReader, ByteWriter } from './bytes';

const PHASES: readonly RacePhase[] = ['countdown', 'racing', 'over'];
const SURFACE_IDS: readonly Surface[] = ['asphalt', 'curb', 'wet', 'puddle', 'ice', 'grass', 'gravel'];
const FLAG = { braking: 1, wrongWay: 2, out: 4, powerLoss: 8, retirement: 16 };

/** What changes on a car during the race, as far as it can be seen or heard. */
interface CarSnapshot {
  x: number;
  y: number;
  heading: number;
  vx: number;
  vy: number;
  yawRate: number;
  steer: number;
  slide: number;
  boostLeft: number;
  boostCharges: number;
  immunity: number;
  progress: number;
  surface: Surface;
  flags: number;
  completed: number;
  distance: number;
  lapTime: number;
  last: number | null;
  best: number | null;
  heldUntil: number;
  finish: number | null;
}

export interface Snapshot {
  time: number;
  phase: RacePhase;
  standings: number[];
  /** How much of each puddle or sheet of ice has formed, 0..1. */
  patches: number[];
  cars: CarSnapshot[];
}

/** The state of a race in about 1 KB. */
export function writeSnapshot(race: Race): Uint8Array<ArrayBuffer> {
  const { entrants, patches } = race.world;
  const out = new ByteWriter(16 + patches.length + entrants.length * 100);
  out.f64(race.time);
  out.u8(PHASES.indexOf(race.phase));
  for (const car of race.standings) out.u8(car);
  for (const { grown } of patches) out.u8(Math.round(grown * 255));
  entrants.forEach(({ car, lap, position, wrongWay, out: retired, fault }, i) => {
    for (const value of [car.x, car.y, car.heading, car.vx, car.vy, car.yawRate, car.steer, car.slide, car.boostLeft, car.immunity]) out.f32(value);
    out.u8(car.boostCharges);
    out.f32(position.progress);
    out.u8(SURFACE_IDS.indexOf(car.surface));
    out.u8(
      (car.braking ? FLAG.braking : 0) | (wrongWay ? FLAG.wrongWay : 0) | (retired ? FLAG.out : 0) | (fault ? FLAG[fault.kind] : 0),
    );
    out.i8(lap.completed);
    out.f32(lap.distance);
    out.f32(lap.time);
    out.time(lap.last);
    out.time(lap.best);
    out.f32(race.heldUntil[i] ?? 0);
    out.time(race.finishTimes[i] ?? null);
  });
  return out.bytes;
}

/** Reads a snapshot of this race. Null if it is damaged or belongs to something else. */
export function readSnapshot(race: Race, bytes: Uint8Array): Snapshot | null {
  const { entrants, patches } = race.world;
  const inside = (i: number): boolean => i < entrants.length;
  try {
    const from = new ByteReader(bytes);
    const time = from.f64();
    const phase = PHASES[from.u8()];
    const standings = entrants.map(() => from.u8());
    const grown = patches.map(() => from.u8() / 255);
    const cars = entrants.map((): CarSnapshot => {
      const [x, y, heading, vx, vy, yawRate, steer, slide, boostLeft, immunity] = Array.from({ length: 10 }, () => from.f32()) as [
        number, number, number, number, number, number, number, number, number, number,
      ];
      const boostCharges = from.u8();
      const progress = from.f32();
      const surface = SURFACE_IDS[from.u8()] ?? 'asphalt';
      const flags = from.u8();
      const [completed, distance, lapTime, last, best, heldUntil, finish] = [from.i8(), from.f32(), from.f32(), from.time(), from.time(), from.f32(), from.time()];
      return { x, y, heading, vx, vy, yawRate, steer, slide, boostLeft, boostCharges, immunity, progress, surface, flags, completed, distance, lapTime, last, best, heldUntil, finish };
    });
    const sound = cars.every((car) => [car.x, car.y, car.heading, car.vx, car.vy, car.yawRate, car.progress, car.distance, car.lapTime].every(Number.isFinite));
    if (!phase || !Number.isFinite(time) || !sound || !from.isAtEnd) return null;
    if (!standings.every(inside) || new Set(standings).size !== standings.length) return null;
    return { time, phase, standings, patches: grown, cars };
  } catch {
    return null;
  }
}

/** Makes the race look exactly like the snapshot. */
export function applySnapshot(race: Race, { time, phase, standings, patches, cars }: Snapshot): void {
  const { world, finishTimes, heldUntil } = race;
  race.time = time;
  race.phase = phase;
  race.standings = [...standings];
  world.patches.forEach((patch, i) => (patch.grown = patches[i] ?? 0));
  cars.forEach((from, i) => {
    const entrant = world.entrants[i];
    if (!entrant) return;
    const { x, y, heading, vx, vy, yawRate, steer, slide, boostLeft, boostCharges, immunity, surface, flags } = from;
    Object.assign(entrant.car, { x, y, heading, vx, vy, yawRate, steer, slide, boostLeft, boostCharges, immunity, surface, braking: (flags & FLAG.braking) > 0 });
    Object.assign(entrant.lap, { completed: from.completed, distance: from.distance, time: from.lapTime, last: from.last, best: from.best });
    entrant.position = locate(world.track, x, y, from.progress);
    entrant.wrongWay = (flags & FLAG.wrongWay) > 0;
    entrant.out = (flags & FLAG.out) > 0;
    const kind = flags & FLAG.powerLoss ? 'powerLoss' : flags & FLAG.retirement ? 'retirement' : null;
    entrant.fault = kind && { kind, left: 0 };
    heldUntil[i] = from.heldUntil;
    finishTimes[i] = from.finish;
  });
}

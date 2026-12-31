import { wrapAngle } from '../sim/math';
import type { Race } from '../sim/race';
import { applySnapshot, readSnapshot, type Snapshot } from './snapshot';

/** Without news for longer than this, the cars wait instead of going on by themselves (s). */
const MAX_AHEAD = 0.12;
/** The clock of the host is taken from its quickest messages; it may drift by this much (s per s). */
const CLOCK_DRIFT = 0.02;
/** A larger difference means that the host has paused or has been stuck (s). */
const CLOCK_JUMP = 0.25;
/** Small corrections are spread over this time (s); larger than this (u), they are immediate. */
const SMOOTHING = 0.06;
const MAX_SMOOTHED = 45;

/**
 * The race of another computer, as seen here. Each snapshot is carried forward to the present
 * with the speed and rotation of every car: over a few hundredths of a second the error is tiny,
 * and nothing has to be shown late.
 */
export class Replica {
  private latest: Snapshot | null = null;
  /** Time of the host minus time here (s). */
  private offset: number | null = null;
  private before = 0;
  private frozen = false;
  /** What is left to correct in the position of each car. */
  private readonly error: { x: number; y: number }[];

  constructor(readonly race: Race) {
    this.error = race.participants.map(() => ({ x: 0, y: 0 }));
  }

  /** `now` is the time here (s). Late messages, damaged ones and those after the end are ignored. */
  receive(bytes: Uint8Array, now: number): boolean {
    if (this.race.phase === 'over') return false;
    const snapshot = readSnapshot(this.race, bytes);
    if (!snapshot || (this.latest && snapshot.time < this.latest.time)) return false;
    // Where the cars would be now without this news, and with it: the difference fades away.
    const before = this.latest?.cars.map((car) => this.ahead(car, now));
    const sample = snapshot.time - now;
    if (this.offset === null || sample > this.offset || this.offset - sample > CLOCK_JUMP) this.offset = sample;
    this.latest = snapshot;
    snapshot.cars.forEach((car, i) => {
      const [old, error] = [before?.[i], this.error[i]];
      if (!old || !error) return;
      const { x, y } = this.ahead(car, now);
      const [dx, dy] = [error.x + old.x - x, error.y + old.y - y];
      Object.assign(error, Math.hypot(dx, dy) > MAX_SMOOTHED ? { x: 0, y: 0 } : { x: dx, y: dy });
    });
    return true;
  }

  /** The final state, which stays. */
  finish(bytes: Uint8Array): boolean {
    const snapshot = readSnapshot(this.race, bytes);
    if (!snapshot || snapshot.phase !== 'over') return false;
    applySnapshot(this.race, snapshot);
    return true;
  }

  /** During a pause the cars stand still. */
  freeze(frozen: boolean): void {
    // The clock of the host has stopped too: it must be read again.
    if (this.frozen !== frozen) this.offset = null;
    this.frozen = frozen;
  }

  /** Call every frame, before drawing. */
  update(now: number): void {
    const seconds = Math.max(0, now - this.before);
    this.before = now;
    if (!this.latest || this.race.phase === 'over') return;
    if (this.offset !== null) this.offset -= CLOCK_DRIFT * seconds;
    // The end arrives by itself, complete: before it, the race is still on.
    const { phase } = this.latest;
    applySnapshot(this.race, { ...this.latest, phase: phase === 'over' ? 'racing' : phase });
    const lead = this.lead(now);
    this.race.time += lead;
    const fade = Math.exp(-seconds / SMOOTHING);
    this.latest.cars.forEach((from, i) => {
      const entrant = this.race.world.entrants[i];
      const error = this.error[i];
      if (!entrant || !error) return;
      const { x, y, heading } = this.ahead(from, now);
      error.x *= fade;
      error.y *= fade;
      Object.assign(entrant.car, { x: x + error.x, y: y + error.y, heading });
      if (this.race.phase === 'racing' && entrant.lap.completed >= 0) entrant.lap.time += lead;
    });
  }

  /** How far the host has gone since the last snapshot (s). */
  private lead(now: number): number {
    if (!this.latest || this.offset === null || this.frozen) return 0;
    return Math.min(MAX_AHEAD, Math.max(0, now + this.offset - this.latest.time));
  }

  private ahead(car: { x: number; y: number; heading: number; vx: number; vy: number; yawRate: number }, now: number): { x: number; y: number; heading: number } {
    const lead = this.lead(now);
    // The speed turns with the car: its average direction is that of half way.
    const turn = (car.yawRate * lead) / 2;
    const [cos, sin] = [Math.cos(turn), Math.sin(turn)];
    return {
      x: car.x + (car.vx * cos - car.vy * sin) * lead,
      y: car.y + (car.vx * sin + car.vy * cos) * lead,
      heading: wrapAngle(car.heading + car.yawRate * lead),
    };
  }
}

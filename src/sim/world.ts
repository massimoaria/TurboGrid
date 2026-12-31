import { COLLISION, DRAFT, GRID, RACE } from '../data/race';
import { CARS, tuningFor, type CarSpec } from '../data/cars';
import type { Tuning } from '../data/tuning';
import { SIM_DT } from '../data/world';
import { createCar, IDLE, stepCar, type CarState, type Command } from './car';
import { collideCars, collideWalls } from './collisions';
import { createLapState, stepLap, type LapState } from './laps';
import { clamp, wrapDistance } from './math';
import { patchAt, type Patch } from './patches';
import { locate, pointAt, sampleAt, type Track, type TrackPosition } from './track';

export type SimEvent =
  | { type: 'boost'; car: number }
  | { type: 'lap'; car: number; time: number; best: boolean }
  /** `other` is null for a wall. */
  | { type: 'collision'; car: number; other: number | null; impact: number }
  | { type: 'reset'; car: number };

export type FaultKind = 'powerLoss' | 'retirement';

export interface Entrant {
  /** Performance of this car: the shared tuning adapted to its model. */
  readonly tuning: Tuning;
  car: CarState;
  lap: LapState;
  position: TrackPosition;
  wrongWay: boolean;
  collisions: number;
  resets: number;
  stuckFor: number;
  /** Where the car was when it last got going. */
  stuckAt: { x: number; y: number };
  wrongWayFor: number;
  collisionCooldown: number;
  /** Breakdown in progress. */
  fault: { kind: FaultKind; left: number } | null;
  /** Retired: standing still at the side, no longer touched by anyone. */
  out: boolean;
}

/** The physical world: same track, tuning and commands always give the same result. */
export class World {
  readonly entrants: Entrant[] = [];
  private readonly models: readonly CarSpec[];

  constructor(
    readonly track: Track,
    readonly tuning: Tuning,
    /** Models in grid order, or just how many standard cars. */
    cars: number | readonly CarSpec[],
    /** Puddles or ice, present and to come. */
    readonly patches: readonly Patch[] = [],
  ) {
    this.models = typeof cars === 'number' ? Array.from({ length: cars }, () => CARS.lince) : cars;
    this.models.forEach((stats, slot) => this.entrants.push(this.createOnGrid(slot, tuningFor(tuning, stats))));
  }

  /** Applies changes made to the shared tuning during a race. */
  retune(): void {
    this.entrants.forEach(({ tuning }, i) => Object.assign(tuning, tuningFor(this.tuning, this.models[i] as CarSpec)));
  }

  /** Advances by one fixed step. `commands[i]` drives car `i`. */
  step(commands: readonly Command[]): SimEvent[] {
    const events: SimEvent[] = [];
    this.updateDraft();
    this.entrants.forEach(({ car, out, tuning }, i) => {
      if (out) return;
      car.immunity = Math.max(0, car.immunity - SIM_DT);
      if (stepCar(car, commands[i] ?? IDLE, tuning, SIM_DT)) {
        events.push({ type: 'boost', car: i });
      }
    });
    this.resolveContacts(events);
    this.entrants.forEach((entrant, i) => {
      if (entrant.out) return;
      this.updatePosition(entrant, i, events);
      this.updateRecovery(entrant, i, commands[i] ?? IDLE, events);
    });
    return events;
  }

  private createOnGrid(slot: number, tuning: Tuning): Entrant {
    const offset = GRID.firstSlot + slot * GRID.spacing;
    const { x, y } = pointAt(this.track, -offset, slot % 2 === 0 ? -GRID.lateral : GRID.lateral);
    const { tx, ty } = sampleAt(this.track, -offset);
    return {
      tuning,
      car: createCar(x, y, Math.atan2(ty, tx), tuning),
      lap: createLapState(offset),
      position: locate(this.track, x, y),
      wrongWay: false,
      collisions: 0,
      resets: 0,
      stuckFor: 0,
      stuckAt: { x, y },
      wrongWayFor: 0,
      collisionCooldown: 0,
      fault: null,
      out: false,
    };
  }

  private updateDraft(): void {
    for (const { car } of this.entrants) {
      const cos = Math.cos(car.heading);
      const sin = Math.sin(car.heading);
      let tow = 0;
      for (const { car: other, out } of this.entrants) {
        if (other === car || out) continue;
        const dx = other.x - car.x;
        const dy = other.y - car.y;
        const gap = dx * cos + dy * sin;
        const aside = Math.abs(dy * cos - dx * sin);
        const inTow = gap > DRAFT.minGap && gap < DRAFT.maxGap && aside < DRAFT.halfWidth;
        const sameWay = Math.cos(other.heading - car.heading) > 0.8;
        if (inTow && sameWay) tow = Math.max(tow, 1 - gap / DRAFT.maxGap);
      }
      // Full effect up to half the range
      const target = clamp(tow * 2, 0, 1);
      car.draft += (target - car.draft) * DRAFT.response * SIM_DT;
    }
  }

  private resolveContacts(events: SimEvent[]): void {
    const { entrants } = this;
    entrants.forEach((a, i) => {
      if (a.out) return;
      a.collisionCooldown = Math.max(0, a.collisionCooldown - SIM_DT);
      for (let j = i + 1; j < entrants.length; j++) {
        const b = entrants[j] as Entrant;
        if (b.out) continue;
        // Close on the screen but far along the track: one is on the bridge, the other below.
        const apart = wrapDistance(a.position.progress - b.position.progress, this.track.length);
        if (Math.abs(apart) > COLLISION.sameRoad) continue;
        const impact = collideCars(a.car, b.car, a.tuning.mass, b.tuning.mass);
        this.report(i, j, impact, events);
        this.report(j, i, impact, events);
      }
    });
    // Walls come last: whatever the cars do to each other, nobody ends up outside.
    entrants.forEach((entrant, i) => {
      this.report(i, null, collideWalls(entrant.car, this.track, entrant.position.progress, entrant.tuning.contactLoss), events);
    });
  }

  private report(car: number, other: number | null, impact: number, events: SimEvent[]): void {
    const entrant = this.entrants[car] as Entrant;
    if (impact < COLLISION.minImpact || entrant.collisionCooldown > 0) return;
    entrant.collisionCooldown = COLLISION.eventCooldown;
    entrant.collisions++;
    events.push({ type: 'collision', car, other, impact });
  }

  private updatePosition(entrant: Entrant, i: number, events: SimEvent[]): void {
    const { car, lap } = entrant;
    entrant.position = locate(this.track, car.x, car.y, entrant.position.progress);
    const { progress, lateral, surface, sample } = entrant.position;
    car.surface = patchAt(this.patches, this.track, progress, lateral)?.surface ?? surface;
    if (stepLap(lap, progress, this.track.length, SIM_DT) && lap.last !== null) {
      events.push({ type: 'lap', car: i, time: lap.last, best: lap.last === lap.best });
    }
    const alongTrack = car.vx * sample.tx + car.vy * sample.ty;
    entrant.wrongWayFor = alongTrack < -RACE.wrongWaySpeed ? entrant.wrongWayFor + SIM_DT : 0;
    entrant.wrongWay = entrant.wrongWayFor > RACE.wrongWayTime;
  }

  /** Puts a car that cannot get going back in the middle of the track. */
  private updateRecovery(entrant: Entrant, i: number, cmd: Command, events: SimEvent[]): void {
    const { car, stuckAt, fault } = entrant;
    const { sample, lateral } = entrant.position;
    // Retiring cars look for a place to stop.
    if (fault?.kind === 'retirement') return;
    if (Math.hypot(car.x - stuckAt.x, car.y - stuckAt.y) > RACE.stuckRadius) {
      entrant.stuckAt = { x: car.x, y: car.y };
      entrant.stuckFor = 0;
      return;
    }
    // Letting go of the keys, or trying others, does not start the count again.
    const trying = cmd.throttle > 0.1 || cmd.brake > 0.1;
    const along = Math.cos(car.heading) * sample.tx + Math.sin(car.heading) * sample.ty;
    if (trying || along < 0.5 || Math.abs(lateral) > sample.halfWidth) entrant.stuckFor += SIM_DT;
    if (entrant.stuckFor < RACE.stuckTime) return;

    Object.assign(car, {
      x: sample.x,
      y: sample.y,
      heading: Math.atan2(sample.ty, sample.tx),
      vx: 0,
      vy: 0,
      yawRate: 0,
      steer: 0,
      immunity: RACE.resetImmunity,
    });
    entrant.stuckFor = 0;
    entrant.stuckAt = { x: car.x, y: car.y };
    entrant.resets++;
    events.push({ type: 'reset', car: i });
  }
}

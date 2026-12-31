import type { Tuning } from '../data/tuning';
import { CAR_WIDTH, HUD_HEIGHT, SIM_DT, WORLD_HEIGHT, WORLD_WIDTH } from '../data/world';
import { createCar, IDLE, stepCar, type CarState, type Command } from './car';
import { createLapState, stepLap, type LapState } from './laps';
import { locate, pointAt, sampleAt, type Track } from './track';

export type SimEvent =
  | { type: 'boost'; car: number }
  | { type: 'lap'; car: number; time: number; best: boolean };

export interface Entrant {
  car: CarState;
  lap: LapState;
}

/** Distance of the first car from the start line (u). */
const GRID_OFFSET = 40;
const GRID_SPACING = 32;
const GRID_LATERAL = 26;

/** The whole simulation: same track, tuning and commands always give the same result. */
export class World {
  readonly entrants: Entrant[] = [];

  constructor(
    readonly track: Track,
    readonly tuning: Tuning,
    carCount: number,
  ) {
    for (let i = 0; i < carCount; i++) {
      this.entrants.push({ car: this.createOnGrid(i), lap: createLapState() });
    }
  }

  /** Advances by one fixed step. `commands[i]` drives car `i`. */
  step(commands: readonly Command[]): SimEvent[] {
    const events: SimEvent[] = [];
    this.entrants.forEach(({ car, lap }, i) => {
      if (stepCar(car, commands[i] ?? IDLE, this.tuning, SIM_DT)) {
        events.push({ type: 'boost', car: i });
      }
      this.containInWorld(car);
      const position = locate(this.track, car.x, car.y);
      car.surface = position.surface;
      if (stepLap(lap, position.progress, this.track.length, SIM_DT) && lap.last !== null) {
        events.push({ type: 'lap', car: i, time: lap.last, best: lap.last === lap.best });
      }
    });
    return events;
  }

  private createOnGrid(slot: number): CarState {
    const progress = -GRID_OFFSET - slot * GRID_SPACING;
    const { x, y } = pointAt(this.track, progress, slot % 2 === 0 ? -GRID_LATERAL : GRID_LATERAL);
    const { tx, ty } = sampleAt(this.track, progress);
    return createCar(x, y, Math.atan2(ty, tx), this.tuning);
  }

  /** Provisional barrier at the screen edges, until walls arrive in phase 2. */
  private containInWorld(car: CarState): void {
    const margin = CAR_WIDTH;
    const bounce = -this.tuning.edgeRestitution;
    const minY = HUD_HEIGHT + margin;
    if (car.x < margin || car.x > WORLD_WIDTH - margin) {
      const inward = car.x < margin ? 1 : -1;
      car.x = inward > 0 ? margin : WORLD_WIDTH - margin;
      if (car.vx * inward < 0) car.vx *= bounce;
    }
    if (car.y < minY || car.y > WORLD_HEIGHT - margin) {
      const inward = car.y < minY ? 1 : -1;
      car.y = inward > 0 ? minY : WORLD_HEIGHT - margin;
      if (car.vy * inward < 0) car.vy *= bounce;
    }
  }
}

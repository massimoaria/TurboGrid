import { RACE } from '../data/race';
import type { Tuning } from '../data/tuning';
import { SIM_DT } from '../data/world';
import { IDLE, type Command } from './car';
import type { Track } from './track';
import { World, type SimEvent } from './world';

/** Anything that can drive a car. The physics does not know which one it is. */
export type Controller = (race: Race, car: number) => Command;

export interface Participant {
  controller: Controller;
  human: boolean;
  /** Takes over after the finish line, so finished cars do not stop on track. */
  coolDown: Controller;
}

export type RacePhase = 'countdown' | 'racing' | 'over';
export type RaceEvent = SimEvent | { type: 'go' } | { type: 'finish'; car: number } | { type: 'over' };

/** Race rules on top of the physical world. Participants are listed in grid order. */
export class Race {
  readonly world: World;
  phase: RacePhase = 'countdown';
  /** Negative during the countdown, then race time (s). */
  time = -RACE.countdown;
  /** Finish time per car, or null while racing. */
  readonly finishTimes: (number | null)[];
  /** Car indices from first to last. */
  standings: number[];

  private readonly finishers: number[] = [];
  private humansDoneAt: number | null = null;

  constructor(
    track: Track,
    tuning: Tuning,
    readonly participants: readonly Participant[],
    readonly laps: number,
  ) {
    this.world = new World(track, tuning, participants.length);
    this.finishTimes = participants.map(() => null);
    this.standings = participants.map((_, i) => i);
  }

  step(): RaceEvent[] {
    if (this.phase === 'over') return [];
    this.time += SIM_DT;
    const events: RaceEvent[] = [];
    if (this.phase === 'countdown') {
      // Cars are held on the grid; penalties for jumping the start come with the lights.
      if (this.time < 0) return events;
      this.phase = 'racing';
      events.push({ type: 'go' });
    }

    const commands = this.participants.map(({ controller, coolDown }, i) =>
      this.finishTimes[i] === null ? controller(this, i) : { ...coolDown(this, i), boost: false },
    );
    events.push(...this.world.step(commands.length > 0 ? commands : [IDLE]));

    this.world.entrants.forEach(({ lap }, i) => {
      if (this.finishTimes[i] !== null || lap.completed < this.laps) return;
      this.finishTimes[i] = this.time;
      this.finishers.push(i);
      events.push({ type: 'finish', car: i });
    });
    this.updateStandings();
    if (this.isOver()) {
      this.phase = 'over';
      events.push({ type: 'over' });
    }
    return events;
  }

  /** Distance raced by the best human still in the race, or null. */
  leadingHumanDistance(): number | null {
    let best: number | null = null;
    this.participants.forEach(({ human }, i) => {
      if (!human || this.finishTimes[i] !== null) return;
      const distance = this.world.entrants[i]?.lap.distance ?? 0;
      best = Math.max(best ?? -Infinity, distance);
    });
    return best;
  }

  private updateStandings(): void {
    const distance = (i: number): number => this.world.entrants[i]?.lap.distance ?? 0;
    const running = this.participants
      .map((_, i) => i)
      .filter((i) => this.finishTimes[i] === null)
      .sort((a, b) => distance(b) - distance(a) || a - b);
    this.standings = [...this.finishers, ...running];
  }

  private isOver(): boolean {
    if (this.finishers.length === this.participants.length) return true;
    const humans = this.participants.map((p, i) => (p.human ? i : -1)).filter((i) => i >= 0);
    if (humans.length === 0) return this.time > this.laps * RACE.maxLapTime;
    if (humans.every((i) => this.finishTimes[i] !== null)) this.humansDoneAt ??= this.time;
    return this.humansDoneAt !== null && this.time - this.humansDoneAt >= RACE.finishWindow;
  }
}

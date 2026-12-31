import { CARS, type CarSpec } from '../data/cars';
import { INCIDENTS } from '../data/incidents';
import { RACE, START } from '../data/race';
import type { Tuning } from '../data/tuning';
import { SIM_DT } from '../data/world';
import { IDLE, type Command } from './car';
import { isLoose } from '../data/surfaces';
import { growPatches, type Patch } from './patches';
import type { Track } from './track';
import { World, type FaultKind, type SimEvent } from './world';

/** Anything that can drive a car. The physics does not know which one it is. */
export type Controller = (race: Race, car: number) => Command;

export interface Participant {
  controller: Controller;
  human: boolean;
  /** Which player drives it, from 0. Grid order if missing. */
  player?: number;
  /** Car model; the standard one if missing. */
  stats?: CarSpec;
  /** Lap time an AI driver could keep alone (s): the others see who is faster. */
  lapEstimate?: number;
  /** Takes over after the finish line, so finished cars do not stop on track. */
  coolDown: Controller;
  /** Breakdowns to come, by distance raced (share of the race). */
  faults?: readonly PlannedFault[];
}

export interface PlannedFault {
  at: number;
  kind: FaultKind;
  /** How long it lasts (s). */
  duration: number;
}

export type RacePhase = 'countdown' | 'racing' | 'over';
export type RaceEvent =
  | SimEvent
  | { type: 'go' }
  | { type: 'jumpStart'; car: number }
  | { type: 'finish'; car: number }
  | { type: 'fault'; car: number; kind: FaultKind }
  | { type: 'retired'; car: number }
  | { type: 'over' };

/** Race rules on top of the physical world. Participants are listed in grid order. */
export class Race {
  readonly world: World;
  phase: RacePhase = 'countdown';
  /** Negative during the countdown, then race time (s). */
  time: number;
  /** Car indices of the human players, in player order. */
  readonly players: readonly number[];
  /** Those sitting at this computer: sounds, messages and the data panels are for them. */
  here: readonly number[];
  /** Until when each car has no power, after a jump start (race time). */
  readonly heldUntil: number[];
  /** Finish time per car, or null while racing. */
  readonly finishTimes: (number | null)[];
  /** Car indices from first to last. */
  standings: number[];

  private readonly finishers: number[] = [];
  /** Retired cars, the last to stop first. */
  private readonly retired: number[] = [];
  private readonly nextFault: number[];
  /** Players who left: the AI drives for them, and nobody waits for their car. */
  private readonly gone = new Set<number>();
  private concluded = false;

  constructor(
    track: Track,
    tuning: Tuning,
    readonly participants: readonly Participant[],
    readonly laps: number,
    /** Extra wait before the lights go out (s): unpredictable, but decided by the caller. */
    private readonly extraHold = 0,
    /** See `planPatches`. */
    patches: readonly Patch[] = [],
  ) {
    this.time = -RACE.countdown - extraHold;
    const slot = (i: number): number => participants[i]?.player ?? i;
    this.players = participants.flatMap(({ human }, i) => (human ? [i] : [])).sort((a, b) => slot(a) - slot(b));
    this.here = this.players;
    this.heldUntil = participants.map(() => 0);
    this.world = new World(track, tuning, participants.map(({ stats }) => stats ?? CARS.lince), patches);
    this.finishTimes = participants.map(() => null);
    this.standings = participants.map((_, i) => i);
    this.nextFault = participants.map(() => 0);
  }

  /** Red lights on at this moment. */
  get lights(): number {
    if (this.phase !== 'countdown') return 0;
    const elapsed = this.time + RACE.countdown + this.extraHold;
    return Math.min(START.lights, Math.floor(elapsed / START.lightInterval + 1e-9));
  }

  /** How long everybody has been waiting for the AI cars to arrive (s), or null if a human is still racing. */
  get waiting(): number | null {
    const present = this.players.filter((i) => !this.gone.has(i));
    if (this.phase !== 'racing' || present.length === 0) return null;
    // Until the last one arrives, null counts as a finish that never comes.
    const last = Math.max(...present.map((i) => this.finishTimes[i] ?? Infinity));
    return last === Infinity ? null : this.time - last;
  }

  /** A player has left for good: from now on the AI drives, calmly. */
  abandon(car: number): void {
    const participant = this.participants[car];
    if (!participant || !this.players.includes(car)) return;
    this.gone.add(car);
    participant.controller = participant.coolDown;
  }

  /** The humans do not want to wait: the race ends at the next step, in the order on track. */
  conclude(): void {
    if (this.waiting !== null) this.concluded = true;
  }

  step(): RaceEvent[] {
    if (this.phase === 'over') return [];
    this.time += SIM_DT;
    const events: RaceEvent[] = [];
    if (this.phase === 'countdown') {
      if (this.time < 0) return events;
      events.push({ type: 'go' });
      // Read while still in the countdown: driving aids hold the throttle until it ends.
      for (const i of this.players) {
        if ((this.participants[i]?.controller(this, i).throttle ?? 0) <= START.jumpThrottle) continue;
        this.heldUntil[i] = START.jumpPenalty;
        events.push({ type: 'jumpStart', car: i });
      }
      this.phase = 'racing';
    }

    this.updateFaults(events);
    const leader = this.world.entrants[this.standings[0] ?? 0];
    growPatches(this.world.patches, (leader?.lap.distance ?? 0) / (this.laps * this.world.track.length));
    events.push(...this.world.step(this.participants.map((p, i) => this.commandFor(p, i))));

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
    this.players.forEach((i) => {
      if (this.finishTimes[i] !== null || this.gone.has(i)) return;
      const distance = this.world.entrants[i]?.lap.distance ?? 0;
      best = Math.max(best ?? -Infinity, distance);
    });
    return best;
  }

  private commandFor({ controller, coolDown }: Participant, i: number): Command {
    const entrant = this.world.entrants[i];
    if (!entrant || entrant.out) return IDLE;
    if (this.finishTimes[i] !== null) return { ...coolDown(this, i), boost: false };
    const command = controller(this, i);
    if (this.time < (this.heldUntil[i] ?? 0)) return { ...command, throttle: 0, boost: false };
    if (!entrant.fault) return command;
    // The engine no longer pushes above the limp speed: the car just rolls down to it.
    const speed = Math.hypot(entrant.car.vx, entrant.car.vy);
    const powered = speed < entrant.tuning.topSpeed * INCIDENTS.limpSpeed;
    return { ...command, throttle: powered ? command.throttle : 0, boost: false };
  }

  private updateFaults(events: RaceEvent[]): void {
    this.world.entrants.forEach((entrant, i) => {
      if (this.finishTimes[i] !== null || entrant.out) return;
      const { fault, car } = entrant;
      if (!fault) {
        const planned = this.participants[i]?.faults?.[this.nextFault[i] ?? 0];
        if (!planned || entrant.lap.distance < planned.at * this.laps * this.world.track.length) return;
        this.nextFault[i] = (this.nextFault[i] ?? 0) + 1;
        entrant.fault = { kind: planned.kind, left: planned.duration };
        events.push({ type: 'fault', car: i, kind: planned.kind });
        return;
      }
      fault.left -= SIM_DT;
      const stopped = isLoose(car.surface) && Math.hypot(car.vx, car.vy) < 8;
      if (fault.kind === 'retirement' && (stopped || fault.left <= 0)) {
        Object.assign(car, { vx: 0, vy: 0, yawRate: 0, boostLeft: 0, slide: 0, braking: false });
        entrant.out = true;
        this.retired.unshift(i);
        events.push({ type: 'retired', car: i });
      } else if (fault.left <= 0) {
        entrant.fault = null;
      }
    });
  }

  private updateStandings(): void {
    const distance = (i: number): number => this.world.entrants[i]?.lap.distance ?? 0;
    const running = this.participants
      .map((_, i) => i)
      .filter((i) => this.finishTimes[i] === null && !this.world.entrants[i]?.out)
      .sort((a, b) => distance(b) - distance(a) || a - b);
    this.standings = [...this.finishers, ...running, ...this.retired];
  }

  private isOver(): boolean {
    if (this.finishers.length + this.retired.length === this.participants.length) return true;
    if (this.players.length === this.gone.size) return this.time > this.laps * RACE.maxLapTime;
    const { waiting } = this;
    return waiting !== null && (this.concluded || waiting >= RACE.finishWindow);
  }
}

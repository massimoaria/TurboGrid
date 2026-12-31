import type { RaceSetup } from '../ai/raceSetup';
import { DRIVERS, MAX_PLAYERS } from '../data/drivers';
import { IDLE, type Command } from '../sim/car';
import { outfit, type Championship, type Competitor, type HumanSetup, type Outfit } from '../sim/championship';
import type { Controller, Race, RaceEvent } from '../sim/race';
import { HOST, type Link, type LinkEvent } from './link';
import { readCommands, readGuestMessage, toBase64, writeState, type HostMessage, type RoomChampionship, type RoomRace, type RoomSeat, type Seat } from './messages';
import { writeSnapshot } from './snapshot';

/** A guest silent for this long lets go of the controls (s). */
const SILENCE = 0.5;
/** Steps of the simulation between two snapshots: 60 per second. */
const STEPS_PER_SNAPSHOT = 2;
/** Guests with nobody seated still take a connection. */
const MAX_GUESTS = 6;

interface Guest {
  name: string;
  seats: Seat[];
  /** Last commands of its players, and when they arrived (s). */
  commands: Command[];
  order: number;
  heardAt: number;
  /** In a championship: they are between two races, or in one. Their places are fixed. */
  inside: boolean;
  /** Between two races: they can start. */
  settled: boolean;
}

/** A player at some computer. */
interface Place {
  owner: number;
  index: number;
}

interface RunningRace {
  id: number;
  race: Race;
  /** From P1. Null for a player of the championship who is not here: the AI drives. */
  places: (Place | null)[];
  steps: number;
  over: boolean;
}

/** The computer that runs the race and decides everything. The others send their commands and are told the rest. */
export class HostSession {
  private readonly guests = new Map<number, Guest>();
  private own: Seat[] = [];
  private lastRoom = new Map<number, string>();
  private running: RunningRace | null = null;
  private raceCount = 0;
  /** Players of a running championship. */
  private roster: readonly HumanSetup[] | null = null;
  /** The championship between two races, and how its competitors were at the end of the last one. */
  private paddock: { championship: Championship; before: Competitor[] } | null = null;

  constructor(
    private readonly link: Link,
    private readonly build: string,
    private readonly on: {
      /** A guest wants to stop or to go on. */
      pause: (on: boolean, by: string) => void;
      /** A guest has gone, in the middle of a race. */
      left: (name: string) => void;
      /** A guest has been to the workshop. */
      shopped: () => void;
    },
    private readonly clock: () => number,
  ) {
    link.listen((event) => this.receive(event));
  }

  /** Players at the other computers. */
  get remoteSeats(): RoomSeat[] {
    return [...this.guests].flatMap(([owner, { seats }]) => seats.map((seat) => ({ ...seat, owner })));
  }

  nameOf(owner: number): string {
    return this.guests.get(owner)?.name ?? '';
  }

  /** Connected computers where nobody has taken a place yet, as long as there is one. */
  get undecided(): string[] {
    if (this.own.length + this.remoteSeats.length >= this.capacity) return [];
    return [...this.guests.values()].filter((g) => g.seats.length === 0).map((g) => g.name);
  }

  /** Everybody is ready, and there is somebody to race against at another computer. */
  get canStart(): boolean {
    const remote = this.remoteSeats;
    const all = [...this.own, ...remote];
    if (this.roster && !this.areDistinct(all)) return false;
    return this.own.length > 0 && remote.length > 0 && this.undecided.length === 0 && all.every((seat) => seat.ready);
  }

  /** Keeps the guests up to date with the garage. Call it as often as needed: only changes are sent. */
  update(own: readonly Seat[], race: RoomRace, championship: RoomChampionship | null = null): void {
    this.own = [...own];
    this.roster = championship?.roster ?? null;
    this.admit();
    const seats = [...this.own.map((seat): RoomSeat => ({ ...seat, owner: HOST })), ...this.remoteSeats];
    const names = seats.map(({ owner }) => (owner === HOST ? this.link.computerName : (this.guests.get(owner)?.name ?? '')));
    for (const id of this.guests.keys()) {
      const text = JSON.stringify({ type: 'room', you: id, seats, names, race, championship, racing: this.running !== null } satisfies HostMessage);
      if (this.lastRoom.get(id) === text) continue;
      this.lastRoom.set(id, text);
      this.link.send(id, text);
    }
  }

  /** The players of the next race, P1 first: those here, then the guests. Two never have the same colour. */
  get players(): RaceSetup['players'] {
    const { places, roster } = this;
    if (roster) {
      return roster.map((human, i) => {
        const place = places[i];
        return { ...human, aids: (place && this.seatOf(place)?.aids) ?? human.aids };
      });
    }
    const taken = new Set<number>();
    return places.flatMap((place) => {
      const seat = place && this.seatOf(place);
      if (!seat) return [];
      const { name, car, color, aids } = seat;
      const free = taken.has(color) ? DRIVERS.findIndex((_, i) => !taken.has(i)) : color;
      taken.add(free);
      return { name, car, color: free, aids };
    });
  }

  /** Commands of the players of the next race: `local` drives those here. */
  inputs(local: readonly Controller[]): Controller[] {
    return this.places.map((place): Controller => {
      if (!place) return () => IDLE;
      const { owner, index } = place;
      if (owner === HOST) return local[index] ?? (() => IDLE);
      return () => {
        const guest = this.guests.get(owner);
        return guest && this.clock() - guest.heardAt < SILENCE ? (guest.commands[index] ?? IDLE) : IDLE;
      };
    });
  }

  /** Places in the race of the players at one computer, in their order there. */
  placesOf(id: number, places = this.places): number[] {
    return places
      .flatMap((place, slot) => (place?.owner === id ? [{ slot, index: place.index }] : []))
      .sort((a, b) => a.index - b.index)
      .map(({ slot }) => slot);
  }

  /** Between two races of a championship: every guest gets it, goes to the workshop and says when to start. */
  openPaddock(championship: Championship): void {
    // The first time, everybody becomes the driver that they have just registered.
    if (!this.roster) {
      this.places.forEach((place, slot) => {
        const seat = place && this.seatOf(place);
        if (seat) seat.pick = slot;
      });
      this.roster = championship.competitors.flatMap(({ human }) => human ?? []);
    }
    this.running = null;
    this.paddock = { championship, before: structuredClone(championship.competitors) };
    for (const guest of this.guests.values()) Object.assign(guest, { inside: false, settled: false });
    this.admit();
  }

  /** Computers that are not ready for the next race. */
  get unsettled(): string[] {
    return [...this.guests.values()].filter((g) => g.inside && !g.settled).map((g) => g.name);
  }
  /** Computers that have come during the championship and are still in the garage. */
  get arriving(): string[] {
    return [...this.guests.values()].filter((g) => !g.inside).map((g) => g.name);
  }
  /** Drivers of the championship, from P1 = 0, whose player is not here. */
  get absent(): number[] {
    return this.roster ? this.places.flatMap((place, i) => (place ? [] : [i])) : [];
  }

  /** Tells the guests to prepare this race, then keeps them informed. */
  start(setup: RaceSetup, race: Race): void {
    const { places } = this;
    this.raceCount = (this.raceCount + 1) % 2 ** 16;
    this.running = { id: this.raceCount, race, places, steps: 0, over: false };
    places.forEach((place, slot) => {
      const car = race.players[slot];
      if (!place && car !== undefined) race.abandon(car);
    });
    for (const [id, guest] of this.guests) {
      Object.assign(guest, { commands: [], order: 0, heardAt: -Infinity });
      const mine = this.placesOf(id, places);
      if (mine.length === 0) continue;
      this.send(id, { type: 'race', id: this.raceCount, setup, mine });
    }
    this.sendState();
  }

  /** Call after each step of the simulation. */
  afterStep(events: readonly RaceEvent[]): void {
    const { running } = this;
    if (!running || running.over) return;
    if (events.length > 0) this.sendAll({ type: 'events', id: running.id, list: [...events].filter((e) => e.type !== 'over') });
    if (running.race.phase === 'over') {
      running.over = true;
      this.sendAll({ type: 'end', id: running.id, state: toBase64(writeSnapshot(running.race)) });
      return;
    }
    if (++running.steps % STEPS_PER_SNAPSHOT === 0) this.sendState();
  }

  setPaused(by: string | null): void {
    this.sendAll({ type: 'pause', by });
  }

  /** The guests go back to the garage. */
  backToGarage(): void {
    if (!this.running) return;
    this.running = null;
    for (const guest of this.guests.values()) guest.seats = guest.seats.map((seat) => ({ ...seat, ready: false }));
    for (const id of this.guests.keys()) this.send(id, { type: 'garage' });
  }

  close(): void {
    this.link.listen(() => undefined);
    this.link.leave();
  }

  private get capacity(): number {
    return this.roster?.length ?? MAX_PLAYERS;
  }

  private seatOf({ owner, index }: Place): Seat | undefined {
    return owner === HOST ? this.own[index] : this.guests.get(owner)?.seats[index];
  }

  /** Everybody has a driver of the championship, and nobody the same. */
  private areDistinct(seats: readonly Seat[]): boolean {
    const picks = seats.map(({ pick }) => pick);
    return picks.every((pick) => pick !== null && pick < this.capacity) && new Set(picks).size === picks.length;
  }

  /** Lets in the guests who are ready, if the drivers they have chosen are free. */
  private admit(): void {
    if (!this.paddock || this.running) return;
    const { championship } = this.paddock;
    for (const [id, guest] of this.guests) {
      if (guest.inside || guest.seats.length === 0 || !guest.seats.every((seat) => seat.ready)) continue;
      const present = [...this.guests.values()].filter((g) => g.inside).flatMap((g) => g.seats);
      if (!this.areDistinct([...this.own, ...present, ...guest.seats])) continue;
      Object.assign(guest, { inside: true, settled: false });
      this.send(id, { type: 'paddock', championship, mine: this.placesOf(id) });
    }
  }

  /** The guest says what it wants, the prices are paid here. */
  private onPaddock(guest: Guest, round: number, ready: boolean, outfits: readonly Outfit[]): void {
    if (!this.paddock || this.running || !guest.inside) return;
    const { championship, before } = this.paddock;
    if (round !== championship.results.length) return;
    guest.settled = ready;
    if (!championship.workshop) return;
    guest.seats.forEach(({ pick }, i) => {
      const [now, start, wanted] = [championship.competitors[pick ?? -1], before[pick ?? -1], outfits[i]];
      const after = start && wanted && outfit(start, wanted);
      if (!now || !after || JSON.stringify(now) === JSON.stringify(after)) return;
      Object.assign(now, after);
      this.on.shopped();
    });
  }

  private get places(): RunningRace['places'] {
    if (this.roster) {
      const seated = [
        ...this.own.map(({ pick }, index) => ({ owner: HOST, index, pick })),
        ...[...this.guests].flatMap(([owner, { inside, seats }]) => (inside ? seats.map(({ pick }, index) => ({ owner, index, pick })) : [])),
      ];
      return this.roster.map((_, i) => seated.find(({ pick }) => pick === i) ?? null);
    }
    return [
      ...this.own.map((_, index) => ({ owner: HOST, index })),
      // Who has just come in, and is still choosing, waits for the next one.
      ...[...this.guests].flatMap(([owner, { seats }]) => (seats.every((seat) => seat.ready) ? seats.map((_, index) => ({ owner, index })) : [])),
    ];
  }

  private send(id: number, message: HostMessage): void {
    this.link.send(id, JSON.stringify(message));
  }

  /** To the computers that are in the race. */
  private sendAll(message: HostMessage): void {
    const text = JSON.stringify(message);
    for (const id of this.audience) this.link.send(id, text);
  }

  private get audience(): number[] {
    return [...this.guests.keys()].filter((id) => this.isRacing(id));
  }

  private sendState(): void {
    if (!this.running) return;
    const bytes = writeState(this.running.id, writeSnapshot(this.running.race));
    for (const id of this.audience) this.link.sendFast(id, bytes);
  }

  private receive(event: LinkEvent): void {
    if (event.type === 'text') this.onText(event.peer, event.text);
    if (event.type === 'fast') this.onCommands(event.peer, event.data);
    if (event.type === 'close') this.onLeft(event.peer);
  }

  private onText(id: number, text: string): void {
    const message = readGuestMessage(text);
    const guest = this.guests.get(id);
    if (message?.type === 'hello' && !guest) {
      const why = message.build !== this.build ? 'version' : this.guests.size >= MAX_GUESTS ? 'full' : null;
      if (why) this.send(id, { type: 'refused', why });
      else this.guests.set(id, { name: message.name, seats: [], commands: [], order: 0, heardAt: -Infinity, inside: false, settled: false });
      return;
    }
    if (!guest) return;
    if (message?.type === 'seats' && !this.isRacing(id) && !guest.inside) {
      const others = this.own.length + this.remoteSeats.filter((seat) => seat.owner !== id).length;
      guest.seats = message.seats.slice(0, Math.max(0, this.capacity - others));
    }
    if (message?.type === 'paddock') this.onPaddock(guest, message.round, message.ready, message.outfits);
    if (message?.type === 'pause' && this.isRacing(id)) this.on.pause(message.on, guest.name);
  }

  /** The places of those who are racing are fixed. */
  private isRacing(id: number): boolean {
    return this.running?.places.some((place) => place?.owner === id) ?? false;
  }

  private onCommands(id: number, data: Uint8Array): void {
    const guest = this.guests.get(id);
    if (!guest || !this.running) return;
    const message = readCommands(data, guest.seats.length);
    if (!message || message.race !== this.running.id || message.order <= guest.order) return;
    Object.assign(guest, { commands: message.commands, order: message.order, heardAt: this.clock() });
  }

  private onLeft(id: number): void {
    const guest = this.guests.get(id);
    if (!guest) return;
    const { running } = this;
    running?.places.forEach((place, slot) => {
      const car = running.race.players[slot];
      if (place?.owner === id && car !== undefined) running.race.abandon(car);
    });
    const raced = this.isRacing(id);
    this.guests.delete(id);
    this.lastRoom.delete(id);
    if (raced) this.on.left(guest.name);
  }
}

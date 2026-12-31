import type { RaceSetup } from '../ai/raceSetup';
import type { Command } from '../sim/car';
import type { Championship, Outfit } from '../sim/championship';
import type { Race, RaceEvent } from '../sim/race';
import { HOST, type Link, type LinkEvent } from './link';
import { fromBase64, readHostMessage, readState, writeCommands, type GuestMessage, type HostMessage, type RoomChampionship, type RoomRace, type RoomSeat, type Seat } from './messages';
import { Replica } from './replica';

export type Goodbye = 'version' | 'full' | 'lost';

export interface Room {
  you: number;
  seats: RoomSeat[];
  /** Computer of each seat. */
  names: string[];
  race: RoomRace;
  championship: RoomChampionship | null;
  racing: boolean;
}

/** A computer that has joined the game of another one. */
export class GuestSession {
  /** Null until the host has answered. */
  room: Room | null = null;
  private lastSeats = '';
  private lastPaddock = '';
  private replica: Replica | null = null;
  private raceId = -1;
  private order = 0;
  /** What arrived before the race was ready to be shown. */
  private early: Uint8Array | null = null;

  constructor(
    private readonly link: Link,
    build: string,
    private readonly on: {
      room: (room: Room) => void;
      /** Prepare this race and give it to `show`. */
      race: (setup: RaceSetup, mine: readonly number[]) => void;
      events: (list: readonly RaceEvent[]) => void;
      /** Who asked for the pause, or null when the race goes on. */
      pause: (by: string | null) => void;
      garage: () => void;
      /** Between two races of a championship, or at its end. */
      paddock: (championship: Championship, mine: readonly number[]) => void;
      closed: (why: Goodbye) => void;
    },
    private readonly clock: () => number,
  ) {
    link.listen((event) => this.receive(event));
    this.send({ type: 'hello', build, name: link.computerName });
  }

  /** The seats of the players at the other computers. */
  get others(): RoomSeat[] {
    return this.room?.seats.filter((seat) => seat.owner !== this.room?.you) ?? [];
  }

  nameOf(owner: number): string {
    const { room } = this;
    return room?.names[room.seats.findIndex((seat) => seat.owner === owner)] ?? '';
  }

  /** Tells the host who is here. Call it as often as needed: only changes are sent. */
  update(own: readonly Seat[]): void {
    const text = JSON.stringify(own);
    if (!this.room || text === this.lastSeats) return;
    this.lastSeats = text;
    this.send({ type: 'seats', seats: [...own] });
  }

  /** Between two races, the state of the players here. Call it as often as needed: only changes are sent. */
  settle(round: number, ready: boolean, cars: readonly Outfit[]): void {
    const outfits = cars.map(({ upgrades, extraBoost }) => ({ upgrades, extraBoost }));
    const text = JSON.stringify([round, ready, outfits]);
    if (text === this.lastPaddock) return;
    this.lastPaddock = text;
    this.send({ type: 'paddock', round, ready, outfits });
  }

  /** From now on the race follows that of the host. */
  show(race: Race): void {
    this.replica = new Replica(race);
    if (this.early) this.replica.receive(this.early, this.clock());
    this.early = null;
  }

  /** Call every frame of a race, before drawing. */
  drive(commands: readonly Command[]): void {
    if (!this.replica) return;
    if (this.replica.race.phase !== 'over') this.link.sendFast(HOST, writeCommands(this.raceId, ++this.order, commands));
    this.replica.update(this.clock());
  }

  askPause(on: boolean): void {
    this.send({ type: 'pause', on });
  }

  close(): void {
    this.link.listen(() => undefined);
    this.link.leave();
  }

  private send(message: GuestMessage): void {
    this.link.send(HOST, JSON.stringify(message));
  }

  private receive(event: LinkEvent): void {
    if (event.type === 'close') this.on.closed('lost');
    if (event.type === 'fast') this.onState(event.data);
    if (event.type !== 'text') return;
    const message = readHostMessage(event.text);
    if (message) this.onMessage(message);
  }

  private onState(data: Uint8Array): void {
    const state = readState(data);
    if (!state || state.race !== this.raceId) return;
    if (this.replica) this.replica.receive(state.snapshot, this.clock());
    else this.early = state.snapshot;
  }

  private onMessage(message: HostMessage): void {
    switch (message.type) {
      case 'refused':
        this.on.closed(message.why);
        return;
      case 'room':
        this.room = message;
        this.on.room(message);
        return;
      case 'race':
        this.raceId = message.id;
        this.order = 0;
        this.replica = null;
        this.early = null;
        this.on.race(message.setup, message.mine);
        return;
      case 'events':
        if (message.id === this.raceId && this.replica) this.on.events(message.list);
        return;
      case 'end': {
        const state = fromBase64(message.state);
        if (message.id === this.raceId && state && this.replica?.finish(state)) this.on.events([{ type: 'over' }]);
        return;
      }
      case 'pause':
        this.replica?.freeze(message.by !== null);
        this.on.pause(message.by);
        return;
      case 'garage':
        this.replica = null;
        this.raceId = -1;
        // The host has made everybody not ready: tell it again when they are.
        this.lastSeats = '';
        this.on.garage();
        return;
      case 'paddock':
        this.replica = null;
        this.raceId = -1;
        this.lastPaddock = '';
        this.on.paddock(message.championship, message.mine);
    }
  }
}

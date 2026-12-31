import { CAR_IDS } from '../data/cars';
import { DRIVERS, MAX_PLAYERS } from '../data/drivers';
import { addToName, NAME_LETTERS, removeLast } from './playerName';
import type { PlayerSetup, Settings } from '../storage/settings';

/** What a player drives with: one of the two key sets or a controller. */
export type DeviceId = 'wasd' | 'arrows' | `pad${number}`;
export type MenuAction = 'confirm' | 'back' | 'up' | 'down' | 'left' | 'right';

/** What each player can change in the garage, from top to bottom. */
export const GARAGE_ROWS = ['name', 'car', 'color', 'aids'] as const;
/** Who joins starts from the car: writing a name is optional. */
const FIRST_ROW = 1;
const AIDS_ROW = GARAGE_ROWS.indexOf('aids');

export interface LobbyPlayer {
  device: DeviceId;
  ready: boolean;
  /** Selected row, an index of `GARAGE_ROWS`. */
  row: number;
  /** The player is writing their name. */
  writing: boolean;
  /** Which player of `Lobby.roster` they are. */
  pick: number | null;
}

export const isKeyboard = (device: DeviceId): boolean => !device.startsWith('pad');

export function nextOf<T>(choices: readonly T[], current: T, step = 1): T {
  const { length } = choices;
  return choices[(choices.indexOf(current) + step + length) % length] as T;
}

/** The garage: who plays, with what device and which car. */
export class Lobby {
  readonly players: LobbyPlayer[] = [];
  /** Players of a running championship: that many, with their own cars. They only choose device and aids. */
  locked: number | null = null;
  /** Players at other computers, in a race over the network: they take places and colours too. */
  elsewhere: readonly { color: number; pick: number | null }[] = [];
  /** Players of a championship that goes on over the network: who comes in chooses which one they are. */
  roster: readonly PlayerSetup[] | null = null;

  constructor(private readonly settings: Pick<Settings, 'players'>) {}

  /**
   * A key typed while a keyboard player writes their name: all the keys are theirs until they
   * finish. Returns false when nobody is writing.
   */
  type(key: string): boolean {
    const slot = this.players.findIndex((p) => p.writing && isKeyboard(p.device));
    if (slot < 0) return false;
    const setup = this.settings.players[slot] as PlayerSetup;
    if (key === 'Enter' || key === 'Escape' || key === 'Tab') this.stopWriting(slot);
    else setup.name = key === 'Backspace' ? removeLast(setup.name) : addToName(setup.name, key);
    return true;
  }

  /** Handles one press on one device. `go` when everybody is ready, `leave` to go back a screen. */
  press(device: DeviceId, action: MenuAction): 'go' | 'leave' | null {
    const { players } = this;
    const slot = players.findIndex((p) => p.device === device);
    const player = players[slot];
    if (!player) {
      if (action === 'back') {
        players.forEach((_, i) => this.stopWriting(i));
        return 'leave';
      }
      if (action === 'confirm' && players.length < (this.locked ?? this.room)) {
        players.push({ device, ready: false, row: this.firstRow, writing: false, pick: null });
        this.givePick(players.length - 1);
      }
      return null;
    }
    if (player.writing) this.write(slot, action);
    else if (action === 'confirm' && !player.ready && !this.roster && GARAGE_ROWS[player.row] === 'name') player.writing = true;
    else if (action === 'confirm') player.ready = true;
    else if (action === 'back') {
      if (player.ready) player.ready = false;
      else players.splice(slot, 1);
    } else if (!player.ready) {
      if (this.locked !== null) this.change(slot, AIDS_ROW, 1);
      else if (this.roster && (action === 'up' || action === 'down')) player.row = player.row === 0 ? AIDS_ROW : 0;
      else if (this.roster && player.row === 0) {
        // From one free driver to the next, in both directions.
        const choices = this.freePicks(slot);
        if (choices.length > 0) player.pick = nextOf(choices, player.pick ?? 0, action === 'right' ? 1 : -1);
      }
      else if (action === 'up' || action === 'down') {
        player.row = (player.row + (action === 'down' ? 1 : -1) + GARAGE_ROWS.length) % GARAGE_ROWS.length;
      } else this.change(slot, player.row, action === 'right' ? 1 : -1);
    }
    return players.length > 0 && players.length === (this.locked ?? players.length) && players.every((p) => p.ready) ? 'go' : null;
  }

  /** Opens the garage again: same players, to be confirmed. `locked` is set by a running championship. */
  reopen(locked: number | null = null): void {
    this.locked = locked;
    if (locked !== null) this.players.splice(locked);
    for (const player of this.players) Object.assign(player, { ready: false, writing: false, row: this.firstRow });
  }

  private get firstRow(): number {
    return this.locked !== null ? AIDS_ROW : this.roster ? 0 : FIRST_ROW;
  }
  /** Places for the players here. */
  private get room(): number {
    return Math.max(0, (this.roster?.length ?? MAX_PLAYERS) - this.elsewhere.length);
  }

  /** Leaves the places that others took first, with their colours or their drivers: those of `first`. */
  makeRoom(first: readonly { color: number; pick: number | null }[]): void {
    this.players.splice(this.room);
    if (this.roster) {
      const { length } = this.roster;
      this.players.forEach((player, slot) => {
        if (player.pick !== null && player.pick < length && first.every(({ pick }) => pick !== player.pick)) return;
        this.givePick(slot);
        // Somebody else, now: they have to confirm it.
        player.ready = false;
      });
      return;
    }
    const reserved = first.map(({ color }) => color);
    this.players.forEach((_, slot) => {
      const setup = this.settings.players[slot] as PlayerSetup;
      if (reserved.includes(setup.color)) setup.color = nextOf(this.freeColors(slot), setup.color);
    });
  }

  /** The driver that looks most like this player, or the first one free. */
  private givePick(slot: number): void {
    const { roster } = this;
    const player = this.players[slot];
    const setup = this.settings.players[slot];
    if (!roster || !player || !setup) return;
    const free = this.freePicks(slot, false);
    const same = (i: number): boolean => roster[i]?.name === setup.name;
    player.pick = free.find((i) => same(i) && roster[i]?.color === setup.color) ?? free.find((i) => same(i) && setup.name !== '') ?? free[0] ?? null;
  }

  /** Drivers that nobody else has chosen. `own`: the present one too. */
  private freePicks(slot: number, own = true): number[] {
    const others = [...this.players.filter((_, i) => i !== slot), ...this.elsewhere].map(({ pick }) => pick);
    return (this.roster ?? []).map((_, i) => i).filter((i) => !others.includes(i) && (own || i !== this.players[slot]?.pick));
  }

  /** Drops players whose controller is no longer there. */
  keepConnected(isConnected: (device: DeviceId) => boolean): void {
    for (let i = this.players.length - 1; i >= 0; i--) {
      if (!isConnected((this.players[i] as LobbyPlayer).device)) this.players.splice(i, 1);
    }
  }

  /** Writing with a controller: up and down change the last letter, right adds one, left deletes. */
  private write(slot: number, action: MenuAction): void {
    const setup = this.settings.players[slot] as PlayerSetup;
    const last = [...setup.name].at(-1);
    if (action === 'confirm' || action === 'back') this.stopWriting(slot);
    else if (action === 'left') setup.name = removeLast(setup.name);
    else if (action === 'right' || last === undefined) setup.name = addToName(setup.name, 'A');
    else {
      const start = removeLast(setup.name);
      const letters = start === '' ? NAME_LETTERS.filter((l) => l !== ' ') : NAME_LETTERS;
      setup.name = addToName(start, nextOf(letters, last, action === 'up' ? 1 : -1));
    }
  }

  private stopWriting(slot: number): void {
    const player = this.players[slot] as LobbyPlayer;
    if (!player.writing) return;
    player.writing = false;
    player.row = FIRST_ROW;
    const setup = this.settings.players[slot] as PlayerSetup;
    setup.name = setup.name.trim();
  }

  private change(slot: number, row: number, step: number): void {
    const setup = this.settings.players[slot] as PlayerSetup;
    const key = GARAGE_ROWS[row];
    if (key === 'car') setup.car = nextOf(CAR_IDS, setup.car, step);
    if (key === 'aids') setup.aids = !setup.aids;
    if (key === 'color') {
      setup.color = nextOf(this.freeColors(slot), setup.color, step);
    }
  }

  /** Colours of the other places are skipped, even if free: whoever joins later finds their own. */
  private freeColors(slot: number): number[] {
    const others = [...this.settings.players.filter((_, i) => i !== slot), ...this.elsewhere].map((p) => p.color);
    return DRIVERS.map((_, i) => i).filter((i) => !others.includes(i));
  }
}

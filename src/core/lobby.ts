import { DIFFICULTY_IDS } from '../data/difficulty';
import { PLAYER_LIVERIES } from '../data/drivers';
import { LAP_CHOICES } from '../data/race';
import type { Settings } from '../storage/settings';

/** What a player drives with: one of the two key sets or a controller. */
export type DeviceId = 'wasd' | 'arrows' | `pad${number}`;
export type MenuAction = 'confirm' | 'back' | 'up' | 'down' | 'left' | 'right' | 'laps';

export interface LobbyPlayer {
  device: DeviceId;
  ready: boolean;
}

export const isKeyboard = (device: DeviceId): boolean => !device.startsWith('pad');

export function nextOf<T>(choices: readonly T[], current: T, step = 1): T {
  const { length } = choices;
  return choices[(choices.indexOf(current) + step + length) % length] as T;
}

/** Who plays, with what, and the choices for the next race. */
export class Lobby {
  readonly players: LobbyPlayer[] = [];

  constructor(private readonly settings: Settings) {}

  /** Handles one press on one device. Returns true when everybody is ready to race. */
  press(device: DeviceId, action: MenuAction): boolean {
    const { settings, players } = this;
    const slot = players.findIndex((p) => p.device === device);
    const player = players[slot];
    if (action === 'up' || action === 'down') {
      const index = DIFFICULTY_IDS.indexOf(settings.difficulty) + (action === 'up' ? 1 : -1);
      settings.difficulty = DIFFICULTY_IDS[index] ?? settings.difficulty;
    } else if (action === 'laps') {
      settings.laps = nextOf(LAP_CHOICES, settings.laps);
    } else if (action === 'confirm') {
      if (player) player.ready = true;
      else if (players.length < PLAYER_LIVERIES.length) players.push({ device, ready: false });
    } else if (player && action === 'back') {
      if (player.ready) player.ready = false;
      else players.splice(slot, 1);
    } else if (player && !player.ready) {
      settings.aids[slot] = !settings.aids[slot];
    }
    return players.length > 0 && players.every((p) => p.ready);
  }

  /** Esc is shared by the two key sets: it takes back the last keyboard player's choice. */
  keyboardBack(): void {
    const last = this.players.findLast((p) => isKeyboard(p.device));
    if (last) this.press(last.device, 'back');
  }

  /** Back from a race: same players, to be confirmed again. */
  reopen(): void {
    for (const player of this.players) player.ready = false;
  }

  /** Drops players whose controller is no longer there. */
  keepConnected(isConnected: (device: DeviceId) => boolean): void {
    for (let i = this.players.length - 1; i >= 0; i--) {
      if (!isConnected((this.players[i] as LobbyPlayer).device)) this.players.splice(i, 1);
    }
  }
}

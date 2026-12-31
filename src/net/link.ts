/** The host, for those who have joined it. Guests are numbered from 1. */
export const HOST = 0;

/** What a game says about itself to those who look for one. */
export interface RoomInfo {
  /** Name of the computer. */
  name: string;
  build: string;
  players: number;
}

export type LinkEvent =
  | { type: 'open'; peer: number }
  | { type: 'text'; peer: number; text: string }
  | { type: 'fast'; peer: number; data: Uint8Array }
  | { type: 'close'; peer: number }
  | { type: 'found'; address: string; info: unknown };

/** Connection between computers, made by the desktop app. A browser page has none. */
export interface Link {
  /** Opens a game to the others. Gives the addresses of this computer. Fails if the port is taken. */
  host(info: RoomInfo): Promise<string[]>;
  /** Changes what is said to those who look for a game. */
  describe(info: RoomInfo): void;
  /** Fails if nobody answers. */
  join(address: string): Promise<void>;
  /** Closes everything. */
  leave(): void;
  /** Asks the network who is hosting: the answers arrive as `found`. */
  search(): void;
  /** Arrives for sure and in order. */
  send(peer: number, text: string): void;
  /** Arrives at once or not at all. */
  sendFast(peer: number, data: Uint8Array): void;
  /** Only one listener: the last one. */
  listen(listener: (event: LinkEvent) => void): void;
  computerName: string;
}

declare global {
  interface Window {
    turboGridLan?: Link;
  }
}

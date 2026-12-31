import type { LinkEvent, RoomInfo } from '../src/net/link';

export const PORT: number;
export function computerName(): string;
export function createLan(
  emit: (event: LinkEvent) => void,
  port?: number,
): {
  host(info: RoomInfo): Promise<string[]>;
  join(address: string): Promise<void>;
  leave(): void;
  search(): Promise<void>;
  describe(info: RoomInfo): void;
  send(peer: number, text: string): void;
  sendFast(peer: number, data: Uint8Array): void;
};

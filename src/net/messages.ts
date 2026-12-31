import type { GridPlace } from '../ai/field';
import type { RaceSetup } from '../ai/raceSetup';
import { readName } from '../core/playerName';
import { CAR_IDS, CARS } from '../data/cars';
import { UPGRADE_IDS, WORKSHOP } from '../data/championship';
import { DIFFICULTY_IDS, type DifficultyId } from '../data/difficulty';
import { DRIVERS, MAX_PLAYERS } from '../data/drivers';
import { CAR_COUNT, LAP_CHOICES, START } from '../data/race';
import { TRACKS } from '../data/tracks';
import { WEATHER_IDS, type WeatherId } from '../data/weather';
import type { Command } from '../sim/car';
import { ROUNDS, type Championship, type HumanSetup, type Outfit } from '../sim/championship';
import { clamp } from '../sim/math';
import type { RaceEvent } from '../sim/race';
import { readChampionship, readOutfit } from '../storage/saves';
import { ByteReader, ByteWriter } from './bytes';

/** One player in the shared garage. */
export interface Seat extends HumanSetup {
  ready: boolean;
  /** Which driver of a running championship they are, from P1 = 0. */
  pick: number | null;
}
export interface RoomSeat extends Seat {
  /** Computer: 0 is the host. */
  owner: number;
}
/** What the host has chosen. */
export type RoomRace = Pick<RaceSetup, 'track' | 'weather' | 'difficulty' | 'laps'>;

/** Set when the room is for a championship. */
export interface RoomChampionship {
  /** The next race, from 1. */
  round: number;
  /** Players of a championship that has already begun: who comes in is one of them. */
  roster: HumanSetup[] | null;
}

export type GuestMessage =
  | { type: 'hello'; build: string; name: string }
  | { type: 'seats'; seats: Seat[] }
  | { type: 'pause'; on: boolean }
  /** Between two races: what its players have bought, and whether they can start. `round` is how many races have been run. */
  | { type: 'paddock'; round: number; ready: boolean; outfits: Outfit[] };

export type HostMessage =
  | { type: 'refused'; why: 'version' | 'full' }
  /** `you` is the number of the computer that receives it. */
  | { type: 'room'; you: number; seats: RoomSeat[]; names: string[]; race: RoomRace; championship: RoomChampionship | null; racing: boolean }
  /** `mine`: places, from P1 = 0, of the players at the computer that receives it. */
  | { type: 'race'; id: number; setup: RaceSetup; mine: number[] }
  | { type: 'events'; id: number; list: RaceEvent[] }
  /** Complete final state, in base 64. */
  | { type: 'end'; id: number; state: string }
  /** Who asked for the pause, or null when the race goes on. */
  | { type: 'pause'; by: string | null }
  | { type: 'garage' }
  /** Between two races, or at the end. `mine`: competitors at the computer that receives it. */
  | { type: 'paddock'; championship: Championship; mine: number[] };

/** Longest name of a computer. */
const COMPUTER_NAME = 30;

type Fields = Record<string, unknown>;
const isFields = (value: unknown): value is Fields => typeof value === 'object' && value !== null && !Array.isArray(value);
const oneOf = <T>(choices: readonly T[], value: unknown): value is T => choices.includes(value as T);
const isWhole = (value: unknown, below: number): value is number => Number.isInteger(value) && (value as number) >= 0 && (value as number) < below;
const isFraction = (value: unknown, max: number): value is number => typeof value === 'number' && value >= 0 && value <= max;

export function readComputerName(value: unknown): string {
  // Control characters and anything that is not plain text are dropped.
  return typeof value === 'string' ? [...value.replace(/[^\p{L}\p{N}\p{P} ]/gu, '')].slice(0, COMPUTER_NAME).join('').trim() : '';
}

function readHuman(value: unknown): HumanSetup | null {
  if (!isFields(value)) return null;
  const { car, color, aids } = value;
  if (!oneOf(CAR_IDS, car) || !isWhole(color, DRIVERS.length) || typeof aids !== 'boolean') return null;
  return { name: readName(value.name), car, color, aids };
}

function readSeat(value: unknown): Seat | null {
  const human = readHuman(value);
  const { ready, pick } = (human ? value : {}) as Fields;
  return human && { ...human, ready: ready === true, pick: isWhole(pick, MAX_PLAYERS) ? pick : null };
}

/** All of them, or null if one is not valid. */
function readAll<T>(value: unknown, most: number, read: (item: unknown) => T | null): T[] | null {
  if (!Array.isArray(value) || value.length > most) return null;
  const items = value.map(read);
  return items.includes(null) ? null : (items as T[]);
}

const TRACK_IDS = TRACKS.map((track) => track.id);

function readRace(value: unknown): RoomRace | null {
  if (!isFields(value)) return null;
  const { track, weather, difficulty, laps } = value;
  if (!oneOf(TRACK_IDS, track) || !oneOf<WeatherId>(WEATHER_IDS, weather) || !oneOf<DifficultyId>(DIFFICULTY_IDS, difficulty) || !oneOf(LAP_CHOICES, laps)) return null;
  return { track, weather, difficulty, laps };
}

function readChampionshipRoom(value: unknown): RoomChampionship | null {
  if (!isFields(value) || !isWhole(value.round, ROUNDS + 1)) return null;
  return { round: value.round, roster: readAll(value.roster, MAX_PLAYERS, readHuman) };
}

/** The best that the workshop can do. */
const MOST_POINTS = 10 + WORKSHOP.prices.length * WORKSHOP.pointsPerLevel;

function readGridPlace(value: unknown): GridPlace | null {
  if (!isFields(value) || !isFields(value.stats)) return null;
  const { driver, player, model, talent } = value;
  const { extraBoost } = value.stats;
  if (!isWhole(driver, DRIVERS.length) || !(player === null || isWhole(player, MAX_PLAYERS)) || !oneOf(CAR_IDS, model) || !isFraction(talent, 1)) return null;
  if (!isWhole(extraBoost, WORKSHOP.maxBoost + 1)) return null;
  const stats = { ...CARS[model], extraBoost };
  for (const id of UPGRADE_IDS) {
    const points = value.stats[id];
    if (!isFraction(points, MOST_POINTS)) return null;
    Object.assign(stats, { [id]: points });
  }
  return { driver, player, model, stats, talent };
}

/** Every car, and each player once. */
function readGrid(value: unknown, players: number): GridPlace[] | null {
  const grid = readAll(value, CAR_COUNT, readGridPlace);
  if (grid?.length !== CAR_COUNT || new Set(grid.map(({ driver }) => driver)).size !== CAR_COUNT) return null;
  const seated = grid.flatMap(({ player }) => player ?? []).sort();
  return seated.length === players && seated.every((player, i) => player === i) ? grid : null;
}

function readSetup(value: unknown): RaceSetup | null {
  const race = readRace(value);
  if (!race || !isFields(value)) return null;
  const { seed, extraHold } = value;
  const players = readAll(value.players, MAX_PLAYERS, readHuman);
  if (!players?.length || !isWhole(seed, 2 ** 31) || !isFraction(extraHold, START.extraHold)) return null;
  if (value.grid === undefined) return { ...race, seed, extraHold, players };
  const grid = readGrid(value.grid, players.length);
  return grid && { ...race, seed, extraHold, players, grid };
}

const EVENTS: readonly RaceEvent['type'][] = ['go', 'over', 'boost', 'lap', 'collision', 'reset', 'jumpStart', 'finish', 'fault', 'retired'];

function readEvent(value: unknown): RaceEvent | null {
  if (!isFields(value) || !oneOf(EVENTS, value.type)) return null;
  const { type, car, other, impact, time, best, kind } = value;
  if (type === 'go' || type === 'over') return { type };
  if (!isWhole(car, CAR_COUNT)) return null;
  if (type === 'lap') return typeof time === 'number' ? { type, car, time, best: best === true } : null;
  if (type === 'collision') {
    if (typeof impact !== 'number' || !(other === null || isWhole(other, CAR_COUNT))) return null;
    return { type, car, other, impact };
  }
  if (type === 'fault') return kind === 'powerLoss' || kind === 'retirement' ? { type, car, kind } : null;
  return { type, car };
}

function parse(text: string): Fields | null {
  try {
    const value: unknown = JSON.parse(text);
    return isFields(value) ? value : null;
  } catch {
    return null;
  }
}

/** Reads a message from a guest. Null for anything unexpected. */
export function readGuestMessage(text: string): GuestMessage | null {
  const from = parse(text);
  if (from?.type === 'hello' && typeof from.build === 'string') return { type: 'hello', build: from.build, name: readComputerName(from.name) };
  if (from?.type === 'pause') return { type: 'pause', on: from.on === true };
  if (from?.type === 'paddock') {
    const outfits = readAll(from.outfits, MAX_PLAYERS, readOutfit);
    return outfits && isWhole(from.round, ROUNDS) ? { type: 'paddock', round: from.round, ready: from.ready === true, outfits } : null;
  }
  if (from?.type === 'seats') {
    const seats = readAll(from.seats, MAX_PLAYERS, readSeat);
    return seats && { type: 'seats', seats };
  }
  return null;
}

/** Reads a message from the host. Null for anything unexpected. */
export function readHostMessage(text: string): HostMessage | null {
  const from = parse(text);
  if (!from) return null;
  const { type, id } = from;
  if (type === 'garage') return { type };
  if (type === 'refused') return { type, why: from.why === 'full' ? 'full' : 'version' };
  if (type === 'pause') return { type, by: typeof from.by === 'string' ? readComputerName(from.by) : null };
  if (type === 'room') {
    const seats = readAll(from.seats, MAX_PLAYERS, (item): RoomSeat | null => {
      const seat = readSeat(item);
      const { owner } = isFields(item) ? item : {};
      return seat && isWhole(owner, 2 ** 31) ? { ...seat, owner } : null;
    });
    const names = readAll(from.names, MAX_PLAYERS, readComputerName);
    const race = readRace(from.race);
    return seats && names && race && isWhole(from.you, 2 ** 31) ? { type, you: from.you, seats, names, race, championship: readChampionshipRoom(from.championship), racing: from.racing === true } : null;
  }
  if (type === 'paddock') {
    const championship = readChampionship(from.championship);
    const mine = readAll(from.mine, MAX_PLAYERS, (i) => (isWhole(i, MAX_PLAYERS) && championship?.competitors[i]?.human ? i : null));
    return championship && mine ? { type, championship, mine } : null;
  }
  if (!isWhole(id, 2 ** 16)) return null;
  if (type === 'race') {
    const setup = readSetup(from.setup);
    const mine = readAll(from.mine, MAX_PLAYERS, (slot) => (isWhole(slot, setup?.players.length ?? 0) ? slot : null));
    return setup && mine ? { type, id, setup, mine } : null;
  }
  if (type === 'events') {
    const list = readAll(from.list, 200, readEvent);
    return list && { type, id, list };
  }
  if (type === 'end') return typeof from.state === 'string' ? { type, id, state: from.state } : null;
  return null;
}

/** Commands of the players at one computer. `order` grows with every message. */
export function writeCommands(race: number, order: number, commands: readonly Command[]): Uint8Array<ArrayBuffer> {
  const out = new ByteWriter(6 + commands.length * 13);
  out.u16(race);
  out.u32(order);
  for (const { throttle, brake, steer, boost } of commands) {
    for (const value of [throttle, brake, steer]) out.f32(value);
    out.u8(boost ? 1 : 0);
  }
  return out.bytes;
}

export function readCommands(bytes: Uint8Array, players: number): { race: number; order: number; commands: Command[] } | null {
  try {
    const from = new ByteReader(bytes);
    const [race, order] = [from.u16(), from.u32()];
    const commands = Array.from({ length: players }, (): Command => {
      const [throttle, brake, steer] = [from.f32(), from.f32(), from.f32()];
      return { throttle: clamp(throttle, 0, 1), brake: clamp(brake, 0, 1), steer: clamp(steer, -1, 1), boost: from.u8() === 1 };
    });
    const sound = commands.every((c) => [c.throttle, c.brake, c.steer].every(Number.isFinite));
    return sound && from.isAtEnd ? { race, order, commands } : null;
  } catch {
    return null;
  }
}

/** State of a race, preceded by the number of the race. */
export function writeState(race: number, snapshot: Uint8Array): Uint8Array<ArrayBuffer> {
  const bytes = new Uint8Array(2 + snapshot.length);
  new DataView(bytes.buffer).setUint16(0, race);
  bytes.set(snapshot, 2);
  return bytes;
}

export function readState(bytes: Uint8Array): { race: number; snapshot: Uint8Array } | null {
  if (bytes.length < 2) return null;
  return { race: new DataView(bytes.buffer, bytes.byteOffset).getUint16(0), snapshot: bytes.subarray(2) };
}

export const toBase64 = (bytes: Uint8Array): string => btoa(String.fromCharCode(...bytes));

export function fromBase64(text: string): Uint8Array | null {
  try {
    return Uint8Array.from(atob(text), (c) => c.charCodeAt(0));
  } catch {
    return null;
  }
}

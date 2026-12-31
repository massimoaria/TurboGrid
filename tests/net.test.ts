import { afterEach, describe, expect, it } from 'vitest';
import { createLan } from '../desktop/lan';
import { createRace, type RaceSetup } from '../src/ai/raceSetup';
import { buildRacingLines } from '../src/ai/racingLine';
import { createRng } from '../src/core/rng';
import { SUN_OVAL } from '../src/data/tracks/sunOval';
import { GuestSession, type Room } from '../src/net/guest';
import { HostSession } from '../src/net/host';
import { HOST, type Link, type LinkEvent } from '../src/net/link';
import { readCommands, readGuestMessage, readHostMessage, writeCommands, type RoomRace, type Seat } from '../src/net/messages';
import { Replica } from '../src/net/replica';
import { readSnapshot, writeSnapshot } from '../src/net/snapshot';
import { IDLE, type Command } from '../src/sim/car';
import type { Race, RaceEvent } from '../src/sim/race';
import { buildTrack } from '../src/sim/track';
import { autopilot } from './autopilot';

const track = buildTrack(SUN_OVAL);
const lines = buildRacingLines(track);
const seat = (name: string, color: number, ready = true): Seat => ({ name, car: 'lince', color, aids: false, ready });
const ROOM: RoomRace = { track: 'sunOval', weather: 'heavyRain', difficulty: 'advanced', laps: 5 };
const setupOf = (players: RaceSetup['players']): RaceSetup => ({ ...ROOM, seed: 7, extraHold: 0.3, players });
const drive = (race: Race, i: number): Command => autopilot(race.world, i);

/** A network with a delay (s) and lost quick messages. Time only goes on with `run`. */
class FakeNetwork {
  now = 0;
  private readonly rng = createRng(5);
  private queue: { at: number; deliver: () => void }[] = [];
  private readonly listeners = new Map<number, (event: LinkEvent) => void>();

  constructor(private readonly delay = 0, private readonly loss = 0, private readonly jitter = 0) {}

  /** The end of the line of one computer; `id` 0 is the host. */
  link(id: number): Link {
    const target = (peer: number): number => (id === HOST ? peer : HOST);
    const post = (peer: number, event: LinkEvent, extra = 0): void => {
      this.queue.push({ at: this.now + this.delay + extra, deliver: () => this.listeners.get(target(peer))?.(event) });
    };
    return {
      computerName: `PC${id}`,
      host: () => Promise.resolve([]),
      join: () => Promise.resolve(),
      describe: () => undefined,
      search: () => undefined,
      leave: () => post(HOST, { type: 'close', peer: id }),
      listen: (listener) => this.listeners.set(id, listener),
      send: (peer, text) => post(peer, { type: 'text', peer: id, text }),
      sendFast: (peer, data) => {
        if (this.rng() >= this.loss) post(peer, { type: 'fast', peer: id, data: data.slice() }, this.rng() * this.jitter);
      },
    };
  }

  run(seconds: number): void {
    const end = this.now + seconds;
    const due = this.queue.filter((m) => m.at <= end).sort((a, b) => a.at - b.at);
    this.queue = this.queue.filter((m) => m.at > end);
    for (const { at, deliver } of due) {
      this.now = Math.max(this.now, at);
      deliver();
    }
    this.now = end;
  }
}

/** One host and one guest in the garage, both ready. */
function meet(network: FakeNetwork, build = 'x') {
  const seen: { room: Room | null; race: Race | null; events: RaceEvent[]; paused: string | null; closed: string | null; left: string | null; asked: boolean | null } = {
    room: null, race: null, events: [], paused: null, closed: null, left: null, asked: null,
  };
  const clock = (): number => network.now;
  const host = new HostSession(network.link(0), 'x', { pause: (on) => (seen.asked = on), left: (name) => (seen.left = name) }, clock);
  const guest: GuestSession = new GuestSession(network.link(1), build, {
    room: (room) => (seen.room = room),
    race: (setup, mine) => {
      const { race } = createRace(setup, track, lines, setup.players.map(() => () => IDLE));
      race.here = mine.map((slot) => race.players[slot] as number);
      seen.race = race;
      guest.show(race);
    },
    events: (list) => seen.events.push(...list),
    pause: (by) => (seen.paused = by),
    garage: () => (seen.race = null),
    closed: (why) => (seen.closed = why),
  }, clock);
  const talk = (seats: Seat[] = [seat('BEA', 1)], own: Seat[] = [seat('ADA', 0)]): void => {
    for (let i = 0; i < 6; i++) {
      host.update(own, ROOM);
      guest.update(seats);
      network.run(0.1);
    }
  };
  const start = (): Race => {
    const setup = setupOf(host.players);
    const { race } = createRace(setup, track, lines, host.inputs([drive]));
    host.start(setup, race);
    return race;
  };
  return { seen, host, guest, talk, start };
}

describe('race over the network', () => {
  it.each([
    ['cable', 0.001, 0, 0, 3],
    ['bad wireless', 0.03, 0.02, 0.01, 22],
  ])('is the same at the end and close all the time: %s', (_, delay, loss, jitter, tolerance) => {
    const network = new FakeNetwork(delay, loss, jitter);
    const { seen, host, guest, talk, start } = meet(network);
    talk();
    expect(host.canStart).toBe(true);
    const race = start();
    const gaps: number[] = [];
    for (let frame = 0; frame < 60 * 200 && !seen.events.some((e) => e.type === 'over'); frame++) {
      for (let i = 0; i < 2; i++) {
        network.run(1 / 120);
        host.afterStep(race.step());
      }
      const copy = seen.race;
      if (!copy) continue;
      guest.drive([drive(copy, copy.here[0]!)]);
      if (race.time < 1 || race.phase !== 'racing') continue;
      copy.world.entrants.forEach(({ car }, i) => {
        const real = race.world.entrants[i]!.car;
        gaps.push(Math.hypot(car.x - real.x, car.y - real.y));
      });
    }
    const copy = seen.race!;
    gaps.sort((a, b) => a - b);
    const worst = gaps[Math.floor(gaps.length * 0.99)]!;
    // What the guest sees is late at most by the journey of a message.
    expect(worst).toBeLessThan(tolerance);
    expect(copy.phase).toBe('over');
    expect(copy.standings).toEqual(race.standings);
    expect(copy.finishTimes).toEqual(race.finishTimes);
    expect(copy.world.entrants.map((e) => e.lap.best)).toEqual(race.world.entrants.map((e) => e.lap.best));
    // The guest really drove, from there.
    expect(race.finishTimes[race.players[1]!]).not.toBeNull();
    expect(seen.events.filter((e) => e.type === 'finish')).toHaveLength(race.finishTimes.filter((t) => t !== null).length);
  });

  it('goes on without a guest who disappears', () => {
    const network = new FakeNetwork(0.002);
    const { seen, host, guest, talk, start } = meet(network);
    talk();
    const race = start();
    const [mine, theirs] = race.players as [number, number];
    for (let i = 0; i < 120 * 8; i++) {
      host.afterStep(race.step());
      network.run(1 / 120);
      if (i === 120 * 5) guest.close();
    }
    expect(seen.left).toBe('PC1');
    const before = race.world.entrants[theirs]!.lap.distance;
    for (let i = 0; i < 120 * 5; i++) host.afterStep(race.step());
    expect(race.world.entrants[theirs]!.lap.distance).toBeGreaterThan(before + 500);
    while (race.finishTimes[mine] === null) race.step();
    race.step();
    expect(race.waiting).not.toBeNull();
  });

  it('lets go of the controls of a guest who has been silent', () => {
    const network = new FakeNetwork(0.002);
    const { guest, host, talk, start } = meet(network);
    talk();
    start();
    network.run(0.1);
    const [, remote] = host.inputs([drive]);
    guest.drive([{ throttle: 1, brake: 0, steer: 0.5, boost: false }]);
    network.run(0.05);
    expect(remote!({} as Race, 0).throttle).toBe(1);
    network.run(0.6);
    expect(remote!({} as Race, 0)).toEqual(IDLE);
  });
});

describe('shared garage', () => {
  it('has four places in all, different colours, and starts only when everybody is ready', () => {
    const network = new FakeNetwork(0.01);
    const { seen, host, talk } = meet(network);
    talk([seat('B', 0), seat('C', 1, false), seat('D', 2), seat('E', 3)]);
    expect(seen.room?.seats.map((s) => [s.name, s.owner])).toEqual([['ADA', 0], ['B', 1], ['C', 1], ['D', 1]]);
    expect(host.canStart).toBe(false);
    talk([seat('B', 0), seat('C', 1)]);
    expect(host.canStart).toBe(true);
    expect(new Set(host.players.map((p) => p.color)).size).toBe(3);
    talk([]);
    expect(host.canStart).toBe(false);
  });

  it('refuses another version, and passes pauses on', () => {
    const other = new FakeNetwork();
    const refused = meet(other, 'y');
    refused.talk();
    expect(refused.seen.closed).toBe('version');
    const network = new FakeNetwork();
    const { seen, host, guest, talk, start } = meet(network);
    talk();
    start();
    network.run(0.1);
    guest.askPause(true);
    network.run(0.1);
    expect(seen.asked).toBe(true);
    host.setPaused('PC1');
    network.run(0.1);
    expect(seen.paused).toBe('PC1');
    host.backToGarage();
    network.run(0.1);
    expect(seen.race).toBeNull();
    expect(host.canStart).toBe(false);
    talk();
    expect(host.canStart).toBe(true);
  });
});

describe('messages', () => {
  const race = createRace(setupOf([seat('A', 0)]), track, lines, [drive]).race;

  it('ignores whatever is not expected', () => {
    for (const bad of ['', '{', 'null', '[]', '{"type":"x"}', '{"type":"seats","seats":[{"car":"nave"}]}', '{"type":"seats","seats":[1,2,3,4,5]}', '{"type":"seats"}']) {
      expect(readGuestMessage(bad)).toBeNull();
    }
    for (const bad of ['', '7', '{"type":"race","id":1}', '{"type":"room","seats":[]}', '{"type":"events","id":1,"list":[{"type":"lap","car":99}]}', '{"type":"end","id":-1,"state":""}']) {
      expect(readHostMessage(bad)).toBeNull();
    }
    const named = readGuestMessage(JSON.stringify({ type: 'seats', seats: [{ ...seat('<b>troppolungo', 0) }] }));
    expect(named).toMatchObject({ seats: [{ name: 'BTROPPOLUN' }] });
  });

  it('reads commands within their limits, and only complete ones', () => {
    const wild = writeCommands(3, 9, [{ throttle: 7, brake: -1, steer: -4, boost: true }]);
    expect(readCommands(wild, 1)).toEqual({ race: 3, order: 9, commands: [{ throttle: 1, brake: 0, steer: -1, boost: true }] });
    expect(readCommands(wild, 2)).toBeNull();
    expect(readCommands(writeCommands(3, 9, [{ ...IDLE, steer: NaN }]), 1)).toBeNull();
  });

  it('refuses damaged states and keeps the last good one', () => {
    for (let i = 0; i < 700; i++) race.step();
    const good = writeSnapshot(race);
    expect(good.length).toBeLessThan(1400);
    expect(readSnapshot(race, good)?.time).toBe(race.time);
    const broken = [good.slice(0, 50), new Uint8Array(0), new Uint8Array([...good, 1]), good.map(() => 255)];
    const copy = createRace(setupOf([seat('A', 0)]), track, lines, [() => IDLE]).race;
    const replica = new Replica(copy);
    expect(replica.receive(good, 1)).toBe(true);
    for (const bad of broken) expect(replica.receive(bad, 1)).toBe(false);
    replica.update(1);
    expect(copy.world.entrants[3]!.car.x).toBeCloseTo(race.world.entrants[3]!.car.x, 2);
    // A long silence: the cars do not run away.
    replica.update(9);
    expect(Math.hypot(copy.world.entrants[3]!.car.x - race.world.entrants[3]!.car.x, copy.world.entrants[3]!.car.y - race.world.entrants[3]!.car.y)).toBeLessThan(70);
  });
});

describe('connection of the desktop app', () => {
  const open: { leave(): void }[] = [];
  afterEach(() => {
    for (const lan of open.splice(0)) lan.leave();
  });
  const PORT = 47_911;
  const create = () => {
    const events: LinkEvent[] = [];
    const lan = createLan((event) => events.push(event), PORT);
    open.push(lan);
    const wait = async <T extends LinkEvent['type']>(type: T): Promise<Extract<LinkEvent, { type: T }>> => {
      for (let i = 0; i < 300; i++) {
        const found = events.find((e) => e.type === type);
        if (found) return found as Extract<LinkEvent, { type: T }>;
        await new Promise((r) => setTimeout(r, 10));
      }
      throw new Error(`no ${type}`);
    };
    return { lan, wait, events };
  };
  const info = { name: 'PC', build: 'x', players: 1 };

  it('finds a game, joins it, talks both ways and notices who leaves', async () => {
    const [host, guest] = [create(), create()];
    await host.lan.host(info);
    await guest.lan.search();
    expect(await guest.wait('found')).toMatchObject({ info });
    await guest.lan.join('127.0.0.1');
    const { peer } = await host.wait('open');
    guest.lan.send(HOST, 'ciao');
    expect((await host.wait('text')).text).toBe('ciao');
    host.lan.send(peer, 'salve');
    expect((await guest.wait('text')).text).toBe('salve');
    guest.lan.sendFast(HOST, new Uint8Array([1, 2, 3]));
    expect((await host.wait('fast')).data).toEqual(new Uint8Array([1, 2, 3]));
    host.lan.sendFast(peer, new Uint8Array([4, 5]));
    expect((await guest.wait('fast')).data).toEqual(new Uint8Array([4, 5]));
    guest.lan.leave();
    expect((await host.wait('close')).peer).toBe(peer);
    await guest.lan.join('127.0.0.1');
    host.lan.leave();
    await guest.wait('close');
  });

  it('says when the port is taken, the address is wrong or nobody is there', async () => {
    const [host, other] = [create(), create()];
    await host.lan.host(info);
    await expect(other.lan.host(info)).rejects.toThrow();
    host.lan.leave();
    await expect(other.lan.join('nowhere')).rejects.toThrow();
    await expect(other.lan.join('127.0.0.1')).rejects.toThrow();
  });
});

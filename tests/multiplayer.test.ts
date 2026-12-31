import { describe, expect, it } from 'vitest';
import { withAssist } from '../src/ai/assist';
import { impactStrength } from '../src/audio/contactSounds';
import { squealAmount } from '../src/audio/audio';
import { Lobby, type DeviceId, type MenuAction } from '../src/core/lobby';
import { DIFFICULTIES } from '../src/data/difficulty';
import { CAR_COUNT, START } from '../src/data/race';
import { DEFAULT_TUNING as T } from '../src/data/tuning';
import { createField } from '../src/ai/field';
import { IDLE } from '../src/sim/car';
import { Race, type Controller } from '../src/sim/race';
import { loadSettings, type PlayerSetup, type Settings } from '../src/storage/settings';
import { autopilot } from './autopilot';
import { createRace, lines, runToEnd, track } from './raceHelpers';

const newSettings = (): Settings => loadSettings({ getItem: () => null, setItem: () => undefined });
const driver: Controller = (race, i) => autopilot(race.world, i);

describe('garage', () => {
  const press = (lobby: Lobby, device: DeviceId, ...actions: MenuAction[]) => actions.map((a) => lobby.press(device, a)).at(-1);

  it('starts only when everyone who joined is ready', () => {
    const lobby = new Lobby(newSettings());
    expect(press(lobby, 'wasd', 'confirm')).toBeNull();
    expect(press(lobby, 'pad0', 'confirm')).toBeNull();
    expect(press(lobby, 'wasd', 'confirm')).toBeNull();
    expect(press(lobby, 'pad0', 'confirm')).toBe('go');
    expect(lobby.players.map((p) => p.device)).toEqual(['wasd', 'pad0']);
  });

  it('takes four players at most, one per device', () => {
    const lobby = new Lobby(newSettings());
    for (const d of ['wasd', 'arrows', 'pad0', 'pad1', 'pad2'] as DeviceId[]) press(lobby, d, 'confirm');
    expect(lobby.players.map((p) => p.device)).toEqual(['wasd', 'arrows', 'pad0', 'pad1']);
  });

  it('lets players step back, and drops missing controllers', () => {
    const lobby = new Lobby(newSettings());
    press(lobby, 'arrows', 'confirm');
    press(lobby, 'pad3', 'confirm');
    press(lobby, 'arrows', 'confirm', 'back');
    expect(lobby.players[0]).toMatchObject({ device: 'arrows', ready: false });
    press(lobby, 'arrows', 'back');
    expect(lobby.players.map((p) => p.device)).toEqual(['pad3']);
    lobby.keepConnected(() => false);
    expect(lobby.players).toEqual([]);
    expect(press(lobby, 'wasd', 'back')).toBe('leave');
  });

  it('gives each player their own car, colour and aids', () => {
    const settings = newSettings();
    const lobby = new Lobby(settings);
    press(lobby, 'wasd', 'confirm');
    press(lobby, 'pad0', 'confirm', 'right', 'down', 'right', 'down', 'left');
    expect(settings.players[0]).toEqual(newSettings().players[0]);
    expect(settings.players[1]).toMatchObject({ car: 'cometa', aids: false });
    for (let i = 0; i < 30; i++) {
      press(lobby, 'wasd', 'down', 'right', 'up');
      expect(new Set(settings.players.map((p) => p.color)).size).toBe(4);
    }
  });

  it('gives back their own driver to those who resume a championship with others', () => {
    const settings = newSettings();
    const [first, second] = settings.players as [PlayerSetup, PlayerSetup];
    Object.assign(first, { name: 'BEA', color: 3 });
    const lobby = new Lobby(settings);
    lobby.roster = [{ ...second, name: 'ADA', color: 0 }, { ...first }, { ...second, name: 'LEO', color: 5 }];
    lobby.reopen();
    press(lobby, 'wasd', 'confirm');
    expect(lobby.players[0]).toMatchObject({ pick: 1, ready: false });
    // Another one, skipping who is taken elsewhere.
    lobby.elsewhere = [{ color: 0, pick: 0 }];
    press(lobby, 'wasd', 'right');
    expect(lobby.players[0]!.pick).toBe(2);
    press(lobby, 'wasd', 'right');
    expect(lobby.players[0]!.pick).toBe(1);
    // A second player here takes the last place, a third finds none.
    press(lobby, 'arrows', 'confirm');
    press(lobby, 'pad0', 'confirm');
    expect(lobby.players.map(({ pick }) => pick)).toEqual([1, 2]);
    // Taken by who came first: this player becomes another one, and has to confirm.
    press(lobby, 'arrows', 'back');
    press(lobby, 'wasd', 'confirm');
    lobby.elsewhere = [{ color: 3, pick: 1 }];
    lobby.makeRoom(lobby.elsewhere);
    expect(lobby.players[0]).toMatchObject({ pick: 0, ready: false });
    expect(settings.players[0]).toMatchObject({ name: 'BEA', color: 3 });
  });

  it('lets players write their name with keys or controller', () => {
    const settings = newSettings();
    const lobby = new Lobby(settings);
    expect(lobby.type('x')).toBe(false);
    press(lobby, 'wasd', 'confirm', 'up', 'confirm');
    for (const key of [' ', 'd', 'a', 'w', 'Shift', 'è', '!', 'Backspace', ' ', 'Enter']) expect(lobby.type(key)).toBe(true);
    expect(settings.players[0]!.name).toBe('DAW');
    expect(lobby.type('x')).toBe(false);
    expect(lobby.players[0]!.ready).toBe(false);

    press(lobby, 'pad0', 'confirm', 'up', 'confirm', 'up', 'up', 'right', 'down', 'right', 'left', 'right', 'confirm');
    expect(settings.players[1]!.name).toBe('B A');
    for (let i = 0; i < 20; i++) press(lobby, 'pad0', ...(i === 0 ? (['up', 'confirm'] as const) : (['right'] as const)));
    expect(settings.players[1]!.name).toHaveLength(10);
    // Whoever is writing is not ready, and nobody can start.
    expect(press(lobby, 'wasd', 'confirm')).toBeNull();
  });
});

describe('races with 2 to 4 players', () => {
  it.each([2, 3, 4])('%i players finish together with the AI', (count) => {
    const race = createRace('intermediate', 7, 3, Array.from({ length: count }, () => driver));
    expect(race.participants).toHaveLength(CAR_COUNT);
    expect(race.players).toHaveLength(count);
    runToEnd(race);
    expect(race.phase).toBe('over');
    for (const i of race.players) expect(race.finishTimes[i]).not.toBeNull();
  });

  it('shows the chosen names, cars and colours', () => {
    const humans = [
      { controller: driver, model: 'toro', color: 7, name: 'ANNA' },
      { controller: driver, model: 'falco', color: 3, name: '' },
    ] as const;
    const field = createField({ track, lines, difficulty: DIFFICULTIES.base, seed: 3, humans });
    expect(field.slice(-2).map((f) => [f.name, f.model])).toEqual([['ANNA', 'toro'], ['P2', 'falco']]);
    expect(new Set(field.map((f) => f.livery.color)).size).toBe(CAR_COUNT);
    expect(new Set(field.map((f) => f.livery.number)).size).toBe(CAR_COUNT);
  });

  it('gives each player a different colour from everyone else', () => {
    const field = createField({ track, lines, difficulty: DIFFICULTIES.base, seed: 3, humans: [driver, driver, driver, driver] });
    expect(new Set(field.map((f) => f.livery.color)).size).toBe(CAR_COUNT);
  });
});

describe('start lights', () => {
  const grid = (controllers: Controller[], extraHold = 0): Race =>
    new Race(track, T, controllers.map((controller) => ({ controller, coolDown: driver, human: true })), 3, extraHold);

  it('come on one at a time and go out at the start', () => {
    const race = grid([() => IDLE], 0.7);
    const seen = [race.lights];
    let steps = 0;
    while (race.phase === 'countdown') {
      race.step();
      steps++;
      if (race.lights !== seen.at(-1)) seen.push(race.lights);
    }
    expect(seen).toEqual([0, 1, 2, 3, 4, 5, 0]);
    expect(steps / 120).toBeCloseTo(START.lights * START.lightInterval + START.hold + 0.7, 1);
  });

  it('punish only those who hold the throttle when they go out', () => {
    const flat: Controller = () => ({ ...IDLE, throttle: 1 });
    // Checked early: later the cars behind would push the one standing still.
    // Revving during the countdown is fine, if released in time.
    const revving: Controller = (race) => ({ ...IDLE, throttle: race.time < -0.3 || race.time > 0.2 ? 1 : 0 });
    const helped = withAssist(flat, DIFFICULTIES.base.assist, track, lines.find((l) => l.shift === 0)!);
    const race = grid([flat, revving, helped]);
    const jumped: number[] = [];
    while (race.time < 0.35) for (const e of race.step()) if (e.type === 'jumpStart') jumped.push(e.car);
    expect(jumped).toEqual([0]);
    const speed = (i: number): number => race.world.entrants[i]!.car.vx;
    expect(Math.abs(speed(0))).toBeLessThan(1);
    expect(Math.abs(speed(1))).toBeGreaterThan(30);
    expect(Math.abs(speed(2))).toBeGreaterThan(30);
  });
});

it('gives power back one second after a jump start', () => {
  const race = new Race(track, T, [{ controller: () => ({ ...IDLE, throttle: 1 }), coolDown: driver, human: true }], 3);
  while (race.time < 0.95) race.step();
  expect(Math.abs(race.world.entrants[0]!.car.vx)).toBeLessThan(1);
  while (race.time < 1.5) race.step();
  expect(Math.abs(race.world.entrants[0]!.car.vx)).toBeGreaterThan(60);
});

describe('contact sounds', () => {
  it('make ordinary slides and light hits audible', () => {
    expect(squealAmount({ slide: 0, surface: 'asphalt' })).toBe(0);
    expect(squealAmount({ slide: 15, surface: 'asphalt' })).toBeGreaterThan(0.3);
    expect(squealAmount({ slide: 80, surface: 'grass' })).toBe(0);
    expect(impactStrength(30)).toBeGreaterThan(0.4);
    expect(impactStrength(200)).toBe(1);
  });
});

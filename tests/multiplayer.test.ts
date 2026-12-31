import { describe, expect, it } from 'vitest';
import { withAssist } from '../src/ai/assist';
import { impactStrength } from '../src/audio/contactSounds';
import { squealAmount } from '../src/audio/audio';
import { Lobby, type DeviceId } from '../src/core/lobby';
import { DIFFICULTIES } from '../src/data/difficulty';
import { CAR_COUNT, START } from '../src/data/race';
import { DEFAULT_TUNING as T } from '../src/data/tuning';
import { createField } from '../src/ai/field';
import { IDLE } from '../src/sim/car';
import { Race, type Controller } from '../src/sim/race';
import type { Settings } from '../src/storage/settings';
import { autopilot } from './autopilot';
import { createRace, lines, runToEnd, track } from './raceHelpers';

const newSettings = (): Settings => ({ difficulty: 'base', laps: 5, aids: [true, true, true, true], audio: 'all', engine: 'v6' });
const driver: Controller = (race, i) => autopilot(race.world, i);

describe('lobby', () => {
  it('starts only when everyone who joined is ready', () => {
    const lobby = new Lobby(newSettings());
    expect(lobby.press('wasd', 'confirm')).toBe(false);
    expect(lobby.press('pad0', 'confirm')).toBe(false);
    expect(lobby.press('wasd', 'confirm')).toBe(false);
    expect(lobby.press('pad0', 'confirm')).toBe(true);
    expect(lobby.players.map((p) => p.device)).toEqual(['wasd', 'pad0']);
  });

  it('takes four players at most, one per device', () => {
    const lobby = new Lobby(newSettings());
    for (const d of ['wasd', 'arrows', 'pad0', 'pad1', 'pad2'] as DeviceId[]) lobby.press(d, 'confirm');
    expect(lobby.players.map((p) => p.device)).toEqual(['wasd', 'arrows', 'pad0', 'pad1']);
  });

  it('lets players step back, and drops missing controllers', () => {
    const lobby = new Lobby(newSettings());
    lobby.press('arrows', 'confirm');
    lobby.press('pad3', 'confirm');
    lobby.press('arrows', 'confirm');
    lobby.keyboardBack();
    expect(lobby.players[0]).toEqual({ device: 'arrows', ready: false });
    lobby.keyboardBack();
    expect(lobby.players.map((p) => p.device)).toEqual(['pad3']);
    lobby.keepConnected(() => false);
    expect(lobby.players).toEqual([]);
    expect(lobby.press('wasd', 'back')).toBe(false);
  });

  it('has individual aids and shared race choices', () => {
    const settings = newSettings();
    const lobby = new Lobby(settings);
    lobby.press('wasd', 'confirm');
    lobby.press('pad0', 'confirm');
    lobby.press('pad0', 'left');
    expect(settings.aids).toEqual([true, false, true, true]);
    lobby.press('pad0', 'down');
    expect(settings.difficulty).toBe('base');
    lobby.press('pad0', 'up');
    lobby.press('pad0', 'laps');
    expect(settings).toMatchObject({ difficulty: 'intermediate', laps: 10 });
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
    const helped = withAssist(flat, DIFFICULTIES.base.assist, track, lines.find((l) => l.shift === 0)!, T);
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

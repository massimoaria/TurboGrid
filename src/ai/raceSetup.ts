import { DIFFICULTIES, type DifficultyId } from '../data/difficulty';
import { boostChargesFor, START } from '../data/race';
import { DEFAULT_TUNING, type Tuning } from '../data/tuning';
import { difficultyUnder, underWeather, type WeatherId } from '../data/weather';
import type { HumanSetup } from '../sim/championship';
import { planPatches } from '../sim/patches';
import { Race, type Controller } from '../sim/race';
import type { Track } from '../sim/track';
import { withAssist } from './assist';
import { createField, type FieldEntry, type GridPlace, type HumanEntry } from './field';
import type { RacingLine } from './racingLine';

/** Everything that decides a race, except what the players will do. Plain data: it can be sent to another computer. */
export interface RaceSetup {
  track: string;
  weather: WeatherId;
  difficulty: DifficultyId;
  laps: number;
  seed: number;
  /** Extra wait before the lights go out (s). */
  extraHold: number;
  /** P1 first. */
  players: HumanSetup[];
  grid?: readonly GridPlace[];
}

/** The two choices left to chance. `random` returns numbers in 0..1. */
export const drawLuck = (random: () => number): Pick<RaceSetup, 'seed' | 'extraHold'> => ({
  seed: Math.floor(random() * 2 ** 31),
  extraHold: random() * START.extraHold,
});

/** Same setup, same race: on every computer. `inputs` are the devices of the players, without driving aids. */
export function createRace(
  setup: RaceSetup,
  track: Track,
  lines: readonly RacingLine[],
  inputs: readonly Controller[],
  tuning: Tuning = DEFAULT_TUNING,
): { race: Race; field: FieldEntry[] } {
  const { weather, laps, seed, extraHold, players, grid } = setup;
  const difficulty = DIFFICULTIES[setup.difficulty];
  const ideal = lines.find((line) => line.shift === 0) as RacingLine;
  const humans = players.map(({ name, car, color, aids }, slot): HumanEntry => {
    const input = inputs[slot] as Controller;
    return { controller: aids ? withAssist(input, difficulty.assist, track, ideal) : input, model: car, color, name };
  });
  const field = createField({ track, lines, difficulty: difficultyUnder(difficulty, weather), laps, seed, humans, ...(grid && { grid }) });
  const charged = { ...underWeather(tuning, weather), boostCharges: boostChargesFor(laps, DEFAULT_TUNING.boostCharges) };
  return { race: new Race(track, charged, field, laps, extraHold, planPatches(track, weather, seed)), field };
}

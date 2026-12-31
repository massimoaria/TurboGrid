import type { Container, Renderer } from 'pixi.js';
import { createField } from '../ai/field';
import type { RacingLine } from '../ai/racingLine';
import { FixedStepper } from '../core/loop';
import { DIFFICULTIES } from '../data/difficulty';
import { DEFAULT_TUNING } from '../data/tuning';
import { underWeather } from '../data/weather';
import { SIM_DT } from '../data/world';
import { planPatches } from '../sim/patches';
import { Race } from '../sim/race';
import type { Track } from '../sim/track';
import { RaceScene } from './raceScene';
import type { TrackView } from './trackView';

const LAPS = 99;
/** The race is already under way when it appears (s). */
const HEAD_START = 7;

/** A race among AI drivers behind the menus: no sound, no results. */
export class Demo {
  private readonly scene: RaceScene;
  private readonly stepper: FixedStepper;

  constructor(track: Track, lines: readonly RacingLine[], ground: TrackView, renderer: Renderer, full: boolean) {
    const seed = Math.floor(Math.random() * 2 ** 31);
    const field = createField({ track, lines, difficulty: DIFFICULTIES.advanced, seed, humans: [], laps: LAPS, faults: false });
    const race = new Race(track, underWeather(DEFAULT_TUNING, ground.weather), field, LAPS, 0, planPatches(track, ground.weather, seed));
    while (race.time < HEAD_START) race.step();
    this.scene = new RaceScene(race, field, renderer, ground, full);
    this.stepper = new FixedStepper(SIM_DT, () => {
      this.scene.beforeStep();
      for (const event of race.step()) this.scene.onEvent(event);
    });
  }

  get view(): Container {
    return this.scene.view;
  }

  update(seconds: number): void {
    this.scene.update(this.stepper.advance(seconds), false, seconds);
  }

  destroy(): void {
    this.scene.destroy();
  }
}

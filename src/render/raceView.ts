import { Container, type Renderer } from 'pixi.js';
import type { FieldEntry } from '../ai/field';
import type { DifficultyId } from '../data/difficulty';
import { t } from '../i18n';
import { wrapAngle } from '../sim/math';
import type { Race } from '../sim/race';
import { CarView } from './carView';
import { Hud } from './hud';
import { Banner, createHelp, createResults, type AidsStatus } from './overlays';
import { SkidMarks } from './skidMarks';
import { Smoke } from './smoke';

interface Pose {
  x: number;
  y: number;
  heading: number;
}

/** A car moved further than this in one step was put back on track: do not interpolate. */
const TELEPORT = 12;
const GO_MESSAGE_TIME = 0.9;
const FINISH_MESSAGE_TIME = 2.5;

/** Everything drawn for one race, above the static track. */
export class RaceView {
  readonly view = new Container();
  private readonly cars: CarView[];
  private readonly skids: SkidMarks;
  private readonly smoke = new Smoke();
  private readonly hud: Hud;
  private readonly banner = new Banner();
  private readonly help: Container;
  private results: Container | null = null;
  private previous: Pose[];

  constructor(
    private readonly race: Race,
    private readonly field: readonly FieldEntry[],
    private readonly player: number,
    difficulty: DifficultyId,
    aids: AidsStatus,
    renderer: Renderer,
  ) {
    this.skids = new SkidMarks(renderer);
    this.cars = field.map(({ livery, human }) => new CarView(livery, human));
    this.hud = new Hud(race, field, player);
    this.help = createHelp(difficulty, aids);
    this.previous = this.poses();
    this.view.addChild(this.skids.view, ...this.cars.map((c) => c.view), this.smoke.view, this.hud.view, this.help, this.banner.view);
  }

  /** Call before each simulation step: rendering interpolates from here. */
  beforeStep(): void {
    this.previous = this.poses();
  }

  update(alpha: number, paused: boolean, seconds: number): void {
    const { race } = this;
    const states = race.world.entrants.map((e) => e.car);
    states.forEach((car, i) => {
      const from = this.previous[i] as Pose;
      const jumped = Math.hypot(car.x - from.x, car.y - from.y) > TELEPORT;
      const k = jumped ? 1 : alpha;
      this.cars[i]?.update(
        car,
        from.x + (car.x - from.x) * k,
        from.y + (car.y - from.y) * k,
        from.heading + wrapAngle(car.heading - from.heading) * k,
      );
    });
    this.skids.update(states);
    if (!paused) {
      race.world.entrants.forEach(({ car, fault, out }, i) => {
        if (fault || out) this.smoke.emit(car.x, car.y, out ? 0.35 : 1);
        const view = this.cars[i]?.view;
        if (view) view.alpha = out ? 0.6 : 1;
      });
      this.smoke.update(seconds);
    }
    this.hud.update();
    this.help.visible = paused || race.phase === 'countdown';
    this.banner.show(paused ? t('paused') : this.message());
    if (race.phase === 'over' && !this.results) {
      this.results = this.view.addChild(createResults(race, this.field));
    }
  }

  destroy(): void {
    this.skids.destroy();
    this.view.destroy({ children: true });
  }

  private message(): string {
    const { race, player } = this;
    if (race.phase === 'over') return '';
    if (race.phase === 'countdown') return String(Math.ceil(-race.time));
    if (race.time < GO_MESSAGE_TIME) return t('go');
    const finished = race.finishTimes[player] ?? null;
    if (finished !== null) return race.time - finished < FINISH_MESSAGE_TIME ? t('finished') : '';
    return race.world.entrants[player]?.wrongWay ? t('wrongWay') : '';
  }

  private poses(): Pose[] {
    return this.race.world.entrants.map(({ car: { x, y, heading } }) => ({ x, y, heading }));
  }
}

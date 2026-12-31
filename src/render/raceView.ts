import { Container, type Renderer } from 'pixi.js';
import type { FieldEntry } from '../ai/field';
import { t } from '../i18n';
import { wrapAngle } from '../sim/math';
import type { Race } from '../sim/race';
import type { Settings } from '../storage/settings';
import { CarView } from './carView';
import { Hud } from './hud';
import { Banner, createResults, PauseMenu, StartLights } from './overlays';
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
  private readonly menu = new PauseMenu();
  private readonly lights = new StartLights();
  private results: Container | null = null;
  private previous: Pose[];

  constructor(
    private readonly race: Race,
    private readonly field: readonly FieldEntry[],
    private readonly settings: Pick<Settings, 'audio' | 'engine'>,
    renderer: Renderer,
  ) {
    this.skids = new SkidMarks(renderer);
    this.cars = field.map(({ livery, human }) => new CarView(livery, human));
    this.hud = new Hud(race, field);
    this.previous = this.poses();
    this.view.addChild(this.skids.view, ...this.cars.map((c) => c.view), this.smoke.view, this.hud.view, this.lights.view, this.menu.view, this.banner.view);
  }

  /** Call before each simulation step: rendering interpolates from here. */
  beforeStep(): void {
    this.previous = this.poses();
  }

  /** `lostPlayer` is the player (from 1) whose controller is missing, if any. */
  update(alpha: number, paused: boolean, seconds: number, lostPlayer: number | null): void {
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
    this.menu.view.visible = paused;
    if (paused) this.menu.update(this.settings);
    this.lights.view.visible = race.phase === 'countdown' && !paused;
    this.lights.show(race.lights);
    const lost = lostPlayer !== null;
    this.banner.show(paused ? (lost ? `P${lostPlayer}: ${t('padLost')}` : t('paused')) : this.message(), lost && paused ? t('padLostHint') : '');
    if (race.players.length > 1) for (const i of race.players) this.cars[i]?.notify(this.playerMessage(i));
    if (race.phase === 'over' && !this.results) {
      this.results = this.view.addChild(createResults(race, this.field));
    }
  }

  destroy(): void {
    this.skids.destroy();
    this.view.destroy({ children: true });
  }

  /** Large message for everybody. A single player also gets their own here. */
  private message(): string {
    const { race } = this;
    if (race.phase !== 'racing') return '';
    const [player] = race.players;
    const own = race.players.length === 1 && player !== undefined ? this.playerMessage(player) : '';
    return own || (race.time < GO_MESSAGE_TIME ? t('go') : '');
  }

  private playerMessage(player: number): string {
    const { race } = this;
    if (race.phase !== 'racing') return '';
    if (race.time < (race.heldUntil[player] ?? 0)) return t('jumpStart');
    const finished = race.finishTimes[player] ?? null;
    if (finished !== null) {
      const place = race.standings.indexOf(player) + 1;
      return race.time - finished < FINISH_MESSAGE_TIME ? `${t('finished')} ${place}°` : '';
    }
    return race.world.entrants[player]?.wrongWay ? t('wrongWay') : '';
  }

  private poses(): Pose[] {
    return this.race.world.entrants.map(({ car: { x, y, heading } }) => ({ x, y, heading }));
  }
}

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
const RECORD_MESSAGE_TIME = 1.8;

/** Everything drawn for one race, above the static track. */
export class RaceView {
  readonly view = new Container();
  private readonly cars: CarView[];
  /** Tyre marks on the ground and, if there is one, on the bridge. */
  private readonly skids: SkidMarks[];
  /** Cars on the ground and on the bridge. */
  private readonly levels = [new Container(), new Container()] as const;
  private readonly smoke = new Smoke();
  private readonly hud: Hud;
  private readonly banner = new Banner();
  private readonly menu: PauseMenu;
  private readonly lights = new StartLights();
  private results: Container | null = null;
  private previous: Pose[];
  private readonly recordAt = new Map<number, number>();

  constructor(
    private readonly race: Race,
    private readonly field: readonly FieldEntry[],
    private readonly settings: Pick<Settings, 'music' | 'engine'>,
    renderer: Renderer,
    private readonly bridge: Container | null,
    /** Points by place, in a championship. */
    private readonly points: ((place: number) => number) | null,
  ) {
    this.menu = new PauseMenu(points !== null);
    const onLevel = (level: number) => (i: number) => race.world.entrants[i]?.position.sample.level === level;
    this.skids = (bridge ? [0, 1] : [0]).map((level) => new SkidMarks(renderer, onLevel(level)));
    this.cars = field.map(({ livery, model, human }) => new CarView(livery, model, human));
    this.hud = new Hud(race, field);
    this.previous = this.poses();
    const [ground, above] = this.levels;
    ground.addChild(...this.cars.map((c) => c.view));
    const upper = bridge && this.skids[1] ? [bridge, this.skids[1].view] : [];
    this.view.addChild((this.skids[0] as SkidMarks).view, ground, ...upper, above, this.smoke.view, this.hud.view, this.lights.view, this.menu.view, this.banner.view);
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
    race.world.entrants.forEach(({ position }, i) => {
      const view = this.cars[i]?.view;
      const level = this.levels[position.sample.level > 0 ? 1 : 0];
      if (view && view.parent !== level) level.addChild(view);
    });
    for (const skids of this.skids) skids.update(states);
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
      this.results = this.view.addChild(createResults(race, this.field, this.points));
    }
  }

  destroy(): void {
    for (const skids of this.skids) skids.destroy();
    // The bridge belongs to the track, which outlives the race.
    this.bridge?.removeFromParent();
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

  /** Shows that a player has just set the best lap ever on this track. */
  announceRecord(player: number): void {
    this.recordAt.set(player, this.race.time);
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
    if (race.world.entrants[player]?.wrongWay) return t('wrongWay');
    if (race.world.entrants[player]?.fault) return t('powerLoss');
    const record = this.recordAt.get(player);
    return record !== undefined && race.time - record < RECORD_MESSAGE_TIME ? t('newRecord') : '';
  }

  private poses(): Pose[] {
    return this.race.world.entrants.map(({ car: { x, y, heading } }) => ({ x, y, heading }));
  }
}

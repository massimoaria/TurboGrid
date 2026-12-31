import { Container, type Renderer } from 'pixi.js';
import type { FieldEntry } from '../ai/field';
import { t } from '../i18n';
import type { Race, RaceEvent } from '../sim/race';
import type { Settings } from '../storage/settings';
import { Hud } from './hud';
import { Banner, createResults, PauseMenu, StartLights } from './overlays';
import { RaceScene } from './raceScene';
import type { TrackView } from './trackView';

const GO_MESSAGE_TIME = 0.9;
const FINISH_MESSAGE_TIME = 2.5;
const RECORD_MESSAGE_TIME = 1.8;

/** Everything drawn for one race, above the static track: the cars, then what has to be read. */
export class RaceView {
  readonly view = new Container();
  private readonly scene: RaceScene;
  private readonly hud: Hud;
  private readonly banner = new Banner();
  private readonly menu: PauseMenu;
  private readonly lights = new StartLights();
  private results: Container | null = null;
  private readonly recordAt = new Map<number, number>();

  constructor(
    private readonly race: Race,
    private readonly field: readonly FieldEntry[],
    private readonly settings: Pick<Settings, 'music' | 'engine' | 'fullDetail'>,
    renderer: Renderer,
    track: TrackView,
    /** Points by place, in a championship. */
    private readonly points: ((place: number) => number) | null,
  ) {
    this.menu = new PauseMenu(points !== null);
    this.scene = new RaceScene(race, field, renderer, track, settings.fullDetail);
    this.hud = new Hud(race, field);
    this.view.addChild(this.scene.view, this.hud.view, this.lights.view, this.menu.view, this.banner.view);
  }

  /** Call before each simulation step: rendering interpolates from here. */
  beforeStep(): void {
    this.scene.beforeStep();
  }

  onEvent(event: RaceEvent): void {
    this.scene.onEvent(event);
  }

  /** Where the last hits push the screen now (u). */
  get shake(): { x: number; y: number } {
    return this.scene.effects.shake;
  }

  /** `lostPlayer` is the player (from 1) whose controller is missing, if any. */
  update(alpha: number, paused: boolean, seconds: number, lostPlayer: number | null): void {
    const { race } = this;
    this.scene.update(alpha, paused, seconds);
    this.hud.update();
    this.menu.view.visible = paused;
    if (paused) this.menu.update(this.settings);
    this.lights.view.visible = race.phase === 'countdown' && !paused;
    this.lights.show(race.lights);
    const lost = lostPlayer !== null;
    const hint = paused ? (lost ? t('padLostHint') : '') : race.waiting !== null ? t('waitHint') : '';
    this.banner.show(paused ? (lost ? `P${lostPlayer}: ${t('padLost')}` : t('paused')) : this.message(), hint);
    if (race.players.length > 1) for (const i of race.players) this.scene.cars[i]?.notify(this.playerMessage(i));
    if (race.phase === 'over' && !this.results) {
      this.results = this.view.addChild(createResults(race, this.field, this.points));
    }
  }

  destroy(): void {
    this.scene.destroy();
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
}

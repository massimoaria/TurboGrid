import { Container, type Renderer } from 'pixi.js';
import type { FieldEntry } from '../ai/field';
import { t, type TextKey } from '../i18n';
import type { Race, RaceEvent } from '../sim/race';
import type { Settings } from '../storage/settings';
import { Hud } from './hud';
import { Banner, createResults, PauseMenu, StartLights } from './overlays';
import { RaceScene } from './raceScene';
import type { TrackView } from './trackView';

const GO_MESSAGE_TIME = 0.9;
const FINISH_MESSAGE_TIME = 2.5;
const RECORD_MESSAGE_TIME = 1.8;

const NOTICE_TIME = 5;

/** What is written depends on who decides: the players here, or those at another computer. */
export type RaceRole = 'alone' | 'championship' | 'host' | 'guest';

const WORDS: Record<RaceRole, { restart: TextKey | null; leave: TextKey; wait: TextKey; results: TextKey }> = {
  alone: { restart: null, leave: 'pauseSetup', wait: 'waitHint', results: 'resultsHint' },
  championship: { restart: 'pauseRestartNo', leave: 'pauseLeaveRace', wait: 'waitHint', results: 'resultsHintChampionship' },
  host: { restart: null, leave: 'pauseGarage', wait: 'waitHint', results: 'resultsHint' },
  guest: { restart: 'pauseRestartGuest', leave: 'pauseLeaveRoom', wait: 'waitHintGuest', results: 'resultsHintGuest' },
};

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
  /** Computer that asked for the pause, if it is another one. */
  pausedBy = '';
  private notice = { text: '', left: 0 };

  constructor(
    private readonly race: Race,
    private readonly field: readonly FieldEntry[],
    private readonly settings: Pick<Settings, 'music' | 'engine' | 'fullDetail'>,
    renderer: Renderer,
    track: TrackView,
    /** Points by place, in a championship. */
    private readonly points: ((place: number) => number) | null,
    private readonly role: RaceRole,
  ) {
    this.menu = new PauseMenu(WORDS[role].restart, WORDS[role].leave);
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
    if (!paused) this.notice.left -= seconds;
    const news = this.notice.left > 0 ? this.notice.text : '';
    const by = this.pausedBy ? `${t('pausedBy')} ${this.pausedBy}` : '';
    const hint = paused ? (lost ? t('padLostHint') : by) : race.waiting !== null ? t(WORDS[this.role].wait) : news;
    this.banner.show(paused ? (lost ? `P${lostPlayer}: ${t('padLost')}` : t('paused')) : this.message(), hint);
    if (race.here.length > 1) for (const i of race.here) this.scene.cars[i]?.notify(this.playerMessage(i));
    if (race.phase === 'over' && !this.results) {
      this.results = this.view.addChild(createResults(race, this.field, this.points, WORDS[this.role].results));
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
    const [player] = race.here;
    const own = race.here.length === 1 && player !== undefined ? this.playerMessage(player) : '';
    return own || (race.time < GO_MESSAGE_TIME ? t('go') : '');
  }

  /** A line of text for a few seconds. */
  tell(text: string): void {
    this.notice = { text, left: NOTICE_TIME };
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

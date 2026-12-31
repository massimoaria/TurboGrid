import { Container, Graphics, type Text } from 'pixi.js';
import type { FieldEntry } from '../ai/field';
import type { EngineId } from '../data/engines';
import { START } from '../data/race';
import { WORLD_WIDTH } from '../data/world';
import { t } from '../i18n';
import type { Race } from '../sim/race';
import type { Settings } from '../storage/settings';
import { createText, formatTime } from './text';

const CENTRE = WORLD_WIDTH / 2;
export const PANEL = { color: 0x15161b, alpha: 0.88 };

export function centred(text: string, y: number, fontSize: number, color?: number): Text {
  const node = createText(text, CENTRE, y, fontSize, color);
  node.anchor.set(0.5);
  return node;
}

/** What can be done during a pause. */
export class PauseMenu {
  readonly view = new Container();
  private readonly audio: Text;
  private readonly engine: Text;

  constructor(championship: boolean) {
    this.audio = centred('', 712, 21, 0xffd84d);
    this.engine = centred('', 746, 21, 0xffd84d);
    this.view.addChild(
      new Graphics().roundRect(CENTRE - 360, 545, 720, 232, 14).fill(PANEL),
      centred(t('pauseResume'), 580, 21),
      centred(t(championship ? 'pauseRestartNo' : 'pauseRestart'), 614, 21, championship ? 0xb9bdc9 : undefined),
      centred(t(championship ? 'pauseLeaveRace' : 'pauseSetup'), 648, 21),
      this.audio,
      this.engine,
    );
  }

  update({ music, engine }: Pick<Settings, 'music' | 'engine'>): void {
    this.audio.text = `M: ${t('music')}, ${t(music > 0 ? 'on' : 'off')}`;
    this.engine.text = `N: ${engineText(engine)}`;
  }
}

const engineText = (engine: EngineId): string => `${t('engine')}, ${t(engine)}`;

/** The five red lights of the start. */
export class StartLights {
  readonly view = new Container();
  private readonly lamps: Graphics[];
  private shown = -1;

  constructor() {
    const width = START.lights * 78 + 22;
    this.view.addChild(
      new Graphics()
        .roundRect(CENTRE - width / 2, 530, width, 92, 16)
        .fill({ color: 0x15161b, alpha: 0.95 })
        .stroke({ color: 0xffffff, width: 2, alpha: 0.35 }),
    );
    this.lamps = Array.from({ length: START.lights }, (_, i) => {
      const lamp = new Graphics();
      lamp.position.set(CENTRE + (i - (START.lights - 1) / 2) * 78, 576);
      return this.view.addChild(lamp);
    });
  }

  show(on: number): void {
    if (on === this.shown) return;
    this.shown = on;
    this.lamps.forEach((lamp, i) => {
      lamp.clear();
      if (i < on) lamp.circle(0, 0, 40).fill({ color: 0xff2a20, alpha: 0.22 }).circle(0, 0, 28).fill(0xff2a20).circle(-8, -9, 8).fill({ color: 0xffffff, alpha: 0.45 });
      else lamp.circle(0, 0, 28).fill(0x33353e);
    });
  }
}

/** One large message in the middle of the screen. */
export class Banner {
  readonly view = new Container();
  private readonly text = createText('', CENTRE, 480, 92, 0xffffff, '800');
  private readonly hint = centred('', 805, 22, 0xffd84d);

  constructor() {
    this.text.anchor.set(0.5);
    this.hint.style.stroke = { color: 0x15161b, width: 6, join: 'round' };
    this.text.style.stroke = { color: 0x15161b, width: 12, join: 'round' };
    this.view.addChild(this.text, this.hint);
  }

  show(message: string, hint = ''): void {
    this.view.visible = message !== '' || hint !== '';
    this.text.text = message;
    // Long messages must not cover the track more than needed.
    this.text.scale.set(message.length > 14 ? 0.6 : 1);
    this.hint.text = hint;
  }
}

/** `points`, by place, only in a championship. */
export function createResults(race: Race, field: readonly FieldEntry[], points: ((place: number) => number) | null): Container {
  const view = new Container();
  const [left, top, width, row] = [CENTRE - 400, 405, 800, 31];
  view.addChild(
    new Graphics().roundRect(left, top, width, 112 + row * field.length, 14).fill(PANEL),
    centred(t('results'), top + 30, 28),
    createText(t('total'), left + 400, top + 48, 13, 0x9a9eab),
    createText(t('best'), left + 540, top + 48, 13, 0x9a9eab),
    createText(t(points ? 'points' : 'gained'), left + 700, top + 48, 13, 0x9a9eab),
  );
  const winner = race.finishTimes[race.standings[0] ?? 0] ?? 0;
  const bestLaps = race.world.entrants.map(({ lap }) => lap.best ?? Infinity);
  const fastest = Math.min(...bestLaps);
  race.standings.forEach((index, place) => {
    const entry = field[index];
    if (!entry) return;
    const y = top + 68 + place * row;
    const color = entry.human ? 0xffd84d : 0xffffff;
    if (entry.human) view.addChild(new Graphics().roundRect(left + 12, y - 3, width - 24, row - 2, 5).fill(0x3a3d49));
    const time = race.finishTimes[index] ?? null;
    const entrant = race.world.entrants[index];
    const lapsDown = race.laps - Math.max(entrant?.lap.completed ?? 0, 0);
    const shown = entrant?.out ? t('retired') : time === null ? `+${lapsDown} ${t(lapsDown === 1 ? 'lapOne' : 'lapMany')}` : place === 0 ? formatTime(time) : `+${(time - winner).toFixed(2)}`;
    view.addChild(
      createText(String(place + 1), left + 28, y, 20, color),
      new Graphics().roundRect(left + 70, y + 4, 14, 16, 3).fill(entry.livery.color).stroke({ color: 0xffffff, width: 1, alpha: 0.6 }),
      createText(`${entry.livery.number}  ${entry.name}`, left + 98, y, 20, color),
      createText(t(entry.model), left + 292, y + 3, 15, 0x9a9eab),
      createText(shown, left + 400, y, 20, color),
      createText(formatTime(entrant?.lap.best ?? null) + (bestLaps[index] === fastest ? ' ★' : ''), left + 540, y, 20, color),
      createText(points ? `+${points(place)}` : gainedText(index - place), left + 700, y, 20, color),
    );
  });
  view.addChild(centred(t(points ? 'resultsHintChampionship' : 'resultsHint'), top + 90 + row * field.length, 17, 0xb9bdc9));
  return view;
}

/** Places won or lost since the grid. */
function gainedText(places: number): string {
  if (places === 0) return '=';
  return places > 0 ? `▲ ${places}` : `▼ ${-places}`;
}

import { Container, Graphics, type Text } from 'pixi.js';
import type { FieldEntry } from '../ai/field';
import type { AudioMode } from '../data/audio';
import type { EngineId } from '../data/engines';
import type { DifficultyId } from '../data/difficulty';
import { WORLD_WIDTH } from '../data/world';
import { t, type TextKey } from '../i18n';
import type { Race } from '../sim/race';
import { createText, formatTime } from './text';

const CENTRE = WORLD_WIDTH / 2;
const PANEL = { color: 0x15161b, alpha: 0.88 };

function centred(text: string, y: number, fontSize: number, color?: number): Text {
  const node = createText(text, CENTRE, y, fontSize, color);
  node.anchor.set(0.5);
  return node;
}

/** Choices shown in the help panel. */
export interface HelpStatus {
  difficulty: DifficultyId;
  laps: number;
  /** `none` when the difficulty does not offer aids. */
  aids: 'on' | 'off' | 'none';
  audio: AudioMode;
  engine: EngineId;
}

const AIDS_TEXT = { on: 'aidsOn', off: 'aidsOff', none: 'aidsNone' } as const;
const AUDIO_TEXT = { all: 'audioAll', effects: 'audioEffects', music: 'audioMusic', off: 'audioOff' } as const;
const LENGTH_TEXT: Record<number, TextKey> = { 5: 'raceShort', 10: 'raceMedium', 15: 'raceLong' };

/** Controls and choices, shown before the start and during a pause. */
export class Help {
  readonly view = new Container();
  private readonly choices: Text[];

  constructor() {
    this.view.addChild(
      new Graphics().roundRect(CENTRE - 400, 535, 800, 326, 14).fill(PANEL),
      centred(t('helpDrive'), 563, 21),
      centred(t('helpBoost'), 594, 21),
      centred(t('helpPadDrive'), 632, 21),
      centred(t('helpPadBoost'), 663, 21),
    );
    this.choices = [708, 740, 772, 804, 836].map((y) => this.view.addChild(centred('', y, 21, 0xffd84d)));
  }

  update({ difficulty, laps, aids, audio, engine }: HelpStatus): void {
    const length = LENGTH_TEXT[laps];
    const texts = [
      `${t('helpDifficulty')}: ${t(difficulty)}`,
      `${t('helpLaps')}: ${laps}${length ? ` (${t(length)})` : ''}`,
      t(AIDS_TEXT[aids]),
      `${t('helpAudio')}: ${t(AUDIO_TEXT[audio])}`,
      `${t('helpEngine')}: ${t(engine)}`,
    ];
    texts.forEach((text, i) => {
      const node = this.choices[i];
      if (node) node.text = text;
    });
  }
}

/** One large message in the middle of the screen. */
export class Banner {
  readonly view = new Container();
  private readonly text = createText('', CENTRE, 480, 92, 0xffffff, '800');

  constructor() {
    this.text.anchor.set(0.5);
    this.text.style.stroke = { color: 0x15161b, width: 12, join: 'round' };
    this.view.addChild(this.text);
  }

  show(message: string): void {
    this.view.visible = message !== '';
    this.text.text = message;
  }
}

export function createResults(race: Race, field: readonly FieldEntry[]): Container {
  const view = new Container();
  const [left, top, width, row] = [CENTRE - 330, 415, 660, 31];
  view.addChild(
    new Graphics().roundRect(left, top, width, 112 + row * field.length, 14).fill(PANEL),
    centred(t('results'), top + 30, 28),
    createText(t('total'), left + 400, top + 48, 13, 0x9a9eab),
    createText(t('best'), left + 540, top + 48, 13, 0x9a9eab),
  );
  const winner = race.finishTimes[race.standings[0] ?? 0] ?? 0;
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
      createText(shown, left + 400, y, 20, color),
      createText(formatTime(race.world.entrants[index]?.lap.best ?? null), left + 540, y, 20, color),
    );
  });
  view.addChild(centred(t('resultsHint'), top + 90 + row * field.length, 17, 0xb9bdc9));
  return view;
}

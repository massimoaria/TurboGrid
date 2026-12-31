import { Container, Graphics } from 'pixi.js';
import type { FieldEntry } from '../ai/field';
import type { DifficultyId } from '../data/difficulty';
import { WORLD_WIDTH } from '../data/world';
import { t } from '../i18n';
import type { Race } from '../sim/race';
import { createText, formatTime } from './text';

const CENTRE = WORLD_WIDTH / 2;
const PANEL = { color: 0x15161b, alpha: 0.88 };

function centred(text: string, y: number, fontSize: number, color?: number): Container {
  const node = createText(text, CENTRE, y, fontSize, color);
  node.anchor.set(0.5);
  return node;
}

/** Driving aids: `none` when the difficulty does not offer them. */
export type AidsStatus = 'on' | 'off' | 'none';
const AIDS_TEXT = { on: 'aidsOn', off: 'aidsOff', none: 'aidsNone' } as const;

/** Controls and difficulty, shown before the start and during a pause. */
export function createHelp(difficulty: DifficultyId, aids: AidsStatus): Container {
  const help = new Container();
  help.addChild(
    new Graphics().roundRect(CENTRE - 400, 545, 800, 290, 14).fill(PANEL),
    centred(t('helpDrive'), 580, 22),
    centred(t('helpBoost'), 614, 22),
    centred(t('helpPadDrive'), 664, 22),
    centred(t('helpPadBoost'), 698, 22),
    centred(`${t('helpDifficulty')} (${t(difficulty)})`, 762, 22, 0xffd84d),
    centred(t(AIDS_TEXT[aids]), 800, 22, 0xffd84d),
  );
  return help;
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
    const out = race.world.entrants[index]?.out ?? false;
    const shown = out ? t('retired') : time === null ? '—' : place === 0 ? formatTime(time) : `+${(time - winner).toFixed(2)}`;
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

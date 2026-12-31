import { type BitmapText, Container, Graphics } from 'pixi.js';
import type { FieldEntry } from '../ai/field';
import { HUD_HEIGHT, WORLD_WIDTH } from '../data/world';
import { t } from '../i18n';
import type { Race } from '../sim/race';
import { createSharedPanel, createSoloPanel, createValue, type PlayerPanel } from './playerPanels';
import { createText } from './text';

const TOWER_X = 712;
const TOWER_END = WORLD_WIDTH - 8;

interface Chip {
  background: Graphics;
  swatch: Graphics;
  code: BitmapText;
  shown: string;
}

/** Top strip: the players' data on the left, live standings on the right. */
export class Hud {
  readonly view = new Container();
  private readonly panels: PlayerPanel[];
  private readonly chips: Chip[];
  private readonly chipWidth: number;

  constructor(
    private readonly race: Race,
    private readonly entries: readonly FieldEntry[],
  ) {
    this.view.addChild(new Graphics().rect(0, 0, WORLD_WIDTH, HUD_HEIGHT).fill(0x15161b));
    const { players } = race;
    this.panels = players.map((index, slot) =>
      players.length === 1
        ? createSoloPanel(race, index)
        : createSharedPanel(race, index, slot, players.length, entries[index] as FieldEntry),
    );
    this.view.addChild(...this.panels.map((panel) => panel.view));
    this.chipWidth = (TOWER_END - TOWER_X) / entries.length;
    this.chips = entries.map((_, place) => this.createChip(place));
  }

  update(): void {
    for (const panel of this.panels) panel.update();
    this.race.standings.forEach((index, place) => this.updateChip(place, index));
  }

  private createChip(place: number): Chip {
    const x = TOWER_X + place * this.chipWidth;
    const background = new Graphics();
    background.position.set(x, 8);
    const swatch = new Graphics();
    swatch.position.set(x + 8, 34);
    const code = createValue(x + 26, 31, 18);
    this.view.addChild(background, createText(String(place + 1), x + 8, 12, 14, 0xb9bdc9, '700'), swatch, code);
    return { background, swatch, code, shown: '' };
  }

  private updateChip(place: number, index: number): void {
    const chip = this.chips[place];
    const entry = this.entries[index];
    const entrant = this.race.world.entrants[index];
    if (!chip || !entry || !entrant) return;
    const status = entrant.out ? 'out' : entrant.fault ? 'fault' : '';
    const key = `${index}${status}`;
    if (chip.shown === key) return;
    chip.shown = key;
    chip.background
      .clear()
      .roundRect(0, 0, this.chipWidth - 4, HUD_HEIGHT - 16, 5)
      .fill(entry.human ? 0x5a5e6e : 0x24262e);
    if (entry.human) chip.background.stroke({ color: 0xffffff, width: 2 });
    chip.swatch.clear().roundRect(0, 0, 12, 14, 3).fill(entry.livery.color).stroke({ color: 0xffffff, width: 1, alpha: 0.6 });
    // Words and signs, not just colours: OUT for a retired car, ! for one in trouble.
    chip.code.text = status === 'out' ? t('retiredShort') : entry.livery.code + (status === 'fault' ? '!' : '');
    for (const part of [chip.background, chip.swatch, chip.code]) part.alpha = status === 'out' ? 0.45 : 1;
  }
}

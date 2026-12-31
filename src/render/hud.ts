import { BitmapText, Container, Graphics } from 'pixi.js';
import type { FieldEntry } from '../ai/field';
import { HUD_HEIGHT, WORLD_WIDTH } from '../data/world';
import { t } from '../i18n';
import type { Race } from '../sim/race';
import { createText, FONT, formatTime } from './text';

const TOWER_X = 712;
/** Room for the boost charges (u). */
const BOOST_WIDTH = 132;
const TOWER_END = WORLD_WIDTH - 8;

interface Chip {
  background: Graphics;
  swatch: Graphics;
  code: BitmapText;
  shown: string;
}

/** Top strip: the player's data on the left, live standings on the right. */
export class Hud {
  readonly view = new Container();
  private readonly position = this.field(t('position'), 24);
  private readonly lap = this.field(t('lap'), 132);
  private readonly time = this.field(t('time'), 228);
  private readonly best = this.field(t('best'), 392, 0xffd84d);
  private readonly boost = new Graphics();
  private readonly chips: Chip[];
  private readonly chipWidth: number;
  private boostKey = '';

  constructor(
    private readonly race: Race,
    private readonly entries: readonly FieldEntry[],
    private readonly player: number,
  ) {
    this.view.addChildAt(new Graphics().rect(0, 0, WORLD_WIDTH, HUD_HEIGHT).fill(0x15161b), 0);
    this.view.addChild(createText(t('boost'), 566, 9, 13, 0x9a9eab, '700'));
    this.boost.position.set(566, 30);
    this.view.addChild(this.boost);
    this.chipWidth = (TOWER_END - TOWER_X) / entries.length;
    this.chips = entries.map((_, place) => this.createChip(place));
  }

  update(): void {
    const { race, player } = this;
    const entrant = race.world.entrants[player];
    if (!entrant) return;
    const { car, lap } = entrant;
    const finished = race.finishTimes[player] ?? null;
    this.position.text = `${race.standings.indexOf(player) + 1}/${race.standings.length}`;
    this.lap.text = `${Math.min(Math.max(lap.completed, 0) + 1, race.laps)}/${race.laps}`;
    this.time.text = formatTime(finished ?? Math.max(race.time, 0));
    this.best.text = formatTime(lap.best);
    this.drawBoost(car.boostCharges, race.world.tuning.boostCharges);
    race.standings.forEach((index, place) => this.updateChip(place, index));
  }

  private createChip(place: number): Chip {
    const x = TOWER_X + place * this.chipWidth;
    const background = new Graphics();
    background.position.set(x, 8);
    const swatch = new Graphics();
    swatch.position.set(x + 8, 34);
    const code = this.value(x + 26, 31, 18);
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

  private drawBoost(charges: number, total: number): void {
    const key = `${charges}/${total}`;
    if (key === this.boostKey) return;
    this.boostKey = key;
    this.boost.clear();
    // Longer races have more charges: narrower arrows in the same space.
    const pitch = Math.min(34, BOOST_WIDTH / total);
    const point = pitch * 0.18;
    const body = pitch * 0.7;
    for (let i = 0; i < total; i++) {
      const x = i * pitch;
      this.boost.poly([x, 0, x + body, 0, x + body + point, 11, x + body, 22, x, 22, x + point, 11]);
      if (i < charges) this.boost.fill(0xff8a1f);
      else this.boost.stroke({ color: 0x5b5e69, width: 2 });
    }
  }

  private value(x: number, y: number, fontSize: number, color = 0xffffff): BitmapText {
    const value = new BitmapText({ text: '', style: { fontFamily: FONT, fontSize, fontWeight: '700', fill: color } });
    value.position.set(x, y);
    return value;
  }

  private field(label: string, x: number, color = 0xffffff): BitmapText {
    const value = this.value(x, 26, 27, color);
    this.view.addChild(createText(label, x, 9, 13, 0x9a9eab, '700'), value);
    return value;
  }
}

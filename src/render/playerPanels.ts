import { BitmapText, Container, Graphics } from 'pixi.js';
import type { FieldEntry } from '../ai/field';
import { HUD_HEIGHT } from '../data/world';
import { t } from '../i18n';
import type { Race } from '../sim/race';
import { createText, FONT, formatTime } from './text';

/** Width available to the left of the standings (u). */
const WIDTH = 704;

export function createValue(x: number, y: number, fontSize: number, color = 0xffffff): BitmapText {
  const value = new BitmapText({ text: '', style: { fontFamily: FONT, fontSize, fontWeight: '700', fill: color } });
  value.position.set(x, y);
  return value;
}

/** Row of arrows: full for each charge left, outlined for the used ones. */
class BoostGauge {
  readonly view = new Graphics();
  private shown = '';

  constructor(x: number, y: number, private readonly width: number, private readonly height: number) {
    this.view.position.set(x, y);
  }

  update(charges: number, total: number): void {
    const key = `${charges}/${total}`;
    if (key === this.shown) return;
    this.shown = key;
    this.view.clear();
    // Longer races have more charges: narrower arrows in the same space.
    const pitch = Math.min(this.height * 1.55, this.width / total);
    const point = pitch * 0.18;
    const body = pitch * 0.7;
    const h = this.height;
    for (let i = 0; i < total; i++) {
      const x = i * pitch;
      this.view.poly([x, 0, x + body, 0, x + body + point, h / 2, x + body, h, x, h, x + point, h / 2]);
      if (i < charges) this.view.fill(0xff8a1f);
      else this.view.stroke({ color: 0x5b5e69, width: 2 });
    }
  }
}

export interface PlayerPanel {
  view: Container;
  update(): void;
}

function readings(race: Race, player: number): { place: number; lap: string; time: string; best: string; charges: number } {
  const entrant = race.world.entrants[player];
  const done = Math.max(entrant?.lap.completed ?? 0, 0);
  return {
    place: race.standings.indexOf(player) + 1,
    lap: `${Math.min(done + 1, race.laps)}/${race.laps}`,
    time: formatTime(race.finishTimes[player] ?? Math.max(race.time, 0)),
    best: formatTime(entrant?.lap.best ?? null),
    charges: entrant?.car.boostCharges ?? 0,
  };
}

/** Everything about the only player. */
export function createSoloPanel(race: Race, player: number): PlayerPanel {
  const view = new Container();
  const field = (label: string, x: number, color?: number): BitmapText => {
    view.addChild(createText(label, x, 9, 13, 0x9a9eab, '700'));
    return view.addChild(createValue(x, 26, 27, color));
  };
  const position = field(t('position'), 24);
  const lap = field(t('lap'), 132);
  const time = field(t('time'), 228);
  const best = field(t('best'), 392, 0xffd84d);
  const boost = new BoostGauge(566, 30, 132, 22);
  view.addChild(createText(t('boost'), 566, 9, 13, 0x9a9eab, '700'), boost.view);
  return {
    view,
    update() {
      const now = readings(race, player);
      position.text = `${now.place}/${race.standings.length}`;
      lap.text = now.lap;
      time.text = now.time;
      best.text = now.best;
      boost.update(now.charges, race.world.entrants[player]?.tuning.boostCharges ?? 0);
    },
  };
}

/** The essentials for one of several players: place, lap and boost. */
export function createSharedPanel(race: Race, player: number, slot: number, players: number, entry: FieldEntry): PlayerPanel {
  const view = new Container();
  const width = Math.min(232, WIDTH / players);
  view.position.set(8 + slot * width, 0);
  const name = createText(entry.livery.code, 27, HUD_HEIGHT / 2, 19, 0xffffff, '800');
  name.anchor.set(0.5);
  name.style.stroke = { color: 0x15161b, width: 4, join: 'round' };
  view.addChild(
    new Graphics()
      .roundRect(0, 7, width - 8, HUD_HEIGHT - 14, 7)
      .fill(0x24262e)
      .roundRect(4, 11, 46, HUD_HEIGHT - 22, 5)
      .fill(entry.livery.color)
      .stroke({ color: 0xffffff, width: 1.5, alpha: 0.8 }),
    name,
  );
  const position = view.addChild(createValue(58, 9, 25));
  const lap = view.addChild(createValue(112, 14, 18, 0xb9bdc9));
  // With four players there is no room for the word.
  const lapLabel = width > 200 ? `${t('lap')} ` : '';
  const boost = new BoostGauge(59, 38, width - 74, 14);
  view.addChild(boost.view);
  return {
    view,
    update() {
      const now = readings(race, player);
      position.text = `${now.place}°`;
      lap.text = lapLabel + now.lap;
      boost.update(now.charges, race.world.entrants[player]?.tuning.boostCharges ?? 0);
    },
  };
}

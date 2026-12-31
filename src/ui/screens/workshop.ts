import { Container, Graphics, type Text } from 'pixi.js';
import type { DeviceId, Lobby, MenuAction } from '../../core/lobby';
import { UPGRADE_IDS, WORKSHOP } from '../../data/championship';
import { WORLD_WIDTH } from '../../data/world';
import { DEFAULT_TUNING } from '../../data/tuning';
import { t, type TextKey } from '../../i18n';
import { CarView } from '../../render/carView';
import { createText } from '../../render/text';
import { createCar } from '../../sim/car';
import { buy, giveBack, priceOf, type Championship, type Competitor, type Purchase } from '../../sim/championship';
import { liveryOf, nameOf } from './championship';
import { COLOR, createPage, type Screen } from './common';

const CARD = { width: 430, height: 770, gap: 24, top: 170 };
const ITEMS: readonly Purchase[] = [...UPGRADE_IDS, 'boost'];
const LABELS: Record<Purchase, TextKey> = {
  speed: 'statSpeed',
  acceleration: 'statAcceleration',
  grip: 'statGrip',
  brakes: 'statBrakes',
  boost: 'boostExtra',
};

interface Bay {
  competitor: Competitor;
  /** Player number, from P1 = 0. */
  index: number;
  /** State on arrival: only what is bought now can be given back. */
  before: Competitor;
  row: number;
  ready: boolean;
  content: Container;
  shown: string;
}

/**
 * Players spend their prize money, each on their own card and all at the same time.
 * `mine`: competitors of the players in the lobby, if some play at other computers.
 */
export function createWorkshop(championship: Championship, lobby: Lobby, leave: () => void, mine?: readonly number[]): Screen {
  const view = createPage(t('workshop'), t('workshopHint'));
  const humans = championship.competitors.map((competitor, index) => ({ competitor, index })).filter(({ competitor }) => competitor.human);
  const shown = mine?.flatMap((i) => humans[i] ?? []) ?? humans;
  const total = shown.length * (CARD.width + CARD.gap) - CARD.gap;
  const bays = shown.map(({ competitor, index }, i): Bay => {
    const content = new Container();
    content.position.set((WORLD_WIDTH - total) / 2 + i * (CARD.width + CARD.gap), CARD.top);
    view.addChild(content);
    return { competitor, index, before: structuredClone(competitor), row: 0, ready: false, content, shown: '' };
  });

  const press = (device: DeviceId, action: MenuAction): void => {
    // Alone, any device will do.
    const bay = bays[bays.length === 1 ? 0 : lobby.players.findIndex((p) => p.device === device)];
    if (!bay) return;
    if (bay.ready) {
      if (action === 'back') bay.ready = false;
      return;
    }
    const item = ITEMS[bay.row];
    if (action === 'back') bay.ready = true;
    if (action === 'up' || action === 'down') bay.row = (bay.row + (action === 'down' ? 1 : -1) + ITEMS.length + 1) % (ITEMS.length + 1);
    if (action === 'left' && item) giveBack(bay.competitor, item, bay.before);
    if (action === 'right' && item) buy(bay.competitor, item);
    if (action === 'confirm') {
      if (item) buy(bay.competitor, item);
      else bay.ready = true;
    }
    if (bays.every((b) => b.ready)) leave();
  };

  return { view, press, update: () => bays.forEach(draw) };
}

function draw(bay: Bay): void {
  const { competitor, index, before, row, ready, content } = bay;
  const key = JSON.stringify([competitor, row, ready]);
  if (key === bay.shown) return;
  bay.shown = key;
  for (const child of content.removeChildren()) child.destroy({ children: true });
  const { width, height } = CARD;
  const livery = liveryOf(competitor, index);
  const add = (text: string, x: number, y: number, size: number, color = COLOR.text, anchor = 0): Text => {
    const node = createText(text, x, y, size, color);
    node.anchor.set(anchor, 0.5);
    return content.addChild(node);
  };
  content.addChild(
    new Graphics()
      .roundRect(0, 0, width, height, 16)
      .fill(COLOR.panel)
      .roundRect(0, 0, width, 66, 16)
      .fill(livery.color)
      .roundRect(0, 0, width, height, 16)
      .stroke({ color: ready ? COLOR.ready : 0xffffff, width: ready ? 6 : 2 })
      .roundRect(14, 78, width - 28, 130, 10)
      .fill(0x6b6f7d),
  );
  const name = add(nameOf(competitor, index), 22, 34, 32);
  name.style.stroke = { color: 0x15161b, width: 6, join: 'round' };
  const car = new CarView(livery, competitor.car, false);
  car.update(createCar(0, 0, 0, DEFAULT_TUNING), 0, 0, 0);
  car.view.scale.set(5.6);
  car.view.position.set(width / 2, 143);
  content.addChild(car.view);
  add(t('money'), 24, 244, 24, COLOR.muted);
  add(String(competitor.money), width - 24, 244, 34, COLOR.accent, 1);

  ITEMS.forEach((item, i) => {
    const y = 282 + i * 76;
    const active = i === row && !ready;
    const back = new Graphics().roundRect(14, y, width - 28, 68, 8).fill(active ? 0x3a3d49 : 0x2a2c35);
    if (active) back.stroke({ color: COLOR.accent, width: 2.5 });
    const [owned, had, most] =
      item === 'boost'
        ? [competitor.extraBoost, before.extraBoost, WORKSHOP.maxBoost]
        : [competitor.upgrades[item], before.upgrades[item], WORKSHOP.prices.length];
    // Filled: owned. Green: bought now, can still be given back.
    for (let k = 0; k < most; k++) {
      back.roundRect(28 + k * 34, y + 42, 28, 14, 4);
      if (k < owned) back.fill(k < had ? 0xff8a1f : COLOR.ready);
      else back.stroke({ color: 0x5b5e69, width: 2 });
    }
    content.addChild(back);
    add(t(LABELS[item]), 28, y + 22, 23);
    const price = priceOf(competitor, item);
    const canPay = price !== null && price <= competitor.money;
    add(price === null ? t('full') : String(price), width - 30, y + 34, 27, canPay ? COLOR.accent : 0x7d818e, 1);
  });
  add(t('boostNextRace'), width - 30, 282 + 4 * 76 + 57, 14, COLOR.muted, 1);

  const active = row === ITEMS.length && !ready;
  const button = new Graphics().roundRect(14, 680, width - 28, 64, 8).fill(active ? 0x3a3d49 : 0x2a2c35);
  if (active) button.stroke({ color: COLOR.accent, width: 2.5 });
  content.addChild(button);
  add(ready ? t('lobbyReady') : t('done'), width / 2, 712, 27, ready ? COLOR.ready : COLOR.text, 0.5);
}

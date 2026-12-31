import { Container, Graphics, type Text } from 'pixi.js';
import { isKeyboard, type DeviceId, type Lobby, type LobbyPlayer } from '../../core/lobby';
import { CARS, type CarStats } from '../../data/cars';
import { DIFFICULTIES } from '../../data/difficulty';
import { MAX_PLAYERS, playerLivery } from '../../data/drivers';
import { DEFAULT_TUNING } from '../../data/tuning';
import { WORLD_WIDTH } from '../../data/world';
import { t, type TextKey } from '../../i18n';
import { CarView } from '../../render/carView';
import { centred } from '../../render/overlays';
import { createText } from '../../render/text';
import { createCar } from '../../sim/car';
import type { PlayerSetup, Settings } from '../../storage/settings';
import type { DifficultyId } from '../../data/difficulty';
import type { RoomSeat } from '../../net/messages';
import { COLOR, createPage, type Screen } from './common';
import { keySetName } from './keys';

const CARD = { width: 410, height: 745, gap: 30, top: 150 };
const STATS: readonly [Exclude<keyof CarStats, 'trim'>, TextKey][] = [
  ['speed', 'statSpeed'],
  ['acceleration', 'statAcceleration'],
  ['grip', 'statGrip'],
  ['brakes', 'statBrakes'],
  ['toughness', 'statToughness'],
];
const ROWS_TOP = 496;
const ROW_HEIGHT = 47;

/** One player's place in the garage. It is redrawn only when something changes. */
class Card {
  readonly view = new Container();
  private readonly content = new Container();
  private shown = '';

  constructor(private readonly slot: number, x: number, private readonly locked: boolean) {
    this.view.position.set(x, CARD.top);
    this.view.addChild(this.content);
  }

  /** `pilot`: the player only chooses who they are in the championship. */
  update(player: LobbyPlayer | undefined, setup: PlayerSetup, device: string, confirmKey: string, invited: boolean, aids: string, pilot = false): void {
    const key = JSON.stringify([player, setup, device, invited, aids]);
    if (key === this.shown) return;
    this.shown = key;
    for (const child of this.content.removeChildren()) child.destroy({ children: true });
    const { width, height } = CARD;
    const { color } = playerLivery(this.slot, setup.color);
    const frame = new Graphics()
      .roundRect(0, 0, width, height, 16)
      .fill({ color: COLOR.panel, alpha: player ? 1 : 0.7 })
      .roundRect(0, 0, width, 66, 16)
      .fill({ color, alpha: player ? 1 : 0.3 });
    if (player) frame.roundRect(0, 0, width, height, 16).stroke({ color: player.ready ? COLOR.ready : 0xffffff, width: player.ready ? 6 : 2 });
    const code = createText(`P${this.slot + 1}`, 22, 12, 40, 0xffffff, '800');
    code.style.stroke = { color: 0x15161b, width: 6, join: 'round' };
    this.content.addChild(frame, code);

    if (!player) {
      if (this.locked) this.line(setup.name || `P${this.slot + 1}`, 230, 40, 0xffffff);
      this.line(this.locked ? t(setup.car) : t('lobbyFree'), 300, 26, COLOR.muted);
      if (invited) {
        this.line(t('lobbyJoinKeys'), 380, 26, COLOR.accent);
        this.line(t('lobbyJoinPad'), 420, 22, COLOR.accent);
      }
      return;
    }
    const name = this.line(device, 34, 19, 0xffffff);
    name.anchor.set(1, 0.5);
    name.x = width - 18;
    name.style.stroke = { color: 0x15161b, width: 4, join: 'round' };

    const preview = new CarView(playerLivery(this.slot, setup.color), setup.car, false);
    preview.update(createCar(0, 0, 0, DEFAULT_TUNING), 0, 0, 0);
    preview.view.scale.set(6);
    preview.view.position.set(width / 2, 150);
    this.content.addChild(new Graphics().roundRect(14, 78, width - 28, 140, 10).fill(0x6b6f7d), preview.view);
    this.line(t(`${setup.car}Text`), 238, 21, COLOR.muted);
    this.drawStats(CARS[setup.car]);

    const values = [setup.name || t('noName'), t(setup.car), '', aids];
    [t(pilot ? 'pilot' : 'name'), t('car'), t('color'), t('aids')].forEach((label, row) => {
      const y = ROWS_TOP + row * ROW_HEIGHT;
      const active = row === player.row && !player.ready;
      const back = new Graphics().roundRect(14, y, width - 28, ROW_HEIGHT - 5, 8).fill({ color: active ? 0x3a3d49 : 0x2a2c35 });
      if (active) back.stroke({ color: COLOR.accent, width: 2.5 });
      const text = player.writing && row === 0 ? `${setup.name}_` : row === 0 && !pilot ? values[0] : null;
      const value = createText(text ?? (active ? `◀ ${values[row]} ▶` : (values[row] ?? '')), width - 28, y + 21, 21, COLOR.accent);
      value.anchor.set(1, 0.5);
      const caption = createText(label, 28, y + 21, 21);
      caption.anchor.set(0, 0.5);
      this.content.addChild(back, caption, value);
      if (row === 2) {
        value.text = active ? '◀                ▶' : '';
        this.content.addChild(new Graphics().roundRect(width - 132, y + 8, 76, 25, 6).fill(color).stroke({ color: 0xffffff, width: 1.5 }));
      }
    });
    if (player.writing) {
      const [first, second] = isKeyboard(player.device) ? [t('writeKeys'), t('writeKeysEnd')] : [t('writePad'), t('writePadEnd')];
      this.line(first, 700, 17, COLOR.accent);
      this.line(second, 724, 17, COLOR.accent);
    } else if (player.ready) this.line(t('lobbyReady'), 712, 30, COLOR.ready);
    else if (confirmKey === '') this.line(t('choosing'), 712, 21, COLOR.muted);
    else this.line(`${confirmKey} ${t(player.row === 0 && !pilot ? 'toWrite' : 'lobbyToStart')}`, 712, 21, COLOR.accent);
  }

  private drawStats(stats: CarStats): void {
    STATS.forEach(([key, label], i) => {
      const y = 282 + i * 42;
      const bar = new Graphics();
      for (let k = 0; k < 10; k++) bar.roundRect(196 + k * 19.5, y + 5, 16, 16, 3).fill(k < stats[key] ? 0xff8a1f : 0x3a3d49);
      this.content.addChild(createText(t(label), 24, y, 21, COLOR.muted), bar);
    });
  }

  private line(text: string, y: number, size: number, color: number): Text {
    const node = createText(text, CARD.width / 2, y, size, color);
    node.anchor.set(0.5);
    this.content.addChild(node);
    return node;
  }
}

/** The garage shared with other computers. */
export interface SharedGarage {
  /** Number of this computer: places follow the numbers. */
  you: () => number;
  others: () => readonly RoomSeat[];
  nameOf: (owner: number) => string;
  difficulty: () => DifficultyId;
  /** What there is to know about the connection. */
  note: () => string;
}

/** Players join with their device, then each chooses car, colour and driving aids. */
export function createGarageScreen(
  lobby: Lobby,
  settings: Settings,
  padName: (index: number) => string,
  go: { start: () => void; back: () => void },
  shared: SharedGarage | null = null,
): Screen {
  const { locked, roster } = lobby;
  const count = roster?.length ?? locked ?? MAX_PLAYERS;
  const fixed = roster !== null || locked !== null;
  const view = createPage(t(fixed ? 'whoDrives' : 'garage'), t(roster ? 'roomPilotHint' : shared ? 'garageHintShared' : locked === null ? 'garageHint' : 'whoDrivesHint'));
  const total = count * (CARD.width + CARD.gap) - CARD.gap;
  const cards = Array.from({ length: count }, (_, i) => new Card(i, (WORLD_WIDTH - total) / 2 + i * (CARD.width + CARD.gap), fixed));
  const lights = centred(t('lobbyHintLights'), 935, 21, COLOR.muted);
  const warning = centred('', 970, 21, COLOR.muted);
  const note = centred('', 1002, 22, COLOR.accent);
  view.addChild(...cards.map((c) => c.view), lights, warning, note);

  const deviceName = (device: DeviceId): string => {
    if (device === 'wasd' || device === 'arrows') return `${t('keyboard')}: ${keySetName(settings.keys[device])}`;
    const name = padName(Number(device.slice(3)));
    return name.length > 26 ? `${name.slice(0, 25)}…` : name;
  };
  const confirmKey = (device: DeviceId): string =>
    device === 'wasd' ? t('boostWasd') : device === 'arrows' ? t('boostArrows') : 'A / ✕';

  return {
    view,
    press: (device, action) => {
      const result = lobby.press(device, action);
      if (result === 'go') go.start();
      if (result === 'leave') go.back();
    },
    update: () => {
      const { steering, braking } = DIFFICULTIES[shared?.difficulty() ?? settings.difficulty].assist;
      const offered = steering > 0 || braking > 0;
      const others = shared?.others() ?? [];
      const before = others.filter(({ owner }) => owner < (shared?.you() ?? 0));
      const after = others.slice(before.length);
      const seated = others.length + lobby.players.length;
      cards.forEach((card, place) => {
        // In a running championship everybody stands at the place of their driver; otherwise as they came.
        const slot = roster ? lobby.players.findIndex(({ pick }) => pick === place) : place - before.length;
        const away = roster ? others.find(({ pick }) => pick === place) : place < before.length ? before[place] : after[slot - lobby.players.length];
        const player = away && slot < 0 ? undefined : roster || !away ? lobby.players[slot] : undefined;
        const own = settings.players[player ? slot : place];
        const human = roster?.[place];
        const setup = human ? { ...human, aids: (player ? own : away)?.aids ?? human.aids } : (away ?? own);
        if (!setup) return;
        const aids = offered ? t(setup.aids ? 'aidsOn' : 'aidsOff') : t('aidsNone');
        if (away && !player) card.update({ device: 'pad0', ready: away.ready, row: -1, writing: false, pick: null }, setup, shared?.nameOf(away.owner) ?? '', '', false, aids, roster !== null);
        else card.update(player, setup, player ? deviceName(player.device) : '', player ? confirmKey(player.device) : '', roster ? seated < count : place === seated, aids, roster !== null);
      });
      note.text = shared?.note() ?? '';
      const sameKeyboard = lobby.players.filter((p) => isKeyboard(p.device)).length > 1;
      warning.text = sameKeyboard ? t('lobbyHintKeyboard') : '';
    },
  };
}

import { Container, Graphics, type Text } from 'pixi.js';
import { isKeyboard, type DeviceId, type Lobby } from '../core/lobby';
import { DIFFICULTIES } from '../data/difficulty';
import { PLAYER_LIVERIES, type Livery } from '../data/drivers';
import { DEFAULT_TUNING } from '../data/tuning';
import { WORLD_HEIGHT, WORLD_WIDTH } from '../data/world';
import { t, type TextKey } from '../i18n';
import { createCar } from '../sim/car';
import type { Settings } from '../storage/settings';
import { CarView } from './carView';
import { audioText, centred, engineText } from './overlays';
import { createText } from './text';

const CARD = { width: 360, height: 400, gap: 28, top: 230 };
const LENGTH_TEXT: Record<number, TextKey> = { 5: 'raceShort', 10: 'raceMedium', 15: 'raceLong' };
const YELLOW = 0xffd84d;
const GREY = 0xb9bdc9;

/** One player's place: free, joined or ready. */
class Card {
  readonly view = new Container();
  private readonly frame = new Graphics();
  private readonly car = new Container();
  private readonly lines: Text[];
  private shown = '';

  constructor(private readonly livery: Livery, x: number) {
    this.view.position.set(x, CARD.top);
    const code = createText(livery.code, 24, 14, 40, 0xffffff, '800');
    code.style.stroke = { color: 0x15161b, width: 6, join: 'round' };
    const preview = new CarView(livery, false);
    preview.update(createCar(0, 0, 0, DEFAULT_TUNING), 0, 0, 0);
    this.car.addChild(preview.view);
    this.car.scale.set(4.4);
    this.car.position.set(CARD.width / 2, 138);
    this.lines = [225, 262, 312, 350].map((y) => {
      const line = createText('', CARD.width / 2, y, 22);
      line.anchor.set(0.5);
      return line;
    });
    this.view.addChild(this.frame, code, this.car, ...this.lines);
  }

  update(state: 'free' | 'joined' | 'ready', texts: readonly string[]): void {
    this.lines.forEach((line, i) => (line.text = texts[i] ?? ''));
    if (state === this.shown) return;
    this.shown = state;
    const { width, height } = CARD;
    this.frame.clear().roundRect(0, 0, width, height, 16).fill({ color: 0x22242c, alpha: state === 'free' ? 0.7 : 1 });
    this.frame.roundRect(0, 0, width, 68, 16).fill({ color: this.livery.color, alpha: state === 'free' ? 0.35 : 1 });
    if (state !== 'free') {
      this.frame.roundRect(0, 0, width, height, 16).stroke({ color: state === 'ready' ? 0x5fe07a : 0xffffff, width: state === 'ready' ? 6 : 3 });
    }
    this.car.alpha = state === 'free' ? 0.25 : 1;
    this.lines.forEach((line) => (line.style.fill = state === 'free' ? GREY : 0xffffff));
    if (this.lines[3]) this.lines[3].style.fill = state === 'ready' ? 0x5fe07a : YELLOW;
  }
}

/** Screen where players join with their device and choose the race. */
export class LobbyView {
  readonly view = new Container();
  private readonly cards: Card[];
  private readonly choices: Text[];
  private readonly hint = centred('', 985, 21, GREY);

  constructor(
    private readonly lobby: Lobby,
    private readonly settings: Settings,
    private readonly padName: (index: number) => string,
  ) {
    const total = PLAYER_LIVERIES.length * (CARD.width + CARD.gap) - CARD.gap;
    this.cards = PLAYER_LIVERIES.map((livery, i) => new Card(livery, (WORLD_WIDTH - total) / 2 + i * (CARD.width + CARD.gap)));
    this.choices = [
      centred('', 705, 32, YELLOW),
      centred('', 757, 32, YELLOW),
      centred('', 812, 21, GREY),
    ];
    const title = centred(t('lobbyTitle'), 150, 68);
    title.style.fontWeight = '800';
    this.view.addChild(
      new Graphics().rect(0, 0, WORLD_WIDTH, WORLD_HEIGHT).fill({ color: 0x101116, alpha: 0.86 }),
      title,
      ...this.cards.map((c) => c.view),
      ...this.choices,
      centred(t('lobbyHintJoin'), 885, 21, GREY),
      centred(t('lobbyHintLights'), 918, 21, GREY),
      centred(t('lobbyHintBack'), 951, 21, GREY),
      this.hint,
    );
  }

  update(): void {
    const { settings, lobby } = this;
    const { steering, braking } = DIFFICULTIES[settings.difficulty].assist;
    const offered = steering > 0 || braking > 0;
    this.cards.forEach((card, slot) => {
      const player = lobby.players[slot];
      if (!player) {
        // Only the next free place invites to join.
        const next = slot === lobby.players.length;
        card.update('free', next ? [t('lobbyFree'), '', t('lobbyJoinKeys'), t('lobbyJoinPad')] : [t('lobbyFree')]);
        return;
      }
      const aids = !offered ? t('aidsNone') : `◀ ${t(settings.aids[slot] ? 'aidsOn' : 'aidsOff')} ▶`;
      const action = player.ready ? t('lobbyReady') : `${this.confirmKey(player.device)} ${t('lobbyConfirm')}`;
      card.update(player.ready ? 'ready' : 'joined', [this.deviceName(player.device), '', `${t('aids')}: ${aids}`, action]);
    });
    const length = LENGTH_TEXT[settings.laps];
    const [difficulty, laps, sound] = this.choices;
    if (difficulty) difficulty.text = `▲ ▼   ${t('difficulty')}: ${t(settings.difficulty)}`;
    if (laps) laps.text = `L  /  Y △   ${t('laps')}: ${settings.laps}${length ? ` (${t(length)})` : ''}`;
    if (sound) sound.text = `M: ${audioText(settings.audio)}        N: ${engineText(settings.engine)}`;
    const shared = lobby.players.filter((p) => isKeyboard(p.device)).length > 1;
    this.hint.text = shared ? t('lobbyHintKeyboard') : '';
  }

  private deviceName(device: DeviceId): string {
    if (device === 'wasd') return t('deviceWasd');
    if (device === 'arrows') return t('deviceArrows');
    const name = this.padName(Number(device.slice(3)));
    return name.length > 26 ? `${name.slice(0, 25)}…` : name;
  }

  private confirmKey(device: DeviceId): string {
    if (device === 'wasd') return t('boostWasd');
    return device === 'arrows' ? t('boostArrows') : 'A / ✕';
  }
}

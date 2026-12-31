import { BitmapText, Container, Graphics, Text } from 'pixi.js';
import { HUD_HEIGHT, WORLD_HEIGHT, WORLD_WIDTH } from '../data/world';
import { t } from '../i18n';
import type { Entrant } from '../sim/world';
import { HELP_AREA } from './trackView';

const FONT = 'Helvetica Neue, Arial, sans-serif';

export function formatTime(seconds: number | null): string {
  if (seconds === null) return '-:--.--';
  const hundredths = Math.floor(seconds * 100 + 1e-6);
  const minutes = Math.floor(hundredths / 6000);
  const rest = hundredths % 6000;
  const pad = (n: number): string => String(n).padStart(2, '0');
  return `${minutes}:${pad(Math.floor(rest / 100))}.${pad(rest % 100)}`;
}

export class Hud {
  readonly view = new Container();
  private readonly lap: BitmapText;
  private readonly time: BitmapText;
  private readonly last: BitmapText;
  private readonly best: BitmapText;
  private readonly speed: BitmapText;
  private readonly boost = new Graphics();
  private boostKey = '';
  private readonly controller: Text;
  private readonly controllerLabel: Text;

  constructor(private readonly boostTotal: () => number) {
    this.view.addChild(new Graphics().rect(0, 0, WORLD_WIDTH, HUD_HEIGHT).fill(0x15161b));
    this.lap = this.field(t('lap'), 40, 0xffffff);
    this.time = this.field(t('time'), 190, 0xffffff);
    this.last = this.field(t('last'), 430, 0xffffff);
    this.best = this.field(t('best'), 670, 0xffd84d);
    this.controllerLabel = this.label(t('controller'), 1010);
    this.controller = new Text({
      text: '',
      style: { fontFamily: FONT, fontSize: 19, fontWeight: '600', fill: 0xffffff },
      resolution: 2,
    });
    this.controller.position.set(1010, 31);
    this.view.addChild(this.controller);
    this.speed = this.field(t('speed'), 1440, 0xffffff);
    this.label(t('boost'), 1650);
    this.boost.position.set(1650, 30);
    this.view.addChild(this.boost);
  }

  update({ car, lap }: Entrant, controller: string | null): void {
    this.controllerLabel.visible = controller !== null;
    // Setting the same text again is free; a new one redraws the texture.
    this.controller.text = (controller ?? '').slice(0, 36);
    this.lap.text = String(Math.max(lap.completed, 0) + 1);
    this.time.text = formatTime(lap.time);
    this.last.text = formatTime(lap.last);
    this.best.text = formatTime(lap.best);
    this.speed.text = String(Math.round(Math.hypot(car.vx, car.vy)));
    this.drawBoost(car.boostCharges, this.boostTotal());
  }

  private drawBoost(charges: number, total: number): void {
    const key = `${charges}/${total}`;
    if (key === this.boostKey) return;
    this.boostKey = key;
    this.boost.clear();
    for (let i = 0; i < total; i++) {
      this.boost.poly([i * 34, 0, i * 34 + 24, 0, i * 34 + 30, 11, i * 34 + 24, 22, i * 34, 22, i * 34 + 6, 11]);
      if (i < charges) this.boost.fill(0xff8a1f);
      else this.boost.stroke({ color: 0x5b5e69, width: 2 });
    }
  }

  private label(text: string, x: number): Text {
    const label = new Text({
      text,
      style: { fontFamily: FONT, fontSize: 13, fontWeight: '700', fill: 0x9a9eab, letterSpacing: 1.5 },
      resolution: 2,
    });
    label.position.set(x, 9);
    return this.view.addChild(label);
  }

  private field(text: string, x: number, color: number): BitmapText {
    this.label(text, x);
    const value = new BitmapText({
      text: '',
      style: { fontFamily: FONT, fontSize: 30, fontWeight: '700', fill: color },
    });
    value.position.set(x, 24);
    this.view.addChild(value);
    return value;
  }
}

function centredText(text: string, y: number, fontSize: number, color: number): Text {
  const line = new Text({
    text,
    style: { fontFamily: FONT, fontSize, fontWeight: '600', fill: color },
    resolution: 2,
  });
  line.anchor.set(0.5);
  line.position.set(WORLD_WIDTH / 2, y);
  return line;
}

export function createHelp(): Container {
  const help = new Container();
  const lines = [t('helpDrive'), t('helpBoost'), t('helpPadDrive'), t('helpPadBoost')];
  // The gap separates keyboard from controller.
  const offsets = [-80, -40, 28, 68];
  lines.forEach((text, i) => {
    help.addChild(centredText(text, HELP_AREA.y + (offsets[i] ?? 0), 25, 0x4a2f18));
  });
  return help;
}

export function createPauseOverlay(): Container {
  const overlay = new Container();
  overlay.addChild(
    new Graphics().rect(0, 0, WORLD_WIDTH, WORLD_HEIGHT).fill({ color: 0x0d0e12, alpha: 0.55 }),
    centredText(t('paused'), WORLD_HEIGHT / 2 - 20, 90, 0xffffff),
    centredText(t('pausedHint'), WORLD_HEIGHT / 2 + 56, 28, 0xffffff),
  );
  overlay.visible = false;
  return overlay;
}

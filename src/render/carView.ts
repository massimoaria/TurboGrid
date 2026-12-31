import { Container, Graphics, Text } from 'pixi.js';
import type { CarId } from '../data/cars';
import type { Livery } from '../data/drivers';
import { HUD_HEIGHT, WORLD_WIDTH } from '../data/world';
import type { CarState } from '../sim/car';
import { clamp } from '../sim/math';
import { drawShell } from './carShapes';
import { createText } from './text';

/** Largest visual angle of the front wheels (rad). */
const WHEEL_ANGLE = 0.45;
const TYRE = 0x17181c;

function wheel(length: number, width: number): Graphics {
  return new Graphics()
    .roundRect(-length / 2, -width / 2, length, width, 1.5)
    .fill(TYRE)
    .rect(-length / 2 + 2, -0.5, length - 4, 1)
    .fill({ color: 0xffffff, alpha: 0.16 });
}

function createMarker(code: string, color: number): Container {
  const marker = new Container();
  const label = new Text({
    text: code,
    style: { fontFamily: 'Helvetica Neue, Arial, sans-serif', fontSize: 14, fontWeight: '800', fill: 0xffffff },
    resolution: 3,
  });
  label.anchor.set(0.5);
  const plate = new Graphics()
    .roundRect(-14, -9, 28, 18, 5)
    .fill(color)
    .stroke({ color: 0xffffff, width: 1.5 })
    .poly([-5, 10, 5, 10, 0, 16])
    .fill(0xffffff);
  marker.addChild(plate, label);
  return marker;
}

/** Single-seater seen from above, 40 × 18 u, nose towards +x. */
export class CarView {
  readonly view = new Container();
  private readonly shadow: Graphics;
  private readonly body = new Container();
  private readonly frontWheels: Graphics[] = [];
  private readonly brakeLight: Graphics;
  private readonly flame: Graphics;

  private readonly marker: Container | null = null;
  /** Short message for the human who drives this car. */
  private readonly notice: Text | null = null;

  /** `isPlayer` marks a human's car: outline and tag, so it stands out in the pack. */
  constructor({ color, accent, code }: Livery, model: CarId, isPlayer: boolean) {
    this.shadow = new Graphics()
      .roundRect(-19, -8.5, 38, 17, 5)
      .fill({ color: 0x000000, alpha: 0.3 });

    if (isPlayer) {
      this.body.addChild(
        new Graphics()
          .roundRect(-23, -12, 46, 24, 8)
          .fill({ color: 0xffffff, alpha: 0.22 })
          .stroke({ color: 0xffffff, width: 2, alpha: 0.95 }),
      );
      this.marker = createMarker(code, color);
      this.notice = createText('', 0, 0, 18, 0xffffff, '800');
      this.notice.style.stroke = { color: 0x15161b, width: 6, join: 'round' };
      this.notice.anchor.set(0.5);
    }

    this.flame = new Graphics()
      .poly([-20, -3.4, -40, 0, -20, 3.4])
      .fill({ color: 0xff8a1f, alpha: 0.9 })
      .poly([-20, -1.8, -31, 0, -20, 1.8])
      .fill(0xfff2b0);
    this.body.addChild(this.flame);

    for (const side of [-1, 1]) {
      const rear = wheel(10, 5);
      rear.position.set(-12, side * 6.5);
      const front = wheel(8.5, 4.2);
      front.position.set(10.5, side * 6.9);
      this.frontWheels.push(front);
      this.body.addChild(rear, front);
    }

    const shell = new Graphics();
    drawShell(shell, model, color, accent);

    this.brakeLight = new Graphics().roundRect(-21, -3, 2.4, 6, 1).fill(0xff2020);
    this.body.addChild(shell, this.brakeLight);
    this.view.addChild(this.shadow, this.body);
    if (this.marker) this.view.addChild(this.marker);
    if (this.notice) this.view.addChild(this.notice);
  }

  /** Shows a message next to the car, or removes it if empty. */
  notify(message: string): void {
    if (this.notice) this.notice.text = message;
  }

  update(car: CarState, x: number, y: number, heading: number): void {
    this.body.position.set(x, y);
    this.body.rotation = heading;
    // The light is fixed: the shadow keeps its direction whatever the car's heading.
    this.shadow.position.set(x + 3, y + 4);
    this.shadow.rotation = heading;
    for (const w of this.frontWheels) w.rotation = car.steer * WHEEL_ANGLE;
    this.marker?.position.set(x, y - 32);
    if (this.notice?.text) {
      // Kept inside the screen, and below the top strip.
      const half = this.notice.width / 2 + 8;
      const above = y - 58 > HUD_HEIGHT + 14;
      this.notice.position.set(clamp(x, half, WORLD_WIDTH - half), above ? y - 58 : y + 36);
    }
    // Blinks while it cannot be hit, after being put back on track.
    this.body.alpha = car.immunity > 0 ? 0.55 + 0.35 * Math.sin(car.immunity * 25) : 1;
    this.brakeLight.visible = car.braking;
    this.flame.visible = car.boostLeft > 0;
    // Flicker derived from the simulation, so it needs no clock.
    this.flame.scale.x = 0.85 + 0.25 * Math.sin(car.boostLeft * 90);
  }
}

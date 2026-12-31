import { Container, Graphics } from 'pixi.js';
import type { CarState } from '../sim/car';

/** Largest visual angle of the front wheels (rad). */
const WHEEL_ANGLE = 0.45;
const TYRE = 0x17181c;
const DARK = 0x24262c;

function wheel(length: number, width: number): Graphics {
  return new Graphics()
    .roundRect(-length / 2, -width / 2, length, width, 1.5)
    .fill(TYRE)
    .rect(-length / 2 + 2, -0.5, length - 4, 1)
    .fill({ color: 0xffffff, alpha: 0.16 });
}

/** Single-seater seen from above, 40 × 18 u, nose towards +x. */
export class CarView {
  readonly view = new Container();
  private readonly shadow: Graphics;
  private readonly body = new Container();
  private readonly frontWheels: Graphics[] = [];
  private readonly brakeLight: Graphics;
  private readonly flame: Graphics;

  constructor(color: number, accent: number) {
    this.shadow = new Graphics()
      .roundRect(-19, -8.5, 38, 17, 5)
      .fill({ color: 0x000000, alpha: 0.3 });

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

    const shell = new Graphics()
      // suspension arms
      .rect(9.6, -6, 1.6, 12)
      .fill(DARK)
      .rect(-12.8, -5.5, 1.6, 11)
      .fill(DARK)
      // front and rear wings
      .roundRect(16, -8.6, 3.6, 17.2, 1.2)
      .fill(accent)
      .roundRect(-20, -7.6, 4.4, 15.2, 1.2)
      .fill(accent)
      // floor, side pods, nose
      .poly([-16, -3, -10, -3.4, -6, -5.6, 2, -5.6, 6, -3, 18, -1.5, 18, 1.5, 6, 3, 2, 5.6, -6, 5.6, -10, 3.4, -16, 3])
      .fill(color)
      .poly([-16, -0.9, 18, -0.6, 18, 0.6, -16, 0.9])
      .fill({ color: accent, alpha: 0.9 })
      // cockpit, helmet, halo
      .ellipse(1, 0, 5, 2.7)
      .fill(DARK)
      .circle(0, 0, 2.2)
      .fill(0xffe14d)
      .ellipse(1.6, 0, 4.4, 2.9)
      .stroke({ color: DARK, width: 0.8 });

    this.brakeLight = new Graphics().roundRect(-21, -3, 2.4, 6, 1).fill(0xff2020);
    this.body.addChild(shell, this.brakeLight);
    this.view.addChild(this.shadow, this.body);
  }

  update(car: CarState, x: number, y: number, heading: number): void {
    this.body.position.set(x, y);
    this.body.rotation = heading;
    // The light is fixed: the shadow keeps its direction whatever the car's heading.
    this.shadow.position.set(x + 3, y + 4);
    this.shadow.rotation = heading;
    for (const w of this.frontWheels) w.rotation = car.steer * WHEEL_ANGLE;
    this.brakeLight.visible = car.braking;
    this.flame.visible = car.boostLeft > 0;
    // Flicker derived from the simulation, so it needs no clock.
    this.flame.scale.x = 0.85 + 0.25 * Math.sin(car.boostLeft * 90);
  }
}

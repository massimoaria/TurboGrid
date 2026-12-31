import { Graphics, RenderTexture, Sprite, type Renderer } from 'pixi.js';
import { WORLD_HEIGHT, WORLD_WIDTH } from '../data/world';
import type { CarState } from '../sim/car';

/** Sideways speed at which tyres start to leave marks (u/s). */
const SLIDE_MIN = 18;
const SLIDE_FULL = 110;
/** Longer than any distance covered in a frame: the car was moved, not driven. */
const MAX_SEGMENT = 60;
const REAR_AXLE = -12;
const REAR_TRACK = 6.5;

type WheelPair = [number, number, number, number];

/** Persistent tyre marks, accumulated in one texture: their cost does not grow with time. */
export class SkidMarks {
  readonly view: Sprite;
  private readonly texture = RenderTexture.create({ width: WORLD_WIDTH, height: WORLD_HEIGHT });
  private readonly brush = new Graphics();
  private readonly previous = new Map<CarState, WheelPair>();

  /** `includes` selects the cars to follow: those on the bridge leave their marks on it. */
  constructor(private readonly renderer: Renderer, private readonly includes: (index: number) => boolean) {
    this.view = new Sprite(this.texture);
  }

  /** Call once per rendered frame. */
  update(cars: readonly CarState[]): void {
    this.brush.clear();
    let dirty = false;
    for (const [index, car] of cars.entries()) {
      const onTarmac = car.surface === 'asphalt' || car.surface === 'curb';
      if (!onTarmac || !this.includes(index) || car.slide < SLIDE_MIN) {
        this.previous.delete(car);
        continue;
      }
      const cos = Math.cos(car.heading);
      const sin = Math.sin(car.heading);
      const at = (side: number): [number, number] => [
        car.x + REAR_AXLE * cos - side * REAR_TRACK * sin,
        car.y + REAR_AXLE * sin + side * REAR_TRACK * cos,
      ];
      const now: WheelPair = [...at(-1), ...at(1)];
      const before = this.previous.get(car);
      this.previous.set(car, now);
      if (!before || Math.hypot(now[0] - before[0], now[1] - before[1]) > MAX_SEGMENT) continue;
      const alpha = 0.12 + 0.38 * Math.min(1, (car.slide - SLIDE_MIN) / (SLIDE_FULL - SLIDE_MIN));
      this.brush
        .moveTo(before[0], before[1])
        .lineTo(now[0], now[1])
        .moveTo(before[2], before[3])
        .lineTo(now[2], now[3])
        .stroke({ color: 0x101014, width: 3.6, alpha });
      dirty = true;
    }
    if (dirty) this.renderer.render({ container: this.brush, target: this.texture, clear: false });
  }

  destroy(): void {
    this.brush.destroy();
    this.texture.destroy(true);
  }
}

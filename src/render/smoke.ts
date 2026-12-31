import { Container, Graphics } from 'pixi.js';

const POOL_SIZE = 90;
const LIFE = 1.3;
/** Puffs per second for each car at full strength. */
const RATE = 14;

interface Puff {
  view: Graphics;
  age: number;
  vx: number;
  vy: number;
}

/** Engine smoke. Puffs are created once and reused. */
export class Smoke {
  readonly view = new Container();
  private readonly puffs: Puff[];
  private next = 0;
  private seconds = 1 / 60;

  constructor() {
    this.puffs = Array.from({ length: POOL_SIZE }, () => {
      const view = new Graphics().circle(0, 0, 7).fill(0xdcdde2);
      view.visible = false;
      this.view.addChild(view);
      return { view, age: LIFE, vx: 0, vy: 0 };
    });
  }

  /** Call every frame for each smoking car. */
  emit(x: number, y: number, strength: number): void {
    if (Math.random() > RATE * strength * this.seconds) return;
    const puff = this.puffs[this.next] as Puff;
    this.next = (this.next + 1) % POOL_SIZE;
    puff.age = 0;
    puff.vx = 8 + Math.random() * 16;
    puff.vy = -14 - Math.random() * 16;
    puff.view.position.set(x + Math.random() * 8 - 4, y + Math.random() * 8 - 4);
    puff.view.visible = true;
  }

  update(seconds: number): void {
    this.seconds = seconds;
    for (const puff of this.puffs) {
      if (!puff.view.visible) continue;
      puff.age += seconds;
      const life = puff.age / LIFE;
      puff.view.visible = life < 1;
      puff.view.x += puff.vx * seconds;
      puff.view.y += puff.vy * seconds;
      puff.view.scale.set(0.5 + 1.6 * life);
      puff.view.alpha = 0.6 * (1 - life);
    }
  }
}

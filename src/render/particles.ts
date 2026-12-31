import { Container, Sprite, type Texture } from 'pixi.js';
import { EFFECTS } from '../data/effects';

interface Look {
  texture: Texture;
  color: number;
  /** Seconds. */
  life: number;
  /** Diameter at birth and at the end (u). */
  size: readonly [from: number, to: number];
  alpha: number;
  vx: number;
  vy: number;
  /** Share of the speed lost each second. */
  drag?: number;
  /** Added to the vertical speed each second. */
  fall?: number;
  spin?: number;
  /** Drawn long, in the direction it flies. */
  streak?: number;
}

interface Particle {
  sprite: Sprite;
  look: Look | null;
  age: number;
  vx: number;
  vy: number;
}

/** A fixed set of sprites used over and over: nothing is created during a race. */
class Pool {
  readonly view = new Container();
  private readonly items: Particle[];
  private next = 0;

  constructor(size: number, texture: Texture) {
    this.items = Array.from({ length: size }, () => {
      const sprite = new Sprite({ texture, anchor: 0.5, visible: false });
      this.view.addChild(sprite);
      return { sprite, look: null, age: 0, vx: 0, vy: 0 };
    });
  }

  add(x: number, y: number, look: Look): void {
    const p = this.items[this.next] as Particle;
    this.next = (this.next + 1) % this.items.length;
    Object.assign(p, { look, age: 0, vx: look.vx, vy: look.vy });
    const { sprite } = p;
    sprite.texture = look.texture;
    sprite.tint = look.color;
    sprite.rotation = look.streak ? Math.atan2(look.vy, look.vx) : Math.random() * 6;
    sprite.position.set(x, y);
    sprite.visible = true;
    this.draw(p, look);
  }

  update(seconds: number): void {
    for (const p of this.items) {
      const { look, sprite } = p;
      if (!look) continue;
      p.age += seconds;
      if (p.age >= look.life) {
        p.look = null;
        sprite.visible = false;
        continue;
      }
      const keep = Math.exp(-(look.drag ?? 0) * seconds);
      p.vx *= keep;
      p.vy = p.vy * keep + (look.fall ?? 0) * seconds;
      sprite.x += p.vx * seconds;
      sprite.y += p.vy * seconds;
      if (look.spin) sprite.rotation += look.spin * seconds;
      this.draw(p, look);
    }
  }

  private draw({ sprite, age }: Particle, look: Look): void {
    const t = age / look.life;
    const size = look.size[0] + (look.size[1] - look.size[0]) * Math.sqrt(t);
    sprite.width = size * (look.streak ?? 1);
    // Turning confetti show their edge
    sprite.height = look.spin ? size * (0.25 + 0.75 * Math.abs(Math.cos(age * look.spin))) : size;
    sprite.alpha = look.alpha * (1 - t);
  }
}

/** Everything short-lived: smoke, dust, water, sparks, flames, confetti. */
export class Particles {
  /** Goes above the cars. */
  readonly view = new Container();
  private readonly matter: Pool;
  private readonly light: Pool;

  constructor(texture: Texture, private readonly share: number) {
    this.matter = new Pool(EFFECTS.pool, texture);
    this.light = new Pool(EFFECTS.lightPool, texture);
    this.light.view.blendMode = 'add';
    this.view.addChild(this.matter.view, this.light.view);
  }

  emit(x: number, y: number, look: Look, glowing = false): void {
    (glowing ? this.light : this.matter).add(x, y, look);
  }

  /** How many particles are due in this frame for a given rate. */
  due(rate: number, seconds: number): number {
    return Math.floor(rate * this.share * seconds + Math.random());
  }

  update(seconds: number): void {
    this.matter.update(seconds);
    this.light.update(seconds);
  }
}

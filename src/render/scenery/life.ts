import { Container, Graphics, Sprite, type Texture } from 'pixi.js';
import type { ThemeId } from '../../data/tracks/types';
import { WEATHER, type WeatherId } from '../../data/weather';
import { HUD_HEIGHT, WORLD_HEIGHT, WORLD_WIDTH } from '../../data/world';
import { textures } from '../textures';
import type { Point } from './site';

type Move = (time: number) => void;
const random = (from: number, to: number): number => from + (to - from) * Math.random();
const TAU = Math.PI * 2;
/** Scatters numbers over 0..1. */
const hash = (n: number): number => Math.abs(Math.sin(n * 12.9898) * 43758.5453) % 1;

/** What moves around a track. Decoration only: it knows nothing about the race. */
export class Life {
  /** On the ground, below the cars. */
  readonly ground = new Container();
  /** Above the cars: clouds, birds, snow. */
  readonly sky = new Container();
  /** What the night darkens; the lights are apart. */
  private readonly things = new Container();
  private readonly lights = new Container();
  /** Birds, clouds and ash: left out with reduced details. The weather is not. */
  private readonly air = new Container();
  private readonly weather = new Container();
  private readonly weatherMoves: Move[] = [];
  private readonly skyLights = new Container();
  private readonly moves: Move[] = [];
  private time = random(0, 100);
  private calm = false;

  constructor() {
    for (const layer of [this.lights, this.skyLights]) layer.blendMode = 'add';
    this.ground.addChild(this.things, this.lights);
    this.air.addChild(this.skyLights);
    // Nothing falls on the bars beside the world.
    const clip = new Graphics().rect(0, HUD_HEIGHT, WORLD_WIDTH, WORLD_HEIGHT - HUD_HEIGHT).fill(0xffffff);
    this.sky.addChild(this.air, this.weather, clip);
    this.sky.mask = clip;
  }

  update(seconds: number, full: boolean, calm: boolean): void {
    this.calm = calm;
    this.time += seconds;
    this.air.visible = full;
    for (const move of this.weatherMoves) move(this.time);
    if (full) for (const move of this.moves) move(this.time);
  }

  /** Under the same light as the ground, which has a veil over it. */
  dim({ color, alpha }: { color: number; alpha: number }): void {
    const mix = (shift: number): number => Math.round(255 * (1 - alpha) + ((color >> shift) & 255) * alpha) << shift;
    this.things.tint = mix(16) | mix(8) | mix(0);
  }

  /** Adds anything that moves; `move` gets the time in seconds. */
  add(view: Container, move: Move): void {
    this.things.addChild(view);
    this.moves.push(move);
  }

  /** People who stand up in turn, and now and then a camera flash. */
  crowd(seats: readonly { x: number; y: number; color: number }[], angle: number): void {
    const [ux, uy] = [Math.sin(angle), -Math.cos(angle)];
    const people = seats.map(({ x, y, color }) => ({ x, y, sprite: this.sprite(textures().dot, x, y, 5.2, 5.2, color) }));
    const phase = random(0, TAU);
    this.moves.push((time) => {
      for (const { x, y, sprite } of people) {
        const wave = Math.max(0, Math.sin((x * -uy + y * ux) * 0.022 - time * 1.7 + phase) - 0.72) * 14;
        sprite.position.set(x + ux * wave, y + uy * wave);
      }
    });
    const flash = this.sprite(textures().glow, 0, 0, 34, 34, 0xffffff, this.lights);
    let next = 0;
    this.moves.push((time) => {
      if (this.calm) flash.alpha = 0;
      else if (time > next) {
        next = time + random(0.5, 2.6);
        const seat = seats[Math.floor(Math.random() * seats.length)];
        if (seat) flash.position.set(seat.x, seat.y);
        flash.alpha = 1;
      } else flash.alpha *= 0.82;
    });
  }

  flag(x: number, y: number, color: number): void {
    const mast = new Graphics().rect(-1, -26, 2, 26).fill(0xe5e7ec).circle(0, -26, 1.8).fill(0xffd84d);
    mast.position.set(x, y);
    const cloth = this.sprite(textures().flag, x + 1, y - 19, 22, 13, color);
    cloth.anchor.set(0, 0.5);
    const { x: sx, y: sy } = cloth.scale;
    const phase = random(0, TAU);
    this.add(mast, (time) => {
      const wind = Math.sin(time * 5 + phase);
      cloth.scale.set(sx * (0.9 + 0.1 * Math.sin(time * 7.3 + phase)), sy * (0.92 + 0.12 * wind));
      cloth.skew.y = 0.16 * wind;
    });
  }

  wave(x: number, y: number): void {
    const w = random(12, 24);
    const sprite = this.sprite(textures().wave, x, y, w, w / 4, 0xffffff);
    const [phase, speed] = [random(0, TAU), random(0.5, 0.9)];
    this.moves.push((time) => {
      const t = Math.sin(time * speed + phase);
      sprite.alpha = 0.55 * Math.max(0, t);
      sprite.position.set(x + 5 * Math.cos(time * speed + phase), y + 1.5 * t);
    });
  }

  /** A boat at anchor, or sailing slowly to and fro. */
  afloat(view: Container, x: number, y: number, angle: number, reach: number): void {
    const phase = random(0, TAU);
    this.add(view, (time) => {
      const along = reach * Math.sin(time * 0.22 + phase);
      view.position.set(x + Math.cos(angle) * along, y + Math.sin(angle) * along + 0.8 * Math.sin(time * 1.6 + phase));
      view.rotation = 0.035 * Math.sin(time * 1.1 + phase);
    });
  }

  /** Breathing light: lava, signs, lamps. `sharp` makes it flicker like a neon tube. */
  pulse(x: number, y: number, w: number, h: number, color: number, alpha: number, sharp = false): void {
    const sprite = this.sprite(textures().glow, x, y, w, h, color, this.lights);
    const [phase, speed] = [random(0, TAU), random(0.8, 1.6)];
    this.moves.push((time) => {
      const t = Math.sin(time * speed + phase);
      sprite.alpha = sharp ? alpha * (!this.calm && t > 0.93 && Math.sin(time * 60) > 0 ? 0.15 : 1) : alpha * (0.72 + 0.28 * t);
    });
  }

  /** Rings spreading on the water of a fountain. */
  ripples(x: number, y: number, r: number): void {
    for (let i = 0; i < 3; i++) {
      const ring = this.sprite(textures().ring, x, y, 1, 1, 0xffffff);
      this.moves.push((time) => {
        const t = (time * 0.6 + i / 3) % 1;
        ring.setSize(4 + t * r * 2);
        ring.alpha = 0.8 * (1 - t);
      });
    }
  }

  /** Cabins going up and down a cable. */
  lift(path: readonly Point[], count: number): void {
    for (let i = 0; i < count; i++) {
      const cabin = new Graphics().rect(-6, -4, 12, 8).fill(0x8f1d18).rect(-5, -3, 10, 6).fill(0xe23a2e).rect(-3, -2, 6, 4).fill(0xcfe7f2);
      cabin.rotation = 0.55;
      this.add(cabin, (time) => {
        const t = Math.abs((((time * 0.03 + i / count) % 1) * 2 - 1)) * (path.length - 1);
        const [a, b] = [path[Math.floor(t)], path[Math.min(path.length - 1, Math.floor(t) + 1)]] as [Point, Point];
        const k = t % 1;
        cabin.position.set(a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k);
      });
    }
  }

  /** Smoke or sparks rising from a crater. */
  plume(x: number, y: number): void {
    this.loop(9, 7, textures().puff, 0xa8958e, (sprite, t, seed) => {
      sprite.position.set(x + t * 130 + Math.sin(seed + t * 4) * 12, y - t * 190);
      sprite.setSize(40 + 130 * t);
      sprite.alpha = 0.34 * Math.sin(Math.PI * Math.min(1, t * 1.05));
    });
    this.loop(26, 2.2, textures().dot, 0xffa030, (sprite, t, seed) => {
      const a = seed * 7;
      sprite.position.set(x + Math.cos(a) * 95 * t, y + Math.sin(a) * 60 * t - 120 * t * (1 - t));
      sprite.setSize(4.5 * (1 - t) + 1);
      sprite.alpha = 1 - t;
    }, this.skyLights);
  }

  /** Beams sweeping over the track. */
  searchlight(x: number, y: number, from: number): void {
    const beam = this.sprite(textures().beam, x, y, 620, 210, 0xdfe6ff, this.skyLights);
    beam.anchor.set(0, 0.5);
    beam.alpha = 0.32;
    const phase = random(0, TAU);
    this.moves.push((time) => (beam.rotation = from + 0.7 * Math.sin(time * 0.35 + phase)));
  }

  /** The weather and the animals of each place. */
  fillSky(theme: ThemeId, weather: WeatherId, dark: boolean): void {
    const { rain, snow } = WEATHER[weather];
    if (!dark) this.lights.alpha = 0.55;
    if (rain > 0) this.rainfall(rain);
    if (snow) this.snowfall(190, true);
    const fair = rain === 0 && !snow && !dark;
    const clouds: Partial<Record<ThemeId, number>> = { desert: 2, harbour: 4, forest: 4, alpine: 4, tropical: 3 };
    const birds: Partial<Record<ThemeId, number>> = { harbour: 7, forest: 6, tropical: 5, desert: 3 };
    // Only the shadows of the clouds: the clouds themselves would hide the cars.
    this.loop(fair ? (clouds[theme] ?? 0) : 0, 95, textures().cloud, 0x000000, (sprite, t, seed) => {
      sprite.setSize(560, 340);
      sprite.position.set(-320 + t * (WORLD_WIDTH + 640), HUD_HEIGHT + 120 + ((seed * 977) % 1) * (WORLD_HEIGHT - 260));
      sprite.alpha = 0.15;
    });
    this.loop(fair ? (birds[theme] ?? 0) : 0, 34, textures().bird, theme === 'harbour' || theme === 'tropical' ? 0xffffff : 0x20242b, (sprite, t, seed) => {
      const [y, dip] = [HUD_HEIGHT + 60 + ((seed * 613) % 1) * 820, Math.sin(t * 9 + seed)];
      sprite.position.set(-40 + t * (WORLD_WIDTH + 80), y + dip * 60);
      sprite.setSize(17, 9 * (0.35 + 0.65 * Math.abs(Math.sin(t * 34 * 5 + seed))));
      sprite.alpha = 0.85;
    });
    if (theme === 'alpine' && rain === 0 && !snow) this.snowfall(110, false);
    if (theme === 'volcano') {
      this.loop(46, 13, textures().dot, 0xff8a3a, (sprite, t, seed) => {
        sprite.position.set(((seed * 7919) % 1) * WORLD_WIDTH + 40 * Math.sin(t * 8 + seed), WORLD_HEIGHT - t * (WORLD_HEIGHT - HUD_HEIGHT));
        sprite.setSize(2.6);
        sprite.alpha = 0.7 * Math.sin(Math.PI * t);
      }, this.skyLights);
    }
  }

  private rainfall(rain: number): void {
    const [slant, height] = [0.22, WORLD_HEIGHT - HUD_HEIGHT];
    this.loop(Math.round(90 + 190 * rain), 0.75, textures().square, 0xd4e6f6, (sprite, t, seed) => {
      sprite.setSize(1.5, 20 + 16 * rain);
      sprite.rotation = slant;
      sprite.position.set(((seed * 7919) % 1) * (WORLD_WIDTH + height * slant) - t * height * slant, HUD_HEIGHT + t * height);
      sprite.alpha = 0.2 + 0.12 * rain;
    }, this.weather);
    // Drops hitting the ground, each time in another place
    for (let i = 0; i < 60 * rain; i++) {
      const ring = this.sprite(textures().ring, 0, 0, 1, 1, 0xe2f0fb, this.weather);
      const phase = random(0, 1);
      this.weatherMoves.push((time) => {
        const turn = time / 0.55 + phase;
        const [n, t] = [Math.floor(turn), turn % 1];
        ring.position.set(hash(n * 31 + i) * WORLD_WIDTH, HUD_HEIGHT + hash(n * 17 + i * 7.3) * height);
        ring.setSize(2 + 9 * t, 1.5 + 6 * t);
        ring.alpha = 0.45 * (1 - t);
      });
    }
  }

  /** Flakes; as part of the race weather, or only to dress the scene. */
  private snowfall(count: number, weather: boolean): void {
    this.loop(count, weather ? 8 : 11, textures().dot, 0xffffff, (sprite, t, seed) => {
      sprite.position.set((((seed * 7919) % 1) * (WORLD_WIDTH + 300) + t * 160) - 200 + 14 * Math.sin(t * 12 + seed), HUD_HEIGHT + t * (WORLD_HEIGHT - HUD_HEIGHT));
      sprite.setSize(2.5 + 2.5 * ((seed * 31) % 1));
      sprite.alpha = 0.85;
    }, weather ? this.weather : this.air);
  }

  /** Sprites repeating the same path at different moments: `t` runs from 0 to 1 in `period` seconds. */
  private loop(count: number, period: number, texture: Texture, color: number, place: (sprite: Sprite, t: number, seed: number) => void, layer = this.air): void {
    const moves = layer === this.weather ? this.weatherMoves : this.moves;
    for (let i = 0; i < count; i++) {
      const sprite = this.sprite(texture, 0, 0, 1, 1, color, layer);
      const seed = random(0, 10);
      const own = period * random(0.85, 1.2);
      moves.push((time) => place(sprite, (time / own + i / count) % 1, seed));
    }
  }

  private sprite(texture: Texture, x: number, y: number, w: number, h: number, tint: number, layer = this.things): Sprite {
    const sprite = new Sprite({ texture, anchor: 0.5, tint });
    sprite.setSize(w, h);
    sprite.position.set(x, y);
    return layer.addChild(sprite);
  }
}

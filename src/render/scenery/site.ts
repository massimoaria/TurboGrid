import { Graphics } from 'pixi.js';
import { HUD_HEIGHT, WALL_THICKNESS, WORLD_HEIGHT, WORLD_WIDTH } from '../../data/world';
import type { Track } from '../../sim/track';
import { Life } from './life';

const CELL = 8;
const COLS = WORLD_WIDTH / CELL;
const ROWS = WORLD_HEIGHT / CELL;
/** Kept free between the walls and the scenery, for the tyre stacks (u). */
const VERGE = 14;

export type Point = readonly [x: number, y: number];
export type Rng = () => number;
/** A disc, or a rectangle turned by `angle` around its centre. */
export type Area = { x: number; y: number; r: number } | { x: number; y: number; w: number; h: number; angle?: number };

const LAND = 0;
const TAKEN = 1;
const WATER = 2;

/** The ground around a track: what is free, what is water, and the layers to draw on. */
export class Site {
  /** From bottom to top. Shadows are drawn opaque: the whole layer is made transparent and soft. */
  readonly ground = new Graphics();
  readonly shadow = new Graphics();
  readonly props = new Graphics();
  /** Lights, added to what is below. */
  readonly glow = new Graphics();
  /** What moves; everything else is drawn once. */
  readonly life = new Life();
  private readonly cells = new Uint8Array(COLS * ROWS);

  constructor(track: Track, readonly rng: Rng, readonly dark: boolean) {
    this.cells.fill(TAKEN, 0, COLS * Math.floor(HUD_HEIGHT / CELL));
    for (const s of track.samples) {
      const reach = Math.max(s.wallLeft, s.wallRight) + WALL_THICKNESS + VERGE;
      this.each({ x: s.x, y: s.y, r: reach }, (i) => (this.cells[i] = TAKEN));
    }
  }

  /** Reserves an area if it is all free, on land or on water. */
  take(area: Area, on: 'land' | 'water' = 'land'): boolean {
    const wanted = on === 'land' ? LAND : WATER;
    let free = true;
    this.each(area, (i) => (free &&= this.cells[i] === wanted), () => (free = false));
    if (free) this.each(area, (i) => (this.cells[i] = TAKEN));
    return free;
  }

  /** Reserves whatever is still free in an area. */
  block(area: Area): void {
    this.each(area, (i) => (this.cells[i] = TAKEN));
  }

  /** Turns the free cells inside a polygon into water. */
  flood(shape: readonly Point[]): void {
    for (let i = 0; i < this.cells.length; i++) {
      if (this.cells[i] !== LAND) continue;
      if (inside(shape, ((i % COLS) + 0.5) * CELL, (Math.floor(i / COLS) + 0.5) * CELL)) this.cells[i] = WATER;
    }
  }

  /** Tries random places for up to `count` things of radius `r` (or a range), drawing each one that fits. */
  scatter(count: number, r: number | Point, draw: (x: number, y: number, r: number) => void, on: 'land' | 'water' = 'land', within?: Area): void {
    let left = count;
    for (let tries = count * 14; tries > 0 && left > 0; tries--) {
      const radius = typeof r === 'number' ? r : r[0] + (r[1] - r[0]) * this.rng();
      let [x, y] = [this.rng() * WORLD_WIDTH, HUD_HEIGHT + this.rng() * (WORLD_HEIGHT - HUD_HEIGHT)];
      if (within) {
        const [w, h] = 'r' in within ? [within.r * 2, within.r * 2] : [within.w, within.h];
        [x, y] = [within.x + (this.rng() - 0.5) * w, within.y + (this.rng() - 0.5) * h];
      }
      if (!this.take({ x, y, r: radius }, on)) continue;
      draw(x, y, radius);
      left--;
    }
  }

  private each(area: Area, visit: (cell: number) => void, outside?: () => void): void {
    const angle = 'r' in area ? 0 : (area.angle ?? 0);
    const [cos, sin] = [Math.cos(angle), Math.sin(angle)];
    const [hw, hh] = 'r' in area ? [area.r, area.r] : [area.w / 2, area.h / 2];
    const reach = 'r' in area ? area.r : Math.hypot(hw, hh);
    const half = CELL / 2;
    for (let row = Math.floor((area.y - reach) / CELL); row <= (area.y + reach) / CELL; row++) {
      for (let col = Math.floor((area.x - reach) / CELL); col <= (area.x + reach) / CELL; col++) {
        const dx = (col + 0.5) * CELL - area.x;
        const dy = (row + 0.5) * CELL - area.y;
        const covered =
          'r' in area
            ? Math.hypot(dx, dy) < area.r + half
            : Math.abs(dx * cos + dy * sin) < hw + half && Math.abs(dy * cos - dx * sin) < hh + half;
        if (!covered) continue;
        if (row < 0 || col < 0 || row >= ROWS || col >= COLS) outside?.();
        else visit(row * COLS + col);
      }
    }
  }
}

function inside(shape: readonly Point[], x: number, y: number): boolean {
  let odd = false;
  shape.forEach(([ax, ay], i) => {
    const [bx, by] = shape[(i + 1) % shape.length] as Point;
    if (ay > y !== by > y && x < ((bx - ax) * (y - ay)) / (by - ay) + ax) odd = !odd;
  });
  return odd;
}

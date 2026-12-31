import type { Graphics } from 'pixi.js';
import type { Point, Rng, Site } from './site';

/** Where shadows fall for each unit of height. The sun is at the top left. */
const SUN: Point = [0.55, 0.75];

export const pick = <T>(items: readonly T[], rng: Rng): T => items[Math.floor(rng() * items.length)] as T;
export const between = (from: number, to: number, rng: Rng): number => from + (to - from) * rng();

/** Lighter (k > 0) or darker (k < 0) version of a colour. */
export function shade(color: number, k: number): number {
  const target = k > 0 ? 255 : 0;
  const mix = (shift: number): number => {
    const c = (color >> shift) & 255;
    return Math.round(c + (target - c) * Math.abs(k)) << shift;
  };
  return mix(16) | mix(8) | mix(0);
}

/** Draws in the frame of an object: centred on it and turned with it. */
export class Pen {
  private readonly cos: number;
  private readonly sin: number;

  constructor(private readonly g: Graphics, private readonly x: number, private readonly y: number, angle = 0) {
    this.cos = Math.cos(angle);
    this.sin = Math.sin(angle);
  }

  private at(px: number, py: number): [number, number] {
    return [this.x + px * this.cos - py * this.sin, this.y + px * this.sin + py * this.cos];
  }

  poly(points: readonly Point[], color: number, alpha = 1): this {
    this.g.poly(points.flatMap(([px, py]) => this.at(px, py))).fill({ color, alpha });
    return this;
  }

  /** Rectangle centred on a point. */
  rect(px: number, py: number, w: number, h: number, color: number, alpha = 1): this {
    return this.poly([[px - w / 2, py - h / 2], [px + w / 2, py - h / 2], [px + w / 2, py + h / 2], [px - w / 2, py + h / 2]], color, alpha);
  }

  circle(px: number, py: number, r: number, color: number, alpha = 1): this {
    this.g.circle(...this.at(px, py), r).fill({ color, alpha });
    return this;
  }

  line(points: readonly Point[], color: number, width: number, alpha = 1): this {
    points.forEach(([px, py], i) => (i === 0 ? this.g.moveTo(...this.at(px, py)) : this.g.lineTo(...this.at(px, py))));
    this.g.stroke({ color, width, alpha, cap: 'round', join: 'round' });
    return this;
  }
}

/** Shadow of a box of a given height. */
export function boxShadow(site: Site, x: number, y: number, w: number, h: number, angle: number, height: number): void {
  const steps = Math.max(1, Math.ceil(height / 6));
  for (let i = 1; i <= steps; i++) {
    const z = (height * i) / steps;
    new Pen(site.shadow, x + SUN[0] * z, y + SUN[1] * z, angle).rect(0, 0, w, h, 0);
  }
}

export function discShadow(site: Site, x: number, y: number, r: number, height: number): void {
  const steps = Math.max(1, Math.ceil(height / 6));
  for (let i = 1; i <= steps; i++) {
    const z = (height * i) / steps;
    site.shadow.circle(x + SUN[0] * z, y + SUN[1] * z, r).fill(0);
  }
}

/** Closed irregular outline, as seen in lakes, rocks and mesas. `rough` is a share of the radius. */
export function blob(x: number, y: number, rx: number, ry: number, rough: number, rng: Rng, points = 48): Point[] {
  const waves = [2, 3, 5, 7].map((k) => ({ k, size: rough / Math.sqrt(k), phase: rng() * 7 }));
  return Array.from({ length: points }, (_, i) => {
    const a = (i / points) * Math.PI * 2;
    const r = 1 + waves.reduce((sum, { k, size, phase }) => sum + size * Math.sin(k * a + phase), 0);
    return [x + Math.cos(a) * rx * r, y + Math.sin(a) * ry * r];
  });
}

export function scaled(shape: readonly Point[], x: number, y: number, k: number): Point[] {
  return shape.map(([px, py]) => [x + (px - x) * k, y + (py - y) * k]);
}

export function fill(g: Graphics, shape: readonly Point[], color: number, alpha = 1): void {
  g.poly(shape.flatMap((p) => [...p])).fill({ color, alpha });
}

/** Solid made of flat faces around a peak, each lit according to where it looks. */
export function facets(g: Graphics, outline: readonly Point[], peak: Point, color: number, contrast = 0.4): void {
  outline.forEach((a, i) => {
    const b = outline[(i + 1) % outline.length] as Point;
    const [nx, ny] = [(a[0] + b[0]) / 2 - peak[0], (a[1] + b[1]) / 2 - peak[1]];
    const light = -(nx * SUN[0] + ny * SUN[1]) / (Math.hypot(nx, ny) * Math.hypot(...SUN) || 1);
    fill(g, [a, b, peak], shade(color, light * contrast));
  });
}

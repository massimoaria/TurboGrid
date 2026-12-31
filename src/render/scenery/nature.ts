import { between, blob, boxShadow, discShadow, facets, fill, Pen, pick, scaled, shade } from './draw';
import type { Point, Site } from './site';

const TAU = Math.PI * 2;

/** Round crown made of clumps of leaves. */
export function tree(site: Site, x: number, y: number, r: number, color: number): void {
  const { rng, props } = site;
  discShadow(site, x, y, r * 0.9, r * 0.9);
  const turn = rng() * TAU;
  const clumps = Array.from({ length: 7 }, (_, i): Point => {
    const a = turn + (i / 7) * TAU;
    return [x + Math.cos(a) * r * 0.55, y + Math.sin(a) * r * 0.55];
  });
  for (const [cx, cy] of clumps) props.circle(cx, cy, r * 0.48).fill(shade(color, -0.22));
  for (const [cx, cy] of clumps) props.circle(cx - r * 0.09, cy - r * 0.12, r * 0.36).fill(color);
  props.circle(x - r * 0.12, y - r * 0.16, r * 0.42).fill(shade(color, 0.12));
  props.circle(x - r * 0.24, y - r * 0.3, r * 0.2).fill(shade(color, 0.28));
}

/** Fir: tiers of branches, narrower towards the top. */
export function fir(site: Site, x: number, y: number, r: number, color: number, snow = false): void {
  const { rng, props } = site;
  for (let i = 0; i < 4; i++) discShadow(site, x + i * r * 0.26, y + i * r * 0.36, r * (0.9 - i * 0.2), 2);
  const turn = rng() * TAU;
  [1, 0.72, 0.45, 0.2].forEach((k, tier) => {
    const tone = snow && tier > 1 ? shade(0xdfeaf0, -0.14 + tier * 0.04) : shade(color, -0.25 + tier * 0.15);
    props.star(x - tier * r * 0.04, y - tier * r * 0.06, 9, r * k, r * k * 0.68, turn + tier * 0.35).fill(tone);
  });
}

export function palm(site: Site, x: number, y: number, r: number, color = 0x3f9a4c): void {
  const { rng, props } = site;
  const turn = rng() * TAU;
  // The crown leans away from the foot of the trunk.
  const [fx, fy] = [x + r * 0.35, y + r * 0.5];
  new Pen(props, 0, 0).line([[fx, fy], [x, y]], 0x8a6238, r * 0.16);
  const frond = (a: number, length: number): Point[] => {
    const [cos, sin] = [Math.cos(a), Math.sin(a)];
    const at = (d: number, s: number): Point => [x + cos * d - sin * s, y + sin * d + cos * s];
    return [at(0, 0), at(length * 0.35, length * 0.17), at(length * 0.75, length * 0.13), at(length, 0), at(length * 0.7, -length * 0.08), at(length * 0.3, -length * 0.1)];
  };
  for (let i = 0; i < 9; i++) {
    const a = turn + (i / 9) * TAU;
    const leaf = frond(a, r * between(0.88, 1.08, rng));
    fill(site.shadow, leaf.map(([px, py]) => [px + r * 0.5, py + r * 0.68]), 0);
    fill(props, leaf, shade(color, i % 2 === 0 ? -0.12 : 0.06));
    new Pen(props, 0, 0).line([[x, y], [x + Math.cos(a) * r * 0.8, y + Math.sin(a) * r * 0.8]], shade(color, 0.3), 1, 0.7);
  }
  for (const [dx, dy] of [[-1.6, 0], [1.6, 0.6], [0, -1.7]] as const) props.circle(x + dx, y + dy, 1.7).fill(0x6b4423);
}

/** Saguaro: seen from above it is round, so the long shadow tells what it is. */
export function cactus(site: Site, x: number, y: number, r: number): void {
  const { props } = site;
  const s = new Pen(site.shadow, x, y, 0.94);
  s.line([[0, 0], [r * 4.2, 0]], 0, r * 0.9);
  s.line([[r * 1.5, 0], [r * 1.5, -r * 1.5], [r * 3, -r * 1.5]], 0, r * 0.7);
  s.line([[r * 1.9, 0], [r * 1.9, r * 1.4], [r * 3.4, r * 1.4]], 0, r * 0.7);
  for (const [dx, dy, k] of [[-1.15, 0.5, 0.6], [1.1, -0.55, 0.6], [0, 0, 1]] as const) {
    const [cx, cy, cr] = [x + dx * r, y + dy * r, r * k];
    props.star(cx, cy, 10, cr, cr * 0.8).fill(0x3f7d46);
    props.star(cx, cy, 10, cr * 0.66, cr * 0.45).fill(0x5fa35c);
    props.circle(cx, cy, cr * 0.2).fill(0xf0e3a0);
  }
}

export function rock(site: Site, x: number, y: number, r: number, color: number): void {
  const { rng } = site;
  const outline = blob(x, y, r, r * 0.82, 0.2, rng, 9);
  fill(site.shadow, outline.map(([px, py]) => [px + r * 0.35, py + r * 0.45]), 0);
  facets(site.props, outline, [x - r * 0.15, y - r * 0.2], color, 0.38);
}

/** Flat-topped hill in layers of coloured stone. */
export function mesa(site: Site, x: number, y: number, r: number): void {
  const { rng, props } = site;
  const outline = blob(x, y, r, r * 0.72, 0.17, rng, 40);
  for (let z = 6; z <= r * 0.28; z += 6) fill(site.shadow, outline.map(([px, py]) => [px + z * 0.55, py + z * 0.75]), 0);
  [0x9c5a36, 0xb86f45, 0xa8623c, 0xc98254, 0xb5703f].forEach((color, i) => {
    const k = 1 - i * 0.085;
    fill(props, scaled(outline, x, y, k), shade(color, -0.12));
    fill(props, scaled(outline, x - 2, y - 3, k - 0.012), color);
  });
  fill(props, scaled(outline, x - 3, y - 4, 0.6), 0xdb9a68);
  for (let i = 0; i < 6; i++) {
    props.ellipse(x + between(-0.35, 0.3, rng) * r, y + between(-0.25, 0.2, rng) * r, between(3, 9, rng), between(2, 4, rng)).fill({ color: 0xc07f50, alpha: 0.7 });
  }
}

/** Mountain with ridges running down from the peak. `cap` is the share covered by snow. */
export function mountain(site: Site, x: number, y: number, r: number, color: number, cap: { color: number; size: number } | null): void {
  const { rng, props } = site;
  const count = 30;
  const peak: Point = [x - r * 0.05, y - r * 0.08];
  const outline = blob(x, y, r * 0.94, r * 0.8, 0.09, rng, count);
  // Ridges stick out, valleys go in, and none of them runs straight down.
  const towards = (from: readonly Point[], k: number, relief: number): Point[] =>
    from.map(([px, py], i) => {
      const d = k * (1 + (i % 2 === 0 ? relief : -relief) + between(-0.06, 0.06, rng));
      const turn = between(-0.05, 0.05, rng);
      const [dx, dy] = [(px - peak[0]) * d, (py - peak[1]) * d];
      return [peak[0] + dx - dy * turn, peak[1] + dy + dx * turn];
    });
  const rings = [outline, towards(outline, 0.72, 0.09), towards(outline, 0.4, 0.14)];
  const height = r * 0.3;
  for (let z = 6; z <= height; z += 6) fill(site.shadow, scaled(outline, x, y, 1 - (z / height) * 0.55).map(([px, py]) => [px + z * 1.7, py + z * 1.9]), 0);
  const lit = (a: Point, b: Point): number => {
    const [nx, ny] = [(a[0] + b[0]) / 2 - peak[0], (a[1] + b[1]) / 2 - peak[1]];
    // A ridge has a side in the light and one in the shade.
    const [ex, ey] = [b[0] - a[0], b[1] - a[1]];
    const across = (ex * ey > 0 ? 1 : -1) * 0.08;
    return (-(nx * 0.55 + ny * 0.75) / (Math.hypot(nx, ny) || 1)) * 0.36 + across + between(-0.04, 0.04, rng);
  };
  const snowy = (ring: number): boolean => cap !== null && (ring === 2 || (ring === 1 && rng() < cap.size));
  rings.forEach((ring, k) => {
    const inner = rings[k + 1];
    ring.forEach((a, i) => {
      const b = ring[(i + 1) % count] as Point;
      const light = lit(a, b);
      const tone = cap && snowy(k) ? shade(cap.color, Math.min(0, light - 0.12) * 0.8) : shade(color, light);
      if (!inner) return fill(props, [a, b, peak], tone);
      fill(props, [a, b, inner[(i + 1) % count] as Point, inner[i] as Point], tone);
    });
  });
  site.block({ x, y, r: r * 0.88 });
}

export interface WaterColors {
  shore: number;
  shallow: number;
  deep: number;
}

/** Water with a shore around it. It may pass under the track, like the sea beside a causeway. */
export function water(site: Site, shape: readonly Point[], centre: Point, colors: WaterColors, shore = 1.09): void {
  const [cx, cy] = centre;
  const { ground } = site;
  fill(ground, scaled(shape, cx, cy, shore), colors.shore);
  fill(ground, scaled(shape, cx, cy, 1 + (shore - 1) * 0.35), shade(colors.shore, 0.35));
  const steps = 14;
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const mix = (shift: number): number =>
      Math.round(((colors.shallow >> shift) & 255) * (1 - t) + ((colors.deep >> shift) & 255) * t) << shift;
    fill(ground, scaled(shape, cx, cy, 1 - t * 0.3), mix(16) | mix(8) | mix(0));
  }
  site.flood(shape);
}

/** Small waves catching the light. */
export function waves(site: Site, count: number): void {
  site.scatter(count, 6, (x, y) => {
    const w = between(5, 11, site.rng);
    new Pen(site.ground, x, y).line([[-w, 1], [-w / 2, -1.5], [0, 1], [w / 2, -1.5], [w, 1]], 0xffffff, 1.6, 0.4);
  }, 'water');
}

export function lavaRiver(site: Site, path: readonly Point[], width: number): void {
  const pen = new Pen(site.ground, 0, 0);
  for (const [w, color] of [[width * 1.9, 0x1d1414], [width * 1.35, 0x7a1f0c], [width, 0xf0501a], [width * 0.45, 0xffb52e]] as const) {
    pen.line(path, color, w);
  }
  new Pen(site.glow, 0, 0).line(path, 0xff4a10, width * 3, 0.22);
}

export function lavaPool(site: Site, x: number, y: number, rx: number, ry: number): void {
  const { rng, ground } = site;
  const shape = blob(x, y, rx, ry, 0.12, rng);
  for (const [k, color] of [[1.18, 0x1d1414], [1.06, 0x7a1f0c], [0.95, 0xf0501a], [0.66, 0xff8a24], [0.34, 0xffc84a]] as const) {
    fill(ground, scaled(shape, x, y, k), color);
  }
  // Floating crust
  for (let i = 0; i < 5; i++) {
    const a = rng() * TAU;
    fill(ground, blob(x + Math.cos(a) * rx * 0.6, y + Math.sin(a) * ry * 0.6, rx * 0.12, ry * 0.12, 0.3, rng, 9), 0x3a1a12, 0.85);
  }
  site.glow.ellipse(x, y, rx * 1.5, ry * 1.6).fill({ color: 0xff4a10, alpha: 0.2 });
  site.flood(scaled(shape, x, y, 1.2));
}

export function logPile(site: Site, x: number, y: number, angle: number): void {
  boxShadow(site, x, y, 44, 24, angle, 6);
  const pen = new Pen(site.props, x, y, angle);
  for (let i = 0; i < 5; i++) {
    const ly = -10 + i * 5;
    pen.rect(0, ly, 42, 4.6, pick([0x8a5c34, 0x9c6b3f, 0x7a5130], site.rng)).circle(21, ly, 2.3, 0xe0bc85).circle(-21, ly, 2.3, 0xe0bc85);
  }
}

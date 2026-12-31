import { Container, Graphics } from 'pixi.js';
import { between, boxShadow, discShadow, Pen, pick, shade } from './draw';
import type { Site } from './site';

const CROWD = [0xe5252a, 0xffc93d, 0x4fa3ff, 0xffffff, 0x2fb56a, 0xff8a1f, 0xd9dbe2] as const;
const CAR_PAINT = [0xd9dbe2, 0xe5e7ec, 0xc23b32, 0x35619e, 0x3b3f49, 0xe0b23c] as const;

/** Gabled house: one slope in the light, one in the shade. */
export function house(site: Site, x: number, y: number, w: number, h: number, angle: number, roof: number): void {
  const { rng } = site;
  boxShadow(site, x, y, w, h, angle, 13);
  const pen = new Pen(site.props, x, y, angle);
  pen.rect(0, 0, w, h, shade(roof, -0.45));
  pen.rect(0, -h / 4, w - 2, h / 2 - 1, shade(roof, 0.14)).rect(0, h / 4, w - 2, h / 2 - 1, shade(roof, -0.16));
  for (let ly = 5; ly < h / 2 - 1; ly += 5) {
    pen.line([[-w / 2 + 2, -ly], [w / 2 - 2, -ly]], shade(roof, -0.1), 0.9, 0.7).line([[-w / 2 + 2, ly], [w / 2 - 2, ly]], shade(roof, -0.34), 0.9, 0.7);
  }
  pen.rect(0, 0, w - 1, 2.4, shade(roof, 0.38));
  const cx = between(-0.3, 0.3, rng) * w;
  pen.rect(cx + 2, -h / 4 + 3, 7, 6, shade(roof, -0.3)).rect(cx, -h / 4, 7, 6, 0xe9e2d4).rect(cx, -h / 4, 3.4, 2.8, 0x3a3230);
  if (rng() > 0.5) pen.rect(-cx * 0.8, h / 4, 7, 5, 0x9cc7de).rect(-cx * 0.8 + 12, h / 4, 7, 5, 0x9cc7de);
}

export function warehouse(site: Site, x: number, y: number, w: number, h: number, angle: number, color: number): void {
  boxShadow(site, x, y, w, h, angle, 15);
  const pen = new Pen(site.props, x, y, angle);
  pen.rect(0, 0, w, h, shade(color, -0.35)).rect(0, 0, w - 4, h - 4, color).rect(0, h / 4 - 1, w - 4, h / 2 - 2, shade(color, -0.12));
  for (let lx = -w / 2 + 8; lx < w / 2 - 4; lx += 6) pen.rect(lx, 0, 0.9, h - 5, shade(color, -0.24), 0.7);
  for (let lx = -w / 2 + 22; lx < w / 2 - 14; lx += 30) pen.rect(lx, -h / 4, 16, 5, 0xcfe7f2).rect(lx, h / 4, 16, 5, 0xa9cbdc);
}

/** Tower block with plant on the roof. At night the edge is lit. */
export function tower(site: Site, x: number, y: number, w: number, h: number, height: number, neon: number): void {
  const { rng, props, glow } = site;
  boxShadow(site, x, y, w, h, 0, height);
  glow.roundRect(x - w / 2 - 9, y - h / 2 - 9, w + 18, h + 18, 10).fill({ color: neon, alpha: 0.13 });
  const pen = new Pen(props, x, y);
  pen.rect(0, 0, w, h, 0x141624).rect(0, 0, w - 2, h - 2, neon).rect(0, 0, w - 5, h - 5, 0x363a55).rect(0, 0, w - 13, h - 13, 0x2a2d44);
  const kind = rng();
  if (kind < 0.1) {
    // Helipad
    pen.circle(0, 0, 20, 0x3f435e).circle(0, 0, 17, 0xffd84d).circle(0, 0, 14.5, 0x3f435e);
    pen.rect(-4.5, 0, 3, 15, 0xffffff).rect(4.5, 0, 3, 15, 0xffffff).rect(0, 0, 9, 3, 0xffffff);
  } else if (kind < 0.22) {
    // Swimming pool on the roof
    pen.rect(0, 0, w * 0.5, h * 0.36, 0xbfc6da).rect(0, 0, w * 0.5 - 5, h * 0.36 - 5, 0x35d0e8);
    glow.rect(x - w * 0.25, y - h * 0.18, w * 0.5, h * 0.36).fill({ color: 0x35d0e8, alpha: 0.25 });
  } else if (kind < 0.62) {
    // Sign lying on the roof edge
    pen.rect(0, h / 2 - 13, w * 0.66, 9, 0x10121d);
    for (let lx = -w * 0.27; lx <= w * 0.27; lx += 6) pen.rect(lx, h / 2 - 13, 3.6, 5, pick([neon, 0xffffff], rng));
    site.life.pulse(x, y + h / 2 - 13, w * 1.5, 52, neon, 0.7, true);
  }
  if (kind >= 0.22) {
    for (const [dx, dy] of [[-0.22, -0.22], [0.18, -0.2], [-0.2, 0.08]] as const) {
      pen.rect(dx * w + 2, dy * h + 3, 13, 11, 0x1b1d2e).rect(dx * w, dy * h, 13, 11, 0x5a607c).circle(dx * w, dy * h, 3.8, 0x262940).rect(dx * w, dy * h, 7, 1.1, 0x8d94b0);
    }
  }
}

/** Grandstand full of people, with the front towards local +y. It moves back from the track until it fits. */
export function stand(site: Site, x: number, y: number, w: number, angle: number, roof = 0xd8352b): boolean {
  const { rng } = site;
  const rows = 5;
  const depth = rows * 7 + 18;
  let room = 0;
  while (!site.take({ x, y, w, h: depth, angle })) {
    if (++room > 10) return false;
    x += Math.sin(angle) * 4;
    y -= Math.cos(angle) * 4;
  }
  boxShadow(site, x, y, w, depth, angle, 16);
  const pen = new Pen(site.props, x, y, angle);
  const front = depth / 2;
  pen.rect(0, 0, w, depth, 0x6d7280);
  const seats: { x: number; y: number; color: number }[] = [];
  const [cos, sin] = [Math.cos(angle), Math.sin(angle)];
  for (let row = 0; row < rows; row++) {
    const ly = front - 7 - row * 7;
    pen.rect(0, ly, w - 6, 6, row % 2 === 0 ? 0xaeb3bf : 0x9a9fac);
    for (let lx = -w / 2 + 7; lx < w / 2 - 5; lx += 5.4) {
      // Stairs between the sectors, and a few empty seats
      if (Math.abs(((lx + w) % 58) - 29) < 3 || rng() > 0.88) continue;
      const color = pick(CROWD, rng);
      // One in four moves, and is drawn apart
      if (rng() < 0.25) {
        seats.push({ x: x + lx * cos - ly * sin, y: y + lx * sin + ly * cos, color });
        continue;
      }
      pen.circle(lx, ly, 2.2, color).circle(lx, ly - 0.8, 1.1, pick([0xf1c9a5, 0xb98058, 0x5e4030], rng));
    }
  }
  // Roof over the back rows, in coloured panels
  const panel = w / Math.round(w / 24);
  for (let i = 0; i * panel < w - 1; i++) pen.rect(-w / 2 + (i + 0.5) * panel, -front + 9, panel, 18, i % 2 === 0 ? roof : 0xf3f1ea);
  pen.rect(0, -front + 17, w, 2, 0x000000, 0.22).rect(0, front - 1.5, w, 3, 0x3b3f49);
  site.life.crowd(seats, angle);
  for (let i = 0; i <= 3; i++) {
    const [lx, ly] = [(i / 3 - 0.5) * (w - 12), -front + 6];
    site.life.flag(x + lx * cos - ly * sin, y + lx * sin + ly * cos, i % 2 === 0 ? roof : 0xffffff);
  }
  return true;
}

export function parkedCar(site: Site, x: number, y: number, angle: number, scale = 1): void {
  boxShadow(site, x, y, 18 * scale, 9 * scale, angle, 3);
  const color = pick(CAR_PAINT, site.rng);
  new Pen(site.props, x, y, angle)
    .rect(0, 0, 18 * scale, 9 * scale, color)
    .rect(1 * scale, 0, 9 * scale, 7.4 * scale, 0x2b3442)
    .rect(0, 0, 6 * scale, 7 * scale, shade(color, 0.15));
}

export function truck(site: Site, x: number, y: number, angle: number, color: number): void {
  boxShadow(site, x, y, 56, 16, angle, 9);
  new Pen(site.props, x, y, angle)
    .rect(-6, 0, 44, 16, shade(color, -0.3)).rect(-6, 0, 42, 14, color).rect(-6, 0, 42, 3, 0xffffff, 0.8)
    .rect(23, 0, 11, 14, 0xe8e8ee).rect(26, 0, 3.5, 12, 0x2b3442);
}

export function containers(site: Site, x: number, y: number, columns: number, rows: number): void {
  const { rng } = site;
  for (let i = 0; i < columns; i++) {
    for (let j = 0; j < rows; j++) {
      const [cx, cy] = [x + (i - (columns - 1) / 2) * 42, y + (j - (rows - 1) / 2) * 17];
      if (!site.take({ x: cx, y: cy, w: 34, h: 10 })) continue;
      container(site, cx, cy, 0, pick([0xc8452f, 0x2f6fb0, 0x3b9a62, 0xe0a030, 0x8a8f9c, 0xd87a35], rng), between(6, 16, rng));
    }
  }
}

export function container(site: Site, x: number, y: number, angle: number, color: number, height: number): void {
  boxShadow(site, x, y, 40, 15, angle, height);
  const pen = new Pen(site.props, x, y, angle).rect(0, 0, 40, 15, shade(color, -0.35)).rect(0, 0, 38.5, 13.5, color);
  for (let lx = -17; lx <= 17; lx += 3.4) pen.rect(lx, 0, 1.1, 13, shade(color, -0.2));
  pen.rect(0, -5.6, 38, 1.6, shade(color, 0.3));
}

/** Gantry crane reaching over the water, towards local -x. */
export function crane(site: Site, x: number, y: number, angle: number): void {
  boxShadow(site, x - 20, y, 110, 9, angle, 26);
  const pen = new Pen(site.props, x, y, angle);
  for (const side of [-17, 17]) pen.rect(14, side, 40, 5, 0xb8791c).rect(-4, side, 7, 8, 0x3b3f49).rect(32, side, 7, 8, 0x3b3f49);
  pen.rect(-4, 0, 5, 38, 0xe8a326).rect(32, 0, 5, 38, 0xe8a326).rect(-20, -4, 112, 3, 0xf5b83a).rect(-20, 4, 112, 3, 0xf5b83a);
  for (let lx = -72; lx < 34; lx += 9) pen.line([[lx, -4], [lx + 9, 4]], 0xd18f20, 1.6);
  pen.rect(-34, 0, 12, 13, 0xe5e7ec).rect(-34, 0, 7, 7, 0x35619e);
}

/** The same boat, but free to move: `reach` is how far it sails. */
export function sailing(site: Site, x: number, y: number, angle: number, length: number, kind: 'motor' | 'sail', color: number, reach: number): void {
  const [view, shadow, props] = [new Container(), new Graphics(), new Graphics()];
  shadow.alpha = 0.28;
  view.addChild(shadow, props);
  boat({ shadow, props }, 0, 0, angle, length, kind, color);
  site.life.afloat(view, x, y, angle, reach);
}

/** Boat with the bow towards local +x. */
export function boat(site: Pick<Site, 'shadow' | 'props'>, x: number, y: number, angle: number, length: number, kind: 'motor' | 'sail', color: number): void {
  const w = length * 0.34;
  const hull = (k: number): [number, number][] => [
    [-length * 0.5 * k, -w * 0.4 * k], [length * 0.12 * k, -w * 0.5 * k], [length * 0.36 * k, -w * 0.28 * k], [length * 0.5 * k, 0],
    [length * 0.36 * k, w * 0.28 * k], [length * 0.12 * k, w * 0.5 * k], [-length * 0.5 * k, w * 0.4 * k],
  ];
  new Pen(site.shadow, x + 3, y + 5, angle).poly(hull(1), 0);
  const pen = new Pen(site.props, x, y, angle).poly(hull(1), 0xf7f7f4).poly(hull(0.82), kind === 'sail' ? 0xc99a62 : color);
  if (kind === 'sail') {
    new Pen(site.shadow, x + 10, y + 14, angle).poly([[length * 0.1, 0], [-length * 0.42, w * 0.55], [-length * 0.42, 0]], 0);
    pen.rect(-length * 0.05, 0, length * 0.3, w * 0.42, 0xf7f7f4);
    pen.poly([[length * 0.12, 0], [-length * 0.44, w * 0.5], [-length * 0.44, -1]], color).poly([[length * 0.46, 0], [length * 0.14, w * 0.36], [length * 0.13, 0]], 0xfdfdfb);
    pen.circle(length * 0.12, 0, 1.8, 0x5a4632);
  } else pen.rect(-length * 0.1, 0, length * 0.4, w * 0.56, 0xf7f7f4).rect(length * 0.07, 0, length * 0.09, w * 0.5, 0x2b4256).rect(-length * 0.38, 0, length * 0.1, w * 0.4, 0x7d5a38);
}

export function cargoShip(site: Site, x: number, y: number, angle: number): void {
  const [length, w] = [236, 66];
  const hull = (d: number): [number, number][] => [
    [-length / 2 + d, -w / 2 + d], [length / 2 - 42, -w / 2 + d], [length / 2 - 14, -w / 4 + d / 2], [length / 2 - d * 1.5, 0],
    [length / 2 - 14, w / 4 - d / 2], [length / 2 - 42, w / 2 - d], [-length / 2 + d, w / 2 - d],
  ];
  for (const z of [6, 12, 18]) new Pen(site.shadow, x + z * 0.55, y + z * 0.75, angle).poly(hull(0), 0);
  const pen = new Pen(site.props, x, y, angle).poly(hull(0), 0x9c2f28).poly(hull(3), 0xf1efe8).poly(hull(6), 0x5d7385);
  const [cos, sin] = [Math.cos(angle), Math.sin(angle)];
  for (let i = 0; i < 4; i++) {
    for (let j = 0; j < 3; j++) {
      const [px, py] = [-48 + i * 41, (j - 1) * 16];
      const color = pick([0xc8452f, 0x2f6fb0, 0x3b9a62, 0xe0a030, 0xd87a35], site.rng);
      container(site, x + px * cos - py * sin, y + px * sin + py * cos, angle, color, 3);
    }
  }
  pen.rect(-94, 0, 32, 50, 0xffffff).rect(-82, 0, 5, 46, 0x2b4256).rect(-97, 0, 14, 18, 0xd9dbe2).circle(-103, 0, 5, 0xc8452f);
}

/** Wooden pier along local x. */
export function pier(site: Site, x: number, y: number, length: number, w: number, angle: number): void {
  boxShadow(site, x, y, length, w, angle, 5);
  const pen = new Pen(site.props, x, y, angle).rect(0, 0, length, w, 0x8d6840);
  for (let lx = -length / 2 + 3; lx < length / 2; lx += 5) pen.rect(lx, 0, 4, w - 1.5, pick([0xb98c5a, 0xc49865, 0xae8250], site.rng));
}

export function lighthouse(site: Site, x: number, y: number): void {
  discShadow(site, x, y, 13, 58);
  const { props } = site;
  [[20, 0xa39d8d], [18, 0xc9c3b4], [14, 0xf7f7f4], [11.5, 0xd8322a], [9, 0xf7f7f4], [6.5, 0xd8322a], [4, 0xffe28a]].forEach(([r, color]) => props.circle(x, y, r as number).fill(color as number));
}

export function fountain(site: Site, x: number, y: number): void {
  discShadow(site, x, y, 20, 5);
  const { props } = site;
  site.life.ripples(x, y, 17);
  [[22, 0xe9e2d4], [18.5, 0x56b7d6], [14, 0x7fd0e6], [7.5, 0xe9e2d4], [5, 0x9fdef0], [2.2, 0xffffff]].forEach(([r, color]) => props.circle(x, y, r as number).fill(color as number));
}

export function church(site: Site, x: number, y: number): void {
  const roof = 0xb5573c;
  boxShadow(site, x, y + 34, 26, 24, 0, 44);
  house(site, x, y - 10, 92, 38, Math.PI / 2, roof);
  house(site, x, y - 18, 84, 32, 0, roof);
  // Bell tower: a pyramid seen from above
  const pen = new Pen(site.props, x, y + 34).rect(0, 0, 28, 28, 0xf3e6cf);
  pen.poly([[-12, -12], [12, -12], [0, 0]], 0x7fa6a0).poly([[-12, -12], [-12, 12], [0, 0]], 0x8fb8b1).poly([[12, -12], [12, 12], [0, 0]], 0x55786f).poly([[-12, 12], [12, 12], [0, 0]], 0x4b6b63);
  pen.rect(0, 0, 2, 9, 0xffd84d).rect(0, -1.5, 6, 2, 0xffd84d);
}

/** Pointed canvas tent. */
export function tent(site: Site, x: number, y: number, size: number, angle: number, color: number): void {
  boxShadow(site, x, y, size * 0.8, size * 0.8, angle, 11);
  const h = size / 2;
  const pen = new Pen(site.props, x, y, angle);
  const corners: [number, number][] = [[-h, -h], [h, -h], [h, h], [-h, h]];
  [0.18, -0.06, -0.26, 0.02].forEach((k, i) => {
    const [a, b] = [corners[i], corners[(i + 1) % 4]] as [[number, number], [number, number]];
    const at = (t: number): [number, number] => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
    for (let s = 0; s < 6; s++) pen.poly([at(s / 6), at((s + 1) / 6), [0, 0]], shade(s % 2 === 0 ? color : 0xf6ecd6, k));
  });
  pen.circle(0, 0, 2, 0x5a4632);
}

export function umbrella(site: Site, x: number, y: number, r: number, color: number): void {
  discShadow(site, x, y, r, 7);
  const pen = new Pen(site.props, x, y, site.rng() * 3);
  for (let i = 0; i < 8; i++) {
    const [a, b] = [(i / 8) * Math.PI * 2, ((i + 1) / 8) * Math.PI * 2];
    pen.poly([[0, 0], [Math.cos(a) * r, Math.sin(a) * r], [Math.cos(b) * r, Math.sin(b) * r]], i % 2 === 0 ? color : 0xffffff);
  }
  pen.circle(0, 0, 1.3, 0x6b4423);
  // Towels in the shade
  new Pen(site.props, x - r - 5, y + 3, 0.2).rect(0, 0, 6, 14, shade(color, 0.3)).rect(0, -4, 6, 2.4, 0xffffff);
}

/** Round hut with a thatched roof. */
export function hut(site: Site, x: number, y: number, r: number): void {
  discShadow(site, x, y, r, 13);
  const { props, rng } = site;
  props.circle(x, y, r).fill(0x8a6534);
  const pen = new Pen(props, x, y);
  for (let i = 0; i < 40; i++) {
    const a = (i / 40) * Math.PI * 2;
    const light = -(Math.cos(a) * 0.55 + Math.sin(a) * 0.75) * 0.25;
    pen.line([[Math.cos(a) * 3, Math.sin(a) * 3], [Math.cos(a) * r * between(0.9, 1.05, rng), Math.sin(a) * r * between(0.9, 1.05, rng)]], shade(0xc99c56, light), 2.6);
  }
  props.circle(x, y, 4).fill(0x7a5528);
}

/** Floodlight tower: a mast with its lamps, and the light on the ground. */
export function floodlight(site: Site, x: number, y: number): void {
  discShadow(site, x, y, 5, 40);
  const pen = new Pen(site.props, x, y).rect(0, 0, 34, 13, 0x5a5f6e).rect(0, 0, 31, 10, 0x2b2e38);
  for (const lx of [-11, -3.7, 3.7, 11]) for (const ly of [-2.4, 2.4]) pen.circle(lx, ly, 2.2, 0xfffbe0);
  for (const [r, alpha] of [[150, 0.05], [90, 0.07], [40, 0.14]] as const) site.glow.circle(x, y, r).fill({ color: 0xfff3c4, alpha });
}

export function bigScreen(site: Site, x: number, y: number): void {
  boxShadow(site, x, y, 120, 26, 0, 22);
  const pen = new Pen(site.props, x, y).rect(0, 0, 124, 44, 0x15161b).rect(0, 0, 116, 36, 0x1d3f8a);
  // A race on the screen
  pen.line([[-46, 8], [-30, -9], [-6, -6], [6, 9], [24, 7], [32, -8], [47, -8]], 0xffffff, 4);
  pen.circle(-30, -9, 4, 0xffc93d).circle(6, 9, 4, 0xe5252a);
  site.glow.rect(x - 74, y - 34, 148, 68).fill({ color: 0x4f8cff, alpha: 0.16 });
}

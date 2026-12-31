import type { Graphics } from 'pixi.js';
import type { ThemeId } from '../data/tracks/types';

export interface Theme {
  ground: number;
  groundDark: number;
  groundLight: number;
  asphalt: number;
  racingLine: number;
  edge: number;
  curbA: number;
  curbB: number;
  wall: number;
  wallAlt: number;
  gravel: number;
  /** Night races: lamps along the track. */
  lamps?: readonly number[];
  /** Space kept free around each piece of scenery (u). */
  room: number;
  /** How many pieces to place at most. */
  count: number;
  /** Draws one piece of scenery. */
  scenery: (g: Graphics, x: number, y: number, rng: () => number) => void;
}

const SHADOW = { color: 0x000000, alpha: 0.25 };
const pick = <T>(items: readonly T[], rng: () => number): T => items[Math.floor(rng() * items.length)] as T;

function rock(g: Graphics, x: number, y: number, r: number, color: number, light: number): void {
  g.ellipse(x + r * 0.5, y + r * 0.6, r * 1.15, r * 0.85).fill(SHADOW);
  g.ellipse(x, y, r * 1.1, r * 0.85).fill(color);
  g.ellipse(x - r * 0.25, y - r * 0.22, r * 0.6, r * 0.4).fill(light);
}

/** Leafy crown seen from above, in two tones. */
function plant(g: Graphics, x: number, y: number, r: number, points: number, color: number, light: number): void {
  g.circle(x + r * 0.45, y + r * 0.55, r).fill(SHADOW);
  g.star(x, y, points, r, r * 0.74).fill(color);
  g.star(x - r * 0.12, y - r * 0.12, points, r * 0.6, r * 0.42).fill(light);
}

function building(g: Graphics, x: number, y: number, w: number, h: number, roof: number, trim: number): void {
  g.rect(x - w / 2 + 7, y - h / 2 + 9, w, h).fill(SHADOW);
  g.rect(x - w / 2, y - h / 2, w, h).fill(trim);
  g.rect(x - w / 2 + 3, y - h / 2 + 3, w - 6, h - 6).fill(roof);
}

export const THEMES: Record<ThemeId, Theme> = {
  desert: {
    ground: 0xd9a566, groundDark: 0xc48f52, groundLight: 0xe8bb80, asphalt: 0x45464d, racingLine: 0x2c2d33,
    edge: 0xf4f1ea, curbA: 0xd8322a, curbB: 0xf6f3ec, wall: 0xefece4, wallAlt: 0x3d6fb0, gravel: 0xb98a55,
    room: 30, count: 46,
    scenery: (g, x, y, rng) => {
      const r = 6 + rng() * 9;
      if (rng() > 0.45) rock(g, x, y, r, 0xa8734a, 0xc58e62);
      else plant(g, x, y, r, 9, 0x4f8a4a, 0x74ad63);
    },
  },
  harbour: {
    ground: 0xb9b4a6, groundDark: 0xa39d8d, groundLight: 0xcbc6b8, asphalt: 0x4a4c55, racingLine: 0x30323a,
    edge: 0xf4f1ea, curbA: 0x1f6fb5, curbB: 0xf6f3ec, wall: 0xf2efe6, wallAlt: 0x1f6fb5, gravel: 0xa39d8d,
    room: 58, count: 40,
    scenery: (g, x, y, rng) => {
      const [w, h] = [44 + rng() * 34, 40 + rng() * 30];
      const roof = pick([0xc9603f, 0xb5523a, 0xd98a55, 0xe0a35e], rng);
      building(g, x, y, w, h, roof, 0xf3e6cf);
      // Ridge of the roof
      g.rect(x - w / 2 + 6, y - 1.5, w - 12, 3).fill({ color: 0x5a2413, alpha: 0.35 });
    },
  },
  forest: {
    ground: 0x4f7d3c, groundDark: 0x3d6a30, groundLight: 0x64934b, asphalt: 0x43464b, racingLine: 0x2b2d32,
    edge: 0xf1f1e6, curbA: 0xd8322a, curbB: 0xf6f3ec, wall: 0xdedccb, wallAlt: 0x6d4f34, gravel: 0x9c8a63,
    room: 26, count: 150,
    scenery: (g, x, y, rng) => plant(g, x, y, 13 + rng() * 13, 11, pick([0x23512a, 0x2c5e2e, 0x1d4726], rng), 0x3f7a3a),
  },
  neon: {
    ground: 0x1b1c2b, groundDark: 0x141522, groundLight: 0x24263a, asphalt: 0x3a3c4a, racingLine: 0x282a36,
    edge: 0x7df3ff, curbA: 0xff3fa4, curbB: 0x2b2d3f, wall: 0x2fd6ff, wallAlt: 0xff3fa4, gravel: 0x24263a,
    lamps: [0x2fd6ff, 0xff3fa4], room: 60, count: 44,
    scenery: (g, x, y, rng) => {
      const [w, h] = [46 + rng() * 40, 42 + rng() * 40];
      const glow = pick([0x2fd6ff, 0xff3fa4, 0xffd84d, 0x8a6bff], rng);
      g.rect(x - w / 2 - 5, y - h / 2 - 5, w + 10, h + 10).fill({ color: glow, alpha: 0.16 });
      building(g, x, y, w, h, 0x2a2c40, glow);
      for (let i = 0; i < 6; i++) g.rect(x - w / 2 + 8 + rng() * (w - 20), y - h / 2 + 8 + rng() * (h - 20), 5, 5).fill({ color: 0xffe9a8, alpha: 0.8 });
    },
  },
  alpine: {
    ground: 0xe6edf2, groundDark: 0xcdd9e2, groundLight: 0xf8fbfd, asphalt: 0x4b5058, racingLine: 0x31353c,
    edge: 0xffd84d, curbA: 0xd8322a, curbB: 0xffffff, wall: 0xc2ccd4, wallAlt: 0xd8322a, gravel: 0xa9b3ba,
    room: 26, count: 110,
    scenery: (g, x, y, rng) => {
      if (rng() > 0.8) rock(g, x, y, 12 + rng() * 14, 0x7f8a93, 0xb3bec6);
      else {
        const r = 11 + rng() * 10;
        plant(g, x, y, r, 8, 0x2d5a4a, 0x3f7561);
        g.star(x, y, 8, r * 0.42, r * 0.22).fill(0xffffff);
      }
    },
  },
  tropical: {
    ground: 0xeed9a2, groundDark: 0xdcc386, groundLight: 0xf8e9c0, asphalt: 0x4a4b50, racingLine: 0x303136,
    edge: 0xf9f6ea, curbA: 0x12a7a0, curbB: 0xf6f3ec, wall: 0xf6f3ec, wallAlt: 0xff7f50, gravel: 0xc9ad72,
    room: 32, count: 80,
    scenery: (g, x, y, rng) => {
      const r = 14 + rng() * 10;
      if (rng() > 0.86) {
        g.ellipse(x, y, r * 2, r * 1.3).fill(0x2fb7c9);
        g.ellipse(x - 3, y - 3, r * 1.5, r * 0.9).fill(0x5fd3dd);
      } else {
        plant(g, x, y, r, 7, 0x2f8f4a, 0x56b862);
        g.circle(x, y, 2.6).fill(0x6b4423);
      }
    },
  },
  volcano: {
    ground: 0x3b2d2c, groundDark: 0x2b2020, groundLight: 0x4c3a37, asphalt: 0x56565c, racingLine: 0x3b3b41,
    edge: 0xf4d8c0, curbA: 0xff7a1a, curbB: 0x2b2020, wall: 0x8d7b74, wallAlt: 0xff5a1f, gravel: 0x6e5a4e,
    room: 36, count: 60,
    scenery: (g, x, y, rng) => {
      const r = 10 + rng() * 14;
      if (rng() > 0.72) {
        g.ellipse(x, y, r * 2.1, r * 1.3).fill({ color: 0xff5a1f, alpha: 0.25 });
        g.ellipse(x, y, r * 1.6, r * 0.9).fill(0xff5a1f);
        g.ellipse(x - 2, y - 1, r, r * 0.5).fill(0xffc23d);
      } else rock(g, x, y, r, 0x231a1a, 0x5a4642);
    },
  },
  stadium: {
    ground: 0x23402f, groundDark: 0x1b3325, groundLight: 0x2c4e3a, asphalt: 0x41434c, racingLine: 0x2b2d35,
    edge: 0xffffff, curbA: 0xffc21a, curbB: 0x24262e, wall: 0xe8e8ee, wallAlt: 0x8a4de0, gravel: 0x5c5a4c,
    lamps: [0xfff3c4], room: 52, count: 34,
    scenery: (g, x, y, rng) => {
      // A stand full of people
      const [w, h] = [66, 40];
      building(g, x, y, w, h, 0x3a3d49, 0x9aa0b0);
      for (let row = 0; row < 4; row++) {
        for (let seat = 0; seat < 9; seat++) {
          g.circle(x - w / 2 + 8 + seat * 6.2, y - h / 2 + 8 + row * 8, 2.1).fill(pick([0xffc21a, 0xe5252a, 0x4fa3ff, 0xffffff, 0x8a4de0], rng));
        }
      }
    },
  },
};

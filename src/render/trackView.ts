import { Container, Graphics } from 'pixi.js';
import { createRng } from '../core/rng';
import { CURB_WIDTH, HUD_HEIGHT, WORLD_HEIGHT, WORLD_WIDTH } from '../data/world';
import { locate, type Track, type TrackSample } from '../sim/track';

const COLORS = {
  ground: 0xd9a566,
  groundDark: 0xc48f52,
  groundLight: 0xe8bb80,
  asphalt: 0x45464d,
  racingLine: 0x2c2d33,
  edge: 0xf4f1ea,
  curbA: 0xd8322a,
  curbB: 0xf6f3ec,
  shadow: 0x3a2412,
  wall: 0xefece4,
  wallAlt: 0x3d6fb0,
  rock: 0xa8734a,
  rockLight: 0xc58e62,
  cactus: 0x4f8a4a,
  cactusLight: 0x74ad63,
};
/** Samples per curb block. */
const CURB_BLOCK = 2;
/** Samples per wall block. */
const WALL_BLOCK = 5;
const WALL_THICKNESS = 6;

type Side = 1 | -1;

function edge(s: TrackSample, offset: number): [number, number] {
  return [s.x - s.ty * offset, s.y + s.tx * offset];
}

/** Closed band following the track between two lateral offsets. */
function band(track: Track, from: (s: TrackSample) => number, to: (s: TrackSample) => number): number[] {
  const first = track.samples[0] as TrackSample;
  const ring = [...track.samples, first];
  return [
    ...ring.flatMap((s) => edge(s, from(s))),
    ...ring.reverse().flatMap((s) => edge(s, to(s))),
  ];
}

function drawGround(g: Graphics, rng: () => number): void {
  g.rect(0, 0, WORLD_WIDTH, WORLD_HEIGHT).fill(COLORS.ground);
  for (let i = 0; i < 90; i++) {
    g.ellipse(rng() * WORLD_WIDTH, rng() * WORLD_HEIGHT, 40 + rng() * 130, 12 + rng() * 30).fill({
      color: rng() > 0.5 ? COLORS.groundDark : COLORS.groundLight,
      alpha: 0.18,
    });
  }
  for (let i = 0; i < 1400; i++) {
    g.circle(rng() * WORLD_WIDTH, rng() * WORLD_HEIGHT, 0.8 + rng() * 1.4).fill({
      color: COLORS.groundDark,
      alpha: 0.55,
    });
  }
}

function drawCurbs(g: Graphics, track: Track): void {
  const n = track.samples.length;
  for (let i = 0; i < n; i++) {
    const a = track.samples[i] as TrackSample;
    const b = track.samples[(i + 1) % n] as TrackSample;
    if (!a.curb) continue;
    const color = Math.floor(i / CURB_BLOCK) % 2 === 0 ? COLORS.curbA : COLORS.curbB;
    for (const side of [1, -1] as Side[]) {
      const [inA, inB] = [a.halfWidth - 1, b.halfWidth - 1];
      g.poly([
        ...edge(a, side * inA),
        ...edge(b, side * inB),
        ...edge(b, side * (inB + CURB_WIDTH + 1)),
        ...edge(a, side * (inA + CURB_WIDTH + 1)),
      ]).fill(color);
    }
  }
}

function drawWalls(g: Graphics, track: Track): void {
  const n = track.samples.length;
  const sides: [Side, (s: TrackSample) => number][] = [
    [-1, (s) => s.wallLeft],
    [1, (s) => s.wallRight],
  ];
  for (const [side, wall] of sides) {
    g.poly(band(track, (s) => side * wall(s) + 3, (s) => side * (wall(s) + WALL_THICKNESS) + 3)).fill({
      color: COLORS.shadow,
      alpha: 0.35,
    });
    g.poly(band(track, (s) => side * wall(s), (s) => side * (wall(s) + WALL_THICKNESS))).fill(COLORS.wall);
    for (let i = 0; i < n; i += WALL_BLOCK * 2) {
      const block = Array.from({ length: WALL_BLOCK + 1 }, (_, k) => track.samples[(i + k) % n] as TrackSample);
      g.poly([
        ...block.flatMap((s) => edge(s, side * wall(s))),
        ...block.reverse().flatMap((s) => edge(s, side * (wall(s) + WALL_THICKNESS))),
      ]).fill(COLORS.wallAlt);
    }
  }
}

function drawStartLine(g: Graphics, track: Track): void {
  const s = track.samples[0] as TrackSample;
  const cell = 7;
  const rows = Math.floor((s.halfWidth * 2) / cell);
  for (let row = 0; row < rows; row++) {
    for (let col = 0; col < 3; col++) {
      const lat = -s.halfWidth + ((row + 0.5) * s.halfWidth * 2) / rows;
      const along = (col - 1) * cell;
      const [x, y] = edge(s, lat);
      g.rect(x + s.tx * along - cell / 2, y + s.ty * along - cell / 2, cell, cell).fill(
        (row + col) % 2 === 0 ? 0xffffff : 0x17181c,
      );
    }
  }
}

function drawScenery(g: Graphics, track: Track, rng: () => number): void {
  let placed = 0;
  for (let tries = 0; tries < 900 && placed < 46; tries++) {
    const x = 20 + rng() * (WORLD_WIDTH - 40);
    const y = HUD_HEIGHT + 20 + rng() * (WORLD_HEIGHT - HUD_HEIGHT - 40);
    const near = locate(track, x, y);
    const wall = near.lateral > 0 ? near.sample.wallRight : near.sample.wallLeft;
    if (Math.abs(near.lateral) < wall + 30) continue;
    placed++;
    const r = 6 + rng() * 9;
    if (rng() > 0.45) {
      g.ellipse(x + r * 0.5, y + r * 0.6, r * 1.15, r * 0.85).fill({ color: COLORS.shadow, alpha: 0.3 });
      g.ellipse(x, y, r * 1.1, r * 0.85).fill(COLORS.rock);
      g.ellipse(x - r * 0.25, y - r * 0.22, r * 0.6, r * 0.4).fill(COLORS.rockLight);
    } else {
      g.circle(x + r * 0.5, y + r * 0.6, r).fill({ color: COLORS.shadow, alpha: 0.3 });
      g.star(x, y, 9, r, r * 0.72).fill(COLORS.cactus);
      g.star(x, y, 9, r * 0.6, r * 0.4).fill(COLORS.cactusLight);
    }
  }
}

/** Static background: drawn once and kept as a texture. */
export function createTrackView(track: Track): Container {
  const rng = createRng(1);
  const g = new Graphics();
  drawGround(g, rng);
  drawScenery(g, track, rng);
  g.poly(band(track, (s) => -s.wallLeft, (s) => s.wallRight)).fill({
    color: COLORS.groundDark,
    alpha: 0.6,
  });
  drawWalls(g, track);
  drawCurbs(g, track);
  g.poly(band(track, (s) => -s.halfWidth, (s) => s.halfWidth)).fill(COLORS.asphalt);
  for (const [width, alpha] of [
    [30, 0.18],
    [16, 0.22],
  ] as const) {
    g.poly(band(track, () => -width, () => width)).fill({ color: COLORS.racingLine, alpha });
  }
  for (const side of [1, -1] as Side[]) {
    g.poly(
      band(track, (s) => side * (s.halfWidth - 4), (s) => side * (s.halfWidth - 1)),
    ).fill(COLORS.edge);
  }
  drawStartLine(g, track);

  const view = new Container();
  // Clip what is drawn across the edges, or it would show in the letterbox bars.
  const clip = new Graphics().rect(0, 0, WORLD_WIDTH, WORLD_HEIGHT).fill(0xffffff);
  g.mask = clip;
  view.addChild(g, clip);
  view.cacheAsTexture({ resolution: Math.min(2, window.devicePixelRatio || 1), antialias: true });
  return view;
}

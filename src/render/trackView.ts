import { Container, Graphics } from 'pixi.js';
import { createRng } from '../core/rng';
import { CURB_WIDTH, HUD_HEIGHT, WALL_THICKNESS, WORLD_HEIGHT, WORLD_WIDTH } from '../data/world';
import { locate, type Track, type TrackSample } from '../sim/track';
import { THEMES, type Theme } from './themes';

/** Samples per curb block. */
const CURB_BLOCK = 2;
/** Samples per wall block. */
const WALL_BLOCK = 5;
const SHADOW = 0x000000;
const WET = 0x6fb4e8;
/** Samples between two lamps. */
const LAMP_EVERY = 22;

type Side = 1 | -1;

function edge(s: TrackSample, offset: number): [number, number] {
  return [s.x - s.ty * offset, s.y + s.tx * offset];
}

type Offset = (s: TrackSample) => number;

/** Band following a run of samples between two lateral offsets. */
function band(run: readonly TrackSample[], from: Offset, to: Offset): number[] {
  return [...run.flatMap((s) => edge(s, from(s))), ...[...run].reverse().flatMap((s) => edge(s, to(s)))];
}

/** Runs of consecutive samples that satisfy a condition, each with one more sample to close the gap. */
function runs(samples: readonly TrackSample[], test: (s: TrackSample) => boolean): TrackSample[][] {
  const n = samples.length;
  const start = samples.findIndex((s, i) => test(s) && !test(samples[(i - 1 + n) % n] as TrackSample));
  if (start < 0) return samples.length > 0 && test(samples[0] as TrackSample) ? [[...samples, samples[0] as TrackSample]] : [];
  const out: TrackSample[][] = [];
  let run: TrackSample[] | null = null;
  for (let k = 0; k <= n; k++) {
    const s = samples[(start + k) % n] as TrackSample;
    if (k < n && test(s)) {
      if (!run) out.push((run = []));
      run.push(s);
    } else if (run) {
      run.push(s);
      run = null;
    }
  }
  return out;
}

function drawGround(g: Graphics, theme: Theme, rng: () => number): void {
  g.rect(0, 0, WORLD_WIDTH, WORLD_HEIGHT).fill(theme.ground);
  for (let i = 0; i < 90; i++) {
    g.ellipse(rng() * WORLD_WIDTH, rng() * WORLD_HEIGHT, 40 + rng() * 130, 12 + rng() * 30).fill({
      color: rng() > 0.5 ? theme.groundDark : theme.groundLight,
      alpha: 0.18,
    });
  }
  for (let i = 0; i < 1400; i++) {
    g.circle(rng() * WORLD_WIDTH, rng() * WORLD_HEIGHT, 0.8 + rng() * 1.4).fill({
      color: theme.groundDark,
      alpha: 0.55,
    });
  }
}

function drawCurbs(g: Graphics, run: readonly TrackSample[], theme: Theme): void {
  for (let i = 0; i + 1 < run.length; i++) {
    const a = run[i] as TrackSample;
    const b = run[i + 1] as TrackSample;
    if (!a.curb) continue;
    const color = Math.floor(i / CURB_BLOCK) % 2 === 0 ? theme.curbA : theme.curbB;
    for (const side of [1, -1] as Side[]) {
      g.poly(band([a, b], (s) => side * (s.halfWidth - 1), (s) => side * (s.halfWidth + CURB_WIDTH))).fill(color);
    }
  }
}

function drawWalls(g: Graphics, run: readonly TrackSample[], theme: Theme): void {
  const sides: [Side, Offset][] = [
    [-1, (s) => s.wallLeft],
    [1, (s) => s.wallRight],
  ];
  for (const [side, wall] of sides) {
    g.poly(band(run, (s) => side * wall(s) + 3, (s) => side * (wall(s) + WALL_THICKNESS) + 3)).fill({ color: SHADOW, alpha: 0.28 });
    g.poly(band(run, (s) => side * wall(s), (s) => side * (wall(s) + WALL_THICKNESS))).fill(theme.wall);
    for (let i = 0; i + 1 < run.length; i += WALL_BLOCK * 2) {
      const block = run.slice(i, i + WALL_BLOCK + 1);
      g.poly(band(block, (s) => side * wall(s), (s) => side * (wall(s) + WALL_THICKNESS))).fill(theme.wallAlt);
    }
  }
}

/** Road, ground beside it, curbs and walls along a run of samples. */
function drawRoad(g: Graphics, run: readonly TrackSample[], theme: Theme): void {
  g.poly(band(run, (s) => -s.wallLeft, (s) => s.wallRight)).fill(theme.groundDark);
  for (const [k, side] of [[0, -1], [1, 1]] as const) {
    const wall: Offset = (s) => side * (side < 0 ? s.wallLeft : s.wallRight);
    for (const part of runs(run, (s) => s.ground[k] === 'gravel')) g.poly(band(part, (s) => side * s.halfWidth, wall)).fill(theme.gravel);
  }
  drawWalls(g, run, theme);
  drawCurbs(g, run, theme);
  g.poly(band(run, (s) => -s.halfWidth, (s) => s.halfWidth)).fill(theme.asphalt);
  for (const [width, alpha] of [
    [30, 0.18],
    [16, 0.22],
  ] as const) {
    g.poly(band(run, () => -width, () => width)).fill({ color: theme.racingLine, alpha });
  }
  for (const [k, side] of [[0, -1], [1, 1]] as const) drawWet(g, run, k, side);
  for (const side of [1, -1] as Side[]) {
    g.poly(band(run, (s) => side * (s.halfWidth - 4), (s) => side * (s.halfWidth - 1))).fill(theme.edge);
  }
}

/** Wet asphalt: a bluish sheen with ripples, so it does not rely on colour alone. */
function drawWet(g: Graphics, run: readonly TrackSample[], k: 0 | 1, side: Side): void {
  for (const part of runs(run, (s) => s.road[k] === 'wet')) {
    g.poly(band(part, () => 0, (s) => side * (s.halfWidth - 4))).fill({ color: WET, alpha: 0.34 });
    for (let i = 2; i + 3 < part.length; i += 4) {
      const lateral = side * (8 + ((i * 37) % 40));
      const [ax, ay] = edge(part[i] as TrackSample, lateral);
      const [bx, by] = edge(part[i + 2] as TrackSample, lateral + 5);
      g.moveTo(ax, ay).lineTo(bx, by).stroke({ color: 0xffffff, width: 2.5, alpha: 0.5, cap: 'round' });
    }
  }
}

function drawLamps(g: Graphics, run: readonly TrackSample[], colors: readonly number[]): void {
  for (let i = 0; i < run.length; i += LAMP_EVERY) {
    const s = run[i] as TrackSample;
    const color = colors[(i / LAMP_EVERY) % colors.length] as number;
    for (const [x, y] of [edge(s, -s.wallLeft - 3), edge(s, s.wallRight + 3)]) {
      for (const [r, alpha] of [[46, 0.06], [28, 0.1], [14, 0.2]] as const) g.circle(x, y, r).fill({ color, alpha });
      g.circle(x, y, 3.5).fill(0xffffff);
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

function drawScenery(g: Graphics, track: Track, theme: Theme, rng: () => number): void {
  const placed: [number, number][] = [];
  for (let tries = 0; tries < 2500 && placed.length < theme.count; tries++) {
    const x = theme.room * 0.6 + rng() * (WORLD_WIDTH - theme.room * 1.2);
    const y = HUD_HEIGHT + theme.room * 0.6 + rng() * (WORLD_HEIGHT - HUD_HEIGHT - theme.room * 1.2);
    const near = locate(track, x, y);
    const wall = near.lateral > 0 ? near.sample.wallRight : near.sample.wallLeft;
    if (Math.hypot(near.sample.x - x, near.sample.y - y) < wall + theme.room) continue;
    if (placed.some(([px, py]) => Math.hypot(px - x, py - y) < theme.room * 1.35)) continue;
    placed.push([x, y]);
    theme.scenery(g, x, y, rng);
  }
}

/** Draws once and keeps the result as a texture. */
function bake(g: Graphics): Container {
  const view = new Container();
  // Clip what is drawn across the edges, or it would show in the letterbox bars.
  const clip = new Graphics().rect(0, 0, WORLD_WIDTH, WORLD_HEIGHT).fill(0xffffff);
  g.mask = clip;
  view.addChild(g, clip);
  view.cacheAsTexture({ resolution: Math.min(2, window.devicePixelRatio || 1), antialias: true });
  return view;
}

export interface TrackView {
  ground: Container;
  /** Drawn above the cars that pass below it. */
  bridge: Container | null;
}

/** Static background, and the bridge if the track has one. */
export function createTrackView(track: Track): TrackView {
  const theme = THEMES[track.theme];
  const rng = createRng(1);
  const g = new Graphics();
  drawGround(g, theme, rng);
  drawScenery(g, track, theme, rng);
  const loop = [...track.samples, track.samples[0] as TrackSample];
  const [deck] = runs(track.samples, (s) => s.level > 0);
  // The part under the bridge is drawn last, or the ground of the ramps would cover it.
  if (deck) {
    drawRoad(g, deck, theme);
    for (const run of runs(track.samples, (s) => s.level === 0)) drawRoad(g, run, theme);
  } else drawRoad(g, loop, theme);
  drawStartLine(g, track);
  if (theme.lamps) drawLamps(g, track.samples, theme.lamps);
  if (!deck) return { ground: bake(g), bridge: null };

  const b = new Graphics();
  // The shadow is widest in the middle, where the bridge is highest.
  const height = (s: TrackSample): number => 16 * Math.sin((Math.PI * deck.indexOf(s)) / (deck.length - 1));
  b.poly(band(deck, (s) => -s.wallLeft, (s) => s.wallRight + WALL_THICKNESS + height(s))).fill({ color: SHADOW, alpha: 0.35 });
  drawRoad(b, deck, theme);
  return { ground: bake(g), bridge: bake(b) };
}

import { BlurFilter, Container, Graphics } from 'pixi.js';
import { createRng } from '../core/rng';
import { CAR_COUNT, GRID } from '../data/race';
import { isDark, WEATHER, type WeatherId } from '../data/weather';
import { CURB_WIDTH, WALL_THICKNESS, WORLD_HEIGHT, WORLD_WIDTH } from '../data/world';
import { pointAt, sampleAt, type Track, type TrackSample } from '../sim/track';
import { PLACES } from './scenery/places';
import { Site } from './scenery/site';
import { themeFor, type Theme } from './themes';

/** Samples per curb block. */
const CURB_BLOCK = 2;
/** Samples per wall block. */
const WALL_BLOCK = 5;
const SHADOW = 0x000000;
const WET = 0x6fb4e8;
/** Samples between two lamps. */
const LAMP_EVERY = 22;

/** Bends tighter than this have tyres behind the wall (1/u). */
const TYRE_CURVATURE = 1 / 230;
const SHADOW_ALPHA = 0.34;
/** The racing line cuts the bends: lateral shift for each unit of curvature, and samples it is smoothed over. */
const LINE_CUT = 5200;
const LINE_WINDOW = 14;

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
function drawRoad(g: Graphics, run: readonly TrackSample[], theme: Theme, rng: () => number): void {
  g.poly(band(run, (s) => -s.wallLeft, (s) => s.wallRight)).fill(theme.groundDark);
  for (const [k, side] of [[0, -1], [1, 1]] as const) {
    const wall: Offset = (s) => side * (side < 0 ? s.wallLeft : s.wallRight);
    for (const part of runs(run, (s) => s.ground[k] === 'gravel')) g.poly(band(part, (s) => side * s.halfWidth, wall)).fill(theme.gravel);
  }
  drawWalls(g, run, theme);
  drawCurbs(g, run, theme);
  g.poly(band(run, (s) => -s.halfWidth, (s) => s.halfWidth)).fill(theme.asphalt);
  drawAsphalt(g, run, theme, rng);
  for (const [k, side] of [[0, -1], [1, 1]] as const) drawWet(g, run, k, side);
  for (const side of [1, -1] as Side[]) {
    g.poly(band(run, (s) => side * (s.halfWidth - 4), (s) => side * (s.halfWidth - 1))).fill(theme.edge);
  }
}

/** Grain, seams and the rubber left on the racing line. */
function drawAsphalt(g: Graphics, run: readonly TrackSample[], theme: Theme, rng: () => number): void {
  const n = run.length;
  const closed = run[0] === run[n - 1];
  const at = (i: number): TrackSample => run[closed ? (i + n - 1) % (n - 1) : Math.min(n - 1, Math.max(0, i))] as TrackSample;
  const line = new Map<TrackSample, number>();
  run.forEach((s, i) => {
    let sum = 0;
    for (let k = -LINE_WINDOW; k <= LINE_WINDOW; k++) sum += at(i + k).curvature;
    const limit = s.halfWidth - 30;
    line.set(s, Math.max(-limit, Math.min(limit, (LINE_CUT * sum) / (2 * LINE_WINDOW + 1))));
  });
  for (const [width, alpha] of [[34, 0.13], [25, 0.14], [16, 0.16]] as const) {
    g.poly(band(run, (s) => (line.get(s) ?? 0) - width, (s) => (line.get(s) ?? 0) + width)).fill({ color: theme.racingLine, alpha });
  }
  for (const tyre of [-8, 8]) {
    g.poly(band(run, (s) => (line.get(s) ?? 0) + tyre - 2.6, (s) => (line.get(s) ?? 0) + tyre + 2.6)).fill({ color: theme.racingLine, alpha: 0.4 });
  }
  for (let i = 0; i < n * 7; i++) {
    const s = run[Math.floor(rng() * n)] as TrackSample;
    const [x, y] = edge(s, (rng() * 2 - 1) * (s.halfWidth - 5));
    const size = 0.8 + rng() * 1.3;
    g.rect(x + s.tx * rng() * 8, y + s.ty * rng() * 8, size, size).fill({ color: rng() > 0.5 ? 0xffffff : 0x000000, alpha: 0.13 });
  }
}

/** Boxes painted where the cars start. */
function drawGrid(g: Graphics, track: Track): void {
  for (let i = 0; i < CAR_COUNT; i++) {
    const progress = track.length - (GRID.firstSlot + i * GRID.spacing);
    const { x, y } = pointAt(track, progress, i % 2 === 0 ? -GRID.lateral : GRID.lateral);
    const { tx, ty } = sampleAt(track, progress);
    const at = (along: number, side: number): [number, number] => [x + tx * along - ty * side, y + ty * along + tx * side];
    g.moveTo(...at(10, -13)).lineTo(...at(25, -13)).lineTo(...at(25, 13)).lineTo(...at(10, 13)).stroke({ color: 0xffffff, width: 2, alpha: 0.75 });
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

/** Piles of tyres behind the walls, on the outside of the bends. */
function drawTyres(site: Site, track: Track, theme: Theme): void {
  track.samples.forEach((s, i) => {
    if (Math.abs(s.curvature) < TYRE_CURVATURE || s.level > 0) return;
    const side = s.curvature > 0 ? -1 : 1;
    const wall = side < 0 ? s.wallLeft : s.wallRight;
    const [x, y] = edge(s, side * (wall + WALL_THICKNESS + 7));
    site.shadow.circle(x + 3, y + 4, 6).fill(0);
    site.props.circle(x, y, 6).fill(i % 8 < 4 ? 0x26272c : theme.wallAlt).circle(x, y, 3.4).fill(0x0f1013).circle(x, y, 2).fill(0x4a4b52);
  });
}

/** The night on the road, walls included: lighter than around it, because the road must be read. */
function coverRoad(g: Graphics, run: readonly TrackSample[], { color, alpha }: { color: number; alpha: number }): void {
  g.poly(band(run, (s) => -s.wallLeft - WALL_THICKNESS, (s) => s.wallRight + WALL_THICKNESS)).fill({ color, alpha: alpha * 0.6 });
}

/** Reflections of the wet road, or snow and ice left on it. The grip is the same everywhere: these are only looks. */
function drawConditions(g: Graphics, run: readonly TrackSample[], weather: WeatherId, rng: () => number): void {
  const { rain, snow } = WEATHER[weather];
  if (run.length === 0 || (rain === 0 && !snow)) return;
  const count = run.length * (snow ? 1.6 : 1.1 * rain);
  for (let i = 0; i < count; i++) {
    const s = run[Math.floor(rng() * run.length)] as TrackSample;
    const lateral = (rng() * 2 - 1) * (s.halfWidth - 12);
    const [x, y] = edge(s, lateral);
    const [long, wide] = [8 + rng() * 22, 1.5 + rng() * 3.5];
    const at = (along: number, side: number): [number, number] => [x + s.tx * along - s.ty * side, y + s.ty * along + s.tx * side];
    g.poly([...at(-long, 0), ...at(-long * 0.4, -wide), ...at(long * 0.5, -wide * 0.8), ...at(long, 0), ...at(long * 0.3, wide), ...at(-long * 0.6, wide * 0.7)])
      .fill(snow ? { color: 0xffffff, alpha: 0.1 + 0.3 * (Math.abs(lateral) / s.halfWidth) } : { color: 0xbfdcf2, alpha: 0.1 });
  }
}

/** Draws once and keeps the result as a texture. */
function bake(...layers: Container[]): Container {
  const view = new Container();
  // Clip what is drawn across the edges, or it would show in the letterbox bars.
  const clip = new Graphics().rect(0, 0, WORLD_WIDTH, WORLD_HEIGHT).fill(0xffffff);
  const content = new Container();
  content.addChild(...layers);
  content.mask = clip;
  view.addChild(content, clip);
  view.cacheAsTexture({ resolution: Math.min(2, window.devicePixelRatio || 1), antialias: true });
  return view;
}

export interface TrackView {
  weather: WeatherId;
  theme: Theme;
  ground: Container;
  /** Drawn above the cars that pass below it. */
  bridge: Container | null;
  /** Above all the cars: clouds, birds, snow. */
  sky: Container;
  /** Moves the weather and, with full details, what is alive around the track. `calm`: no flashing lights. */
  update(seconds: number, full: boolean, calm: boolean): void;
  destroy(): void;
}

/** Static background, and the bridge if the track has one. */
export function createTrackView(track: Track, weather: WeatherId): TrackView {
  const theme = themeFor(track.theme, weather);
  const dark = isDark(weather, track.theme);
  const rng = createRng(1);
  const site = new Site(track, rng, dark);
  drawGround(site.ground, theme, rng);
  PLACES[track.theme](site);
  drawTyres(site, track, theme);
  const verge = (s: TrackSample): number => WALL_THICKNESS + (s.level > 0 ? 0 : 14);
  const loop = [...track.samples, track.samples[0] as TrackSample];
  // In short pieces: inside tight bends the outline of a long one would cross itself.
  for (let i = 0; i + 1 < loop.length; i += 3) {
    site.ground.poly(band(loop.slice(i, i + 5), (s) => -s.wallLeft - verge(s), (s) => s.wallRight + verge(s))).fill(theme.apron);
  }
  site.shadow.alpha = SHADOW_ALPHA;
  site.shadow.filters = [new BlurFilter({ strength: 2, quality: 3, clipToViewport: false })];
  site.glow.blendMode = 'add';
  site.glow.filters = [new BlurFilter({ strength: 9, quality: 4, clipToViewport: false })];

  // By day the lights hardly show.
  site.glow.alpha = dark ? 1 : 0.35;

  const g = new Graphics();
  const [deck] = runs(track.samples, (s) => s.level > 0);
  // The part under the bridge is drawn last, or the ground of the ramps would cover it.
  if (deck) {
    drawRoad(g, deck, theme, rng);
    for (const run of runs(track.samples, (s) => s.level === 0)) drawRoad(g, run, theme, rng);
  } else drawRoad(g, loop, theme, rng);
  drawConditions(g, track.samples.filter((s) => s.level === 0), weather, rng);
  drawGrid(g, track);
  drawStartLine(g, track);
  // Night, rain or snow cover the surroundings and, less, the road. The lamps stay above.
  const { veil } = theme;
  const [cover, roadCover, lamps] = [new Graphics(), new Graphics(), new Graphics()];
  if (veil) {
    cover.rect(0, 0, WORLD_WIDTH, WORLD_HEIGHT).fill(veil);
    if (dark && !WEATHER[weather].snow) coverRoad(roadCover, loop, veil);
  }
  if (theme.lamps) drawLamps(lamps, track.samples, theme.lamps);
  const ground = bake(site.ground, site.shadow, site.props, cover, site.glow, g, roadCover, lamps);
  const view = (bridge: Container | null): TrackView => {
    const { life } = site;
    life.fillSky(track.theme, weather, dark);
    if (veil) life.dim(veil);
    // Everything takes its place, even if it will never move.
    life.update(0, true, true);
    const whole = new Container();
    whole.addChild(ground, life.ground);
    return {
      ground: whole,
      weather,
      theme,
      bridge,
      sky: life.sky,
      update: (seconds, full, calm) => life.update(seconds, full, calm),
      destroy: () => {
        for (const part of [whole, bridge, life.sky]) part?.destroy({ children: true });
      },
    };
  };
  if (!deck) return view(null);

  const b = new Graphics();
  // The shadow is widest in the middle, where the bridge is highest.
  const height = (s: TrackSample): number => 16 * Math.sin((Math.PI * deck.indexOf(s)) / (deck.length - 1));
  b.poly(band(deck, (s) => -s.wallLeft, (s) => s.wallRight + WALL_THICKNESS + height(s))).fill({ color: SHADOW, alpha: 0.35 });
  drawRoad(b, deck, theme, rng);
  drawConditions(b, deck, weather, rng);
  if (veil && dark && !WEATHER[weather].snow) coverRoad(b, deck, veil);
  return view(bake(b));
}

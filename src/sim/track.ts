import type { Surface } from '../data/surfaces';
import type { TrackDef, TrackPoint } from '../data/tracks/types';
import { CURB_MAX_RADIUS, CURB_WIDTH } from '../data/world';
import { mod, wrapAngle } from './math';

const SAMPLE_SPACING = 8;
const SPLINE_STEPS = 64;
/** Coarse stride of the nearest-point search, refined afterwards. */
const SEARCH_STRIDE = 8;
/** Samples on each side used to smooth curvature. */
const CURVATURE_WINDOW = 4;

export interface TrackSample {
  x: number;
  y: number;
  /** Unit tangent in driving direction. The right-hand normal is (-ty, tx). */
  tx: number;
  ty: number;
  halfWidth: number;
  /** Distance of the walls from the centreline. */
  wallLeft: number;
  wallRight: number;
  /** Signed curvature (1/u), positive for right-hand bends. */
  curvature: number;
  curb: boolean;
}

export interface TrackPosition {
  /** Nearest centreline sample. */
  sample: TrackSample;
  /** Distance along the centreline from the start line, in [0, length). */
  progress: number;
  /** Signed distance from the centreline, positive on the right. */
  lateral: number;
  surface: Surface;
}

export interface Track {
  id: string;
  samples: readonly TrackSample[];
  length: number;
  spacing: number;
}

function catmullRom(a: number, b: number, c: number, d: number, t: number): number {
  return (
    0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t * t * t)
  );
}

function wrapped<T>(items: readonly T[], index: number): T {
  return items[mod(index, items.length)] as T;
}

function tracePolyline(points: readonly TrackPoint[]): TrackPoint[] {
  const out: TrackPoint[] = [];
  for (let i = 0; i < points.length; i++) {
    const [a, b, c, d] = [i - 1, i, i + 1, i + 2].map((k) => wrapped(points, k)) as [
      TrackPoint,
      TrackPoint,
      TrackPoint,
      TrackPoint,
    ];
    for (let k = 0; k < SPLINE_STEPS; k++) {
      const t = k / SPLINE_STEPS;
      out.push({
        x: catmullRom(a.x, b.x, c.x, d.x, t),
        y: catmullRom(a.y, b.y, c.y, d.y, t),
        width: b.width + (c.width - b.width) * t,
      });
    }
  }
  return out;
}

/** Resamples a closed polyline at constant distance. */
function resample(line: readonly TrackPoint[]): { points: TrackPoint[]; length: number } {
  const cumulative = [0];
  for (let i = 0; i < line.length; i++) {
    const a = wrapped(line, i);
    const b = wrapped(line, i + 1);
    cumulative.push((cumulative[i] as number) + Math.hypot(b.x - a.x, b.y - a.y));
  }
  const length = cumulative[line.length] as number;
  const count = Math.round(length / SAMPLE_SPACING);
  const points: TrackPoint[] = [];
  let seg = 0;
  for (let i = 0; i < count; i++) {
    const s = (i * length) / count;
    while ((cumulative[seg + 1] as number) <= s) seg++;
    const start = cumulative[seg] as number;
    const t = (s - start) / ((cumulative[seg + 1] as number) - start);
    const a = wrapped(line, seg);
    const b = wrapped(line, seg + 1);
    points.push({
      x: a.x + (b.x - a.x) * t,
      y: a.y + (b.y - a.y) * t,
      width: a.width + (b.width - a.width) * t,
    });
  }
  return { points, length };
}

export function buildTrack(def: TrackDef): Track {
  const { points, length } = resample(tracePolyline(def.points));
  const spacing = length / points.length;
  const headings = points.map((_, i) => {
    const prev = wrapped(points, i - 1);
    const next = wrapped(points, i + 1);
    return Math.atan2(next.y - prev.y, next.x - prev.x);
  });
  const samples = points.map((p, i): TrackSample => {
    const heading = headings[i] as number;
    const turn = wrapAngle(
      wrapped(headings, i + CURVATURE_WINDOW) - wrapped(headings, i - CURVATURE_WINDOW),
    );
    const curvature = turn / (2 * CURVATURE_WINDOW * spacing);
    return {
      x: p.x,
      y: p.y,
      tx: Math.cos(heading),
      ty: Math.sin(heading),
      halfWidth: p.width / 2,
      wallLeft: p.width / 2 + def.runoff.left,
      wallRight: p.width / 2 + def.runoff.right,
      curvature,
      curb: Math.abs(curvature) > 1 / CURB_MAX_RADIUS,
    };
  });
  return { id: def.id, samples, length, spacing };
}

export function sampleAt(track: Track, progress: number): TrackSample {
  return wrapped(track.samples, Math.round(mod(progress, track.length) / track.spacing));
}

/** World position at a given progress and lateral offset. */
export function pointAt(track: Track, progress: number, lateral: number): { x: number; y: number } {
  const s = sampleAt(track, progress);
  return { x: s.x - s.ty * lateral, y: s.y + s.tx * lateral };
}

export function locate(track: Track, x: number, y: number): TrackPosition {
  const { samples } = track;
  let best = 0;
  let bestDist = Infinity;
  const consider = (index: number): void => {
    const i = mod(index, samples.length);
    const s = samples[i] as TrackSample;
    const dist = (s.x - x) ** 2 + (s.y - y) ** 2;
    if (dist < bestDist) {
      bestDist = dist;
      best = i;
    }
  };
  for (let i = 0; i < samples.length; i += SEARCH_STRIDE) consider(i);
  const coarse = best;
  for (let k = 1 - SEARCH_STRIDE; k < SEARCH_STRIDE; k++) consider(coarse + k);

  const s = samples[best] as TrackSample;
  const dx = x - s.x;
  const dy = y - s.y;
  const lateral = dy * s.tx - dx * s.ty;
  const progress = mod(best * track.spacing + dx * s.tx + dy * s.ty, track.length);
  // Real distance, not |lateral|: far from the track the two can differ.
  const distance = Math.sqrt(bestDist);
  const surface: Surface =
    distance <= s.halfWidth
      ? 'asphalt'
      : s.curb && distance <= s.halfWidth + CURB_WIDTH
        ? 'curb'
        : 'grass';
  return { sample: s, progress, lateral, surface };
}

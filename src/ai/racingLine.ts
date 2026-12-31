import { AI } from '../data/ai';
import { DRAFT } from '../data/race';
import { SURFACES, type Surface } from '../data/surfaces';
import type { Tuning } from '../data/tuning';
import { clamp, mod } from '../sim/math';
import { surfaceAt, type Track, type TrackSample } from '../sim/track';

const SURFACE_IDS = Object.keys(SURFACES) as Surface[];

/** A path around the track, sampled like the centreline. */
export interface RacingLine {
  /** Lateral shift from the ideal line (u). */
  shift: number;
  /** Lateral position from the centreline at each sample. */
  lateral: Float64Array;
  curvature: Float64Array;
  /** Distance to the next sample along this path. */
  step: Float64Array;
  /** Grip and top speed of the surface along this path (share of dry asphalt). */
  grip: Float64Array;
  topSpeed: Float64Array;
}

/** From coarse to fine: long bends settle quickly on few points, details come later. */
const LEVELS: readonly [stride: number, passes: number][] = [
  [16, 3000],
  [8, 1500],
  [4, 600],
  [2, 200],
  [1, 80],
];
const SMOOTHING_PASSES = 60;
const CURVATURE_WINDOW = 3;

function limitAt(s: TrackSample): number {
  return s.halfWidth - AI.edgeMargin;
}

/** Minimises curvature (sum of squared second differences) within the track edges. */
function idealLateral(track: Track): Float64Array {
  const { samples } = track;
  const n = samples.length;
  const lateral = new Float64Array(n);
  for (const [stride, passes] of LEVELS) {
    const nodes: number[] = [];
    for (let i = 0; i < n; i += stride) nodes.push(i);
    const m = nodes.length;
    const px = new Float64Array(m);
    const py = new Float64Array(m);
    const place = (k: number): void => {
      const i = nodes[k] as number;
      const s = samples[i] as TrackSample;
      const offset = lateral[i] as number;
      px[k] = s.x - s.ty * offset;
      py[k] = s.y + s.tx * offset;
    };
    for (let k = 0; k < m; k++) place(k);
    const bend = (p: Float64Array, k: number): number =>
      (p[mod(k - 1, m)] as number) - 2 * (p[mod(k, m)] as number) + (p[mod(k + 1, m)] as number);
    for (let pass = 0; pass < passes; pass++) {
      for (let k = 0; k < m; k++) {
        const i = nodes[k] as number;
        const s = samples[i] as TrackSample;
        const gx = bend(px, k - 1) - 2 * bend(px, k) + bend(px, k + 1);
        const gy = bend(py, k - 1) - 2 * bend(py, k) + bend(py, k + 1);
        const gradient = (gy * s.tx - gx * s.ty) / 6;
        const limit = limitAt(s);
        lateral[i] = clamp((lateral[i] as number) - gradient, -limit, limit);
        place(k);
      }
    }
    // Fill the samples between nodes for the next, finer level.
    for (let k = 0; k < m; k++) {
      const from = nodes[k] as number;
      const to = k + 1 < m ? (nodes[k + 1] as number) : n;
      const a = lateral[from] as number;
      const b = lateral[to % n] as number;
      for (let i = from + 1; i < to; i++) lateral[i] = a + ((b - a) * (i - from)) / (to - from);
    }
  }
  return lateral;
}

function shifted(track: Track, ideal: Float64Array, shift: number): Float64Array {
  const n = ideal.length;
  let line = ideal.map((offset, i) => {
    const limit = limitAt(track.samples[i] as TrackSample);
    return clamp(offset + shift, -limit, limit);
  });
  // Clamping leaves corners in the path: round them off.
  for (let pass = 0; shift !== 0 && pass < SMOOTHING_PASSES; pass++) {
    const prev = line;
    line = prev.map(
      (v, i) => v / 2 + ((prev[mod(i - 1, n)] as number) + (prev[(i + 1) % n] as number)) / 4,
    );
  }
  return line;
}

function measure(track: Track, lateral: Float64Array, shift: number): RacingLine {
  const n = lateral.length;
  const xs = lateral.map((o, i) => (track.samples[i] as TrackSample).x - (track.samples[i] as TrackSample).ty * o);
  const ys = lateral.map((o, i) => (track.samples[i] as TrackSample).y + (track.samples[i] as TrackSample).tx * o);
  const at = (values: Float64Array, i: number): number => values[mod(i, n)] as number;
  const curvature = lateral.map((_, i) => {
    const [ax, ay] = [at(xs, i - CURVATURE_WINDOW), at(ys, i - CURVATURE_WINDOW)];
    const [bx, by] = [at(xs, i), at(ys, i)];
    const [cx, cy] = [at(xs, i + CURVATURE_WINDOW), at(ys, i + CURVATURE_WINDOW)];
    // Circle through three points: 4 × area / product of the sides
    const cross = (bx - ax) * (cy - ay) - (by - ay) * (cx - ax);
    const sides = Math.hypot(bx - ax, by - ay) * Math.hypot(cx - bx, cy - by) * Math.hypot(cx - ax, cy - ay);
    return (2 * Math.abs(cross)) / Math.max(sides, 1e-9);
  });
  const step = lateral.map((_, i) => Math.hypot(at(xs, i + 1) - at(xs, i), at(ys, i + 1) - at(ys, i)));
  const surface = lateral.map((o, i) => SURFACE_IDS.indexOf(surfaceAt(track.samples[i] as TrackSample, o)));
  const property = (key: 'grip' | 'topSpeed'): Float64Array => surface.map((id) => SURFACES[SURFACE_IDS[id] ?? 'asphalt'][key]);
  return { shift, lateral, curvature, step, grip: property('grip'), topSpeed: property('topSpeed') };
}

/** The ideal line and its parallel alternatives, ordered by shift. */
export function buildRacingLines(track: Track): RacingLine[] {
  const ideal = idealLateral(track);
  return AI.laneShifts.map((shift) => measure(track, shifted(track, ideal, shift), shift));
}

/**
 * Highest speed at each sample that still allows the next bends: cornering limit, then braking
 * backwards. Acceleration is left to the physics: planning it too would hold back a car that is
 * faster than usual, with boost or in a tow.
 */
export function speedProfile(line: RacingLine, tuning: Tuning, cornerQuota: number): Float64Array {
  const n = line.curvature.length;
  const fastest = tuning.topSpeed * tuning.boostTopSpeed * (1 + DRAFT.topSpeed);
  const speed = line.curvature.map((k, i) =>
    Math.min(fastest, cornerQuota * Math.sqrt((tuning.lateralGrip * (line.grip[i] as number)) / Math.max(k, 1e-6))),
  );
  const braking = 2 * tuning.braking * AI.brakingShare;
  // Two laps, so the result does not depend on where the loop starts.
  for (let k = 2 * n - 1; k >= 0; k--) {
    const i = k % n;
    const next = speed[(i + 1) % n] as number;
    speed[i] = Math.min(speed[i] as number, Math.sqrt(next ** 2 + braking * (line.grip[i] as number) * (line.step[i] as number)));
  }
  return speed;
}

import type { TrackPoint } from './types';

/** Corner of a track outline: position, bend radius, and width from here on. */
export type Corner = readonly [x: number, y: number, radius: number, width?: number];

/** Distance between control points (u). */
const STEP = 45;

/**
 * Turns an outline of straights joined by round bends into control points for the spline.
 * The first corner is the start line and lies on a straight (radius 0).
 */
export function fromCorners(corners: readonly Corner[], width: number): TrackPoint[] {
  const n = corners.length;
  const at = (i: number): Corner => corners[(i + n) % n] as Corner;
  let current = width;
  const bends = corners.map((corner, i) => {
    const [x, y, radius, newWidth] = corner;
    current = newWidth ?? current;
    const [px, py] = at(i - 1);
    const [qx, qy] = at(i + 1);
    const before = Math.atan2(y - py, x - px);
    const after = Math.atan2(qy - y, qx - x);
    const turn = Math.atan2(Math.sin(after - before), Math.cos(after - before));
    return { x, y, radius, before, after, turn, cut: radius * Math.tan(Math.abs(turn) / 2), width: current };
  });

  const points: TrackPoint[] = [];
  bends.forEach((bend, i) => {
    const next = bends[(i + 1) % n] as (typeof bends)[number];
    const side = Math.sign(bend.turn);
    // The bend
    const [ex, ey] = [bend.x - Math.cos(bend.before) * bend.cut, bend.y - Math.sin(bend.before) * bend.cut];
    const arcSteps = Math.max(1, Math.round((bend.radius * Math.abs(bend.turn)) / STEP));
    if (bend.radius === 0) points.push({ x: bend.x, y: bend.y, width: bend.width });
    else {
      const cx = ex - Math.sin(bend.before) * bend.radius * side;
      const cy = ey + Math.cos(bend.before) * bend.radius * side;
      for (let k = 0; k <= arcSteps; k++) {
        const angle = bend.before + (bend.turn * k) / arcSteps;
        points.push({
          x: cx + Math.sin(angle) * bend.radius * side,
          y: cy - Math.cos(angle) * bend.radius * side,
          width: bend.width,
        });
      }
    }
    // The straight that follows, without its ends
    const [ax, ay] = [bend.x + Math.cos(bend.after) * bend.cut, bend.y + Math.sin(bend.after) * bend.cut];
    const [bx, by] = [next.x - Math.cos(next.before) * next.cut, next.y - Math.sin(next.before) * next.cut];
    const length = (bx - ax) * Math.cos(bend.after) + (by - ay) * Math.sin(bend.after);
    if (length < -1) throw new Error(`Bends ${i} and ${(i + 1) % n} overlap by ${(-length).toFixed(0)} u`);
    const steps = Math.round(length / STEP);
    for (let k = 1; k < steps; k++) {
      const s = k / steps;
      points.push({ x: ax + (bx - ax) * s, y: ay + (by - ay) * s, width: bend.width + (next.width - bend.width) * s });
    }
  });
  // Where two bends meet, the end of one is the start of the next: keep it once.
  return points.filter((p, i) => {
    const q = points[(i + 1) % points.length] as TrackPoint;
    return Math.hypot(p.x - q.x, p.y - q.y) > STEP / 4;
  });
}

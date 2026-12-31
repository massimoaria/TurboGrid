import { COLLISION as C } from '../data/race';
import type { CarState } from './car';
import { locate, type Track } from './track';

const REACH = 2 * (Math.max(...C.circleOffsets) + C.circleRadius);

/** Separates two cars and exchanges momentum. Returns the impact speed, 0 without contact. */
export function collideCars(a: CarState, b: CarState, massA = 1, massB = 1): number {
  if (a.immunity > 0 || b.immunity > 0) return 0;
  if (Math.abs(a.x - b.x) > REACH || Math.abs(a.y - b.y) > REACH) return 0;

  const [aCos, aSin] = [Math.cos(a.heading), Math.sin(a.heading)];
  const [bCos, bSin] = [Math.cos(b.heading), Math.sin(b.heading)];
  // Only the deepest pair of circles counts: one clean contact instead of several noisy ones.
  let depth = 0;
  let [nx, ny, leverA, leverB] = [0, 0, 0, 0];
  for (const oa of C.circleOffsets) {
    for (const ob of C.circleOffsets) {
      const dx = b.x + bCos * ob - a.x - aCos * oa;
      const dy = b.y + bSin * ob - a.y - aSin * oa;
      const dist = Math.hypot(dx, dy);
      const overlap = 2 * C.circleRadius - dist;
      if (overlap <= depth) continue;
      depth = overlap;
      // Coincident centres have no direction: push apart sideways.
      [nx, ny] = dist > 1e-6 ? [dx / dist, dy / dist] : [-aSin, aCos];
      [leverA, leverB] = [oa, ob];
    }
  }
  if (depth <= 0) return 0;

  a.x -= (nx * depth) / 2;
  a.y -= (ny * depth) / 2;
  b.x += (nx * depth) / 2;
  b.y += (ny * depth) / 2;

  const closing = (a.vx - b.vx) * nx + (a.vy - b.vy) * ny;
  if (closing <= 0) return 0;
  // The heavier car changes speed less.
  const change = ((1 + C.carRestitution) * closing) / (massA + massB);
  const [changeA, changeB] = [change * massB, change * massA];
  a.vx -= changeA * nx;
  a.vy -= changeA * ny;
  b.vx += changeB * nx;
  b.vy += changeB * ny;
  a.yawRate -= leverA * (aCos * ny - aSin * nx) * changeA * C.carSpin;
  b.yawRate += leverB * (bCos * ny - bSin * nx) * changeB * C.carSpin;
  return closing;
}

/** Keeps a car between the walls. `near` is its last progress. Returns the impact speed, 0 without contact. */
export function collideWalls(car: CarState, track: Track, near?: number, loss = 1): number {
  let impact = 0;
  for (const offset of C.circleOffsets) {
    const cos = Math.cos(car.heading);
    const sin = Math.sin(car.heading);
    const { sample, lateral } = locate(track, car.x + cos * offset, car.y + sin * offset, near);
    const side = lateral > 0 ? 1 : -1;
    const wall = side > 0 ? sample.wallRight : sample.wallLeft;
    const depth = Math.abs(lateral) + C.circleRadius - wall;
    if (depth <= 0) continue;

    // Normal pointing back towards the track
    const nx = side * sample.ty;
    const ny = -side * sample.tx;
    car.x += nx * depth;
    car.y += ny * depth;
    const lever = offset * (cos * ny - sin * nx);
    // Turning the body along the wall lets a car that pushes against it slide away.
    car.heading += (lever * depth) / (2 * REACH ** 2);

    const closing = -(car.vx * nx + car.vy * ny);
    if (closing <= 0) continue;
    const bounce = (1 + C.wallRestitution) * closing;
    car.vx += nx * bounce;
    car.vy += ny * bounce;
    const along = car.vx * sample.tx + car.vy * sample.ty;
    const lost = Math.sign(along) * Math.min(Math.abs(along), C.wallFriction * loss * closing);
    car.vx -= sample.tx * lost;
    car.vy -= sample.ty * lost;
    car.yawRate += lever * closing * C.wallSpin;
    impact = Math.max(impact, closing);
  }
  return impact;
}

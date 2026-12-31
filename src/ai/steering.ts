import { AI } from '../data/ai';
import { SURFACES } from '../data/surfaces';
import type { Tuning } from '../data/tuning';
import { fullLockYaw, type CarState } from '../sim/car';
import { clamp, wrapAngle } from '../sim/math';
import { sampleAt, type Track } from '../sim/track';

/** Distance ahead of the point to aim at. */
export function lookahead(speed: number): number {
  return AI.lookaheadBase + speed * AI.lookaheadTime;
}

/** Steering (-1..1) that leads the car to a lateral position on the track, `reach` ahead. */
export function steerTowards(
  track: Track,
  car: CarState,
  progress: number,
  reach: number,
  lateral: number,
  tuning: Tuning,
): number {
  const aim = sampleAt(track, progress + reach);
  const dx = aim.x - aim.ty * lateral - car.x;
  const dy = aim.y + aim.tx * lateral - car.y;
  const error = wrapAngle(Math.atan2(dy, dx) - car.heading);
  const speed = Math.hypot(car.vx, car.vy);
  const yaw = (2 * speed * Math.sin(clamp(error, -1.5, 1.5))) / Math.hypot(dx, dy);
  const available = fullLockYaw(Math.max(speed, 20), SURFACES[car.surface].grip, false, tuning);
  return clamp(yaw / available, -1, 1);
}

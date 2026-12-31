import type { Command } from '../src/sim/car';
import { clamp, wrapAngle } from '../src/sim/math';
import { locate, sampleAt } from '../src/sim/track';
import type { World } from '../src/sim/world';

/** Minimal centreline follower, used only to exercise physics and track in tests. */
export function autopilot(world: World, index = 0): Command {
  const { track, tuning } = world;
  const car = world.entrants[index]!.car;
  const speed = Math.hypot(car.vx, car.vy);
  const { progress } = locate(track, car.x, car.y);
  const target = sampleAt(track, progress + 45 + speed * 0.2);
  const error = wrapAngle(Math.atan2(target.y - car.y, target.x - car.x) - car.heading);

  let limit = Infinity;
  for (let d = 0; d < 320; d += track.spacing) {
    const curvature = Math.abs(sampleAt(track, progress + d).curvature);
    const corner = Math.sqrt((0.85 * tuning.lateralGrip) / Math.max(curvature, 1e-5));
    limit = Math.min(limit, Math.sqrt(corner ** 2 + 2 * 0.7 * tuning.braking * d));
  }
  return {
    throttle: speed < limit ? 1 : 0,
    brake: speed > limit + 8 ? 1 : 0,
    steer: clamp(error * 3.5, -1, 1),
    boost: false,
  };
}

import { AI } from '../data/ai';
import type { Assist } from '../data/difficulty';
import type { Tuning } from '../data/tuning';
import { SIM_DT } from '../data/world';
import { clamp, mod } from '../sim/math';
import type { Controller } from '../sim/race';
import type { Track } from '../sim/track';
import { speedProfile, type RacingLine } from './racingLine';
import { lookahead, steerTowards } from './steering';

/**
 * Wraps a human's controller with driving aids. They only change the command, within what the
 * driver could do alone: the physics of the car stays the same for everyone.
 */
export function withAssist(
  controller: Controller,
  assist: Assist,
  track: Track,
  line: RacingLine,
  tuning: Tuning,
): Controller {
  if (assist.steering === 0 && assist.braking === 0) return controller;
  // Beginners do not follow the ideal line: a weaker aid also leaves them less margin.
  const limits = speedProfile(line, tuning, 1.05 - 0.17 * assist.braking);

  /** How much the driver is steering, 0..1, fading after they let go. */
  let engaged = 0;

  return (race, me) => {
    const command = { ...controller(race, me) };
    // No jump starts for those who ask for help.
    if (race.phase === 'countdown') {
      engaged = 0;
      return { ...command, throttle: 0 };
    }
    const { car, position } = race.world.entrants[me]!;
    const speed = Math.hypot(car.vx, car.vy);
    const forward = Math.cos(car.heading) * position.sample.tx + Math.sin(car.heading) * position.sample.ty;
    // Going backwards or across the track on purpose: leave the driver alone.
    if (forward < 0.2 || speed < 40) return command;

    if (assist.steering > 0) {
      const edge = position.sample.halfWidth - AI.edgeMargin - 8;
      const lane = clamp(position.lateral, -edge, edge);
      const helped = steerTowards(track, car, position.progress, lookahead(speed), lane, tuning);
      // The aid completes what the driver is doing and never drives alone: it wakes up when they
      // steer the right way, and fades soon after they let go.
      const asked = Math.abs(command.steer);
      const rightWay = command.steer * helped > 0;
      engaged = Math.max(engaged - SIM_DT / AI.assistFade, rightWay ? Math.min(1, asked / AI.assistFullTouch) : 0);
      // The more the driver steers, the less the aid interferes.
      const weight = assist.steering * engaged;
      command.steer = clamp(command.steer * (1 - 0.35 * weight) + helped * weight * (1 - 0.6 * asked), -1, 1);
    }
    if (assist.braking > 0) {
      const ahead = mod(position.progress + speed * 0.05, track.length) / track.spacing;
      const excess = speed - (limits[Math.round(ahead) % limits.length] ?? Infinity);
      if (excess > 0) {
        command.throttle = Math.min(command.throttle, clamp(1 - excess / 20, 0, 1));
        command.brake = Math.max(command.brake, clamp((excess - 8) / 40, 0, 1) * assist.braking);
      }
    }
    return command;
  };
}

import { createRng } from '../core/rng';
import { AI } from '../data/ai';
import type { Difficulty } from '../data/difficulty';
import type { Personality } from '../data/drivers';
import { DRAFT } from '../data/race';
import { SIM_DT } from '../data/world';
import { SURFACES } from '../data/surfaces';
import { fullLockYaw, type Command } from '../sim/car';
import { approach, clamp, mod, wrapAngle, wrapDistance } from '../sim/math';
import type { Controller, Race } from '../sim/race';
import { sampleAt, type Track } from '../sim/track';
import { speedProfile, type RacingLine } from './racingLine';

interface AiOptions {
  track: Track;
  lines: readonly RacingLine[];
  difficulty: Difficulty;
  personality: Personality;
  seed: number;
}

type Mistake = { kind: 'late' | 'lift' | 'wide'; left: number; side: number };

/** Speed below which a racing car is considered blocked (u/s), and for how long (s). */
const BLOCKED_SPEED = 15;
const BLOCKED_TIME = 0.9;
const REVERSE_TIME = 0.9;

/** Creates an AI driver. It sees the race and returns a command, exactly like a human. */
export function createAiDriver(options: AiOptions): Controller {
  const { track, lines, difficulty, personality } = options;
  const rng = createRng(options.seed);
  const aggression = clamp(difficulty.aggression * (0.6 + 0.8 * personality.aggression), 0, 1);
  // Everyone has good and bad days: without them, the grid order would decide the race.
  // The best form reaches the quota of the level, never more.
  const badDay = rng();
  const quota = difficulty.cornerQuota * (1 - AI.formCorners * badDay);
  const cruise = 1 - AI.formStraights * badDay;
  const mistakeRate = (difficulty.mistakesPerLap * (1.6 - 1.2 * personality.consistency)) / AI.mistakeLapTime;
  const firstShift = (lines[0] as RacingLine).shift;
  const shiftStep = (lines[1] as RacingLine).shift - firstShift;

  let profiles: Float64Array[] | null = null;
  /** Time lost per lap on each lane, compared with the fastest (s). */
  let laneLoss: number[] = [];
  let shift: number | null = null;
  let targetShift = 0;
  let countdown = Math.floor(rng() * AI.decisionInterval);
  let mistake: Mistake | null = null;
  let blockedFor = 0;
  let reverseLeft = 0;
  /** Share of the race after which the next charge may be used. */
  const planBoost = (used: number, total: number): number =>
    (0.9 * (used + rng() * (1 - 0.6 * personality.boostEagerness))) / total;
  let nextBoostAt = planBoost(0, 3);

  const indexAt = (progress: number): number =>
    Math.round(mod(progress, track.length) / track.spacing) % track.samples.length;
  /** Reads a per-lane quantity at any lateral shift, between the two nearest lanes. */
  const blend = (values: readonly Float64Array[], progress: number, at: number): number => {
    const lane = clamp((at - firstShift) / shiftStep, 0, values.length - 1);
    const low = Math.min(Math.floor(lane), values.length - 2);
    const i = indexAt(progress);
    const a = (values[low] as Float64Array)[i] as number;
    const b = (values[low + 1] as Float64Array)[i] as number;
    return a + (b - a) * (lane - low);
  };
  const laterals = lines.map((l) => l.lateral);
  const lateralAt = (progress: number, at: number): number => blend(laterals, progress, at);

  const chooseLane = (race: Race, me: number, speed: number, current: number): number => {
    const { entrants } = race.world;
    const { progress, lateral } = entrants[me]!.position;
    const range = 70 + speed * 0.7;
    let best = current;
    let bestCost = Infinity;
    lines.forEach(({ shift: lane }, k) => {
      // Slower lanes cost the time they lose, less so for aggressive drivers.
      let cost = (laneLoss[k] ?? 0) * (2.4 - aggression) + Math.abs(lane - current) * 0.008;
      for (let i = 0; i < entrants.length; i++) {
        if (i === me) continue;
        const other = entrants[i]!;
        const gap = wrapDistance(other.position.progress - progress, track.length);
        if (gap < -AI.contactGap || gap > range) continue;
        const laneLateral = lateralAt(progress + Math.max(gap, 0), lane);
        const otherLateral = other.position.lateral;
        const beside = Math.abs(gap) < AI.contactGap;
        if (Math.abs(otherLateral - laneLateral) < AI.passClearance) {
          const closing = Math.max(0, speed - Math.hypot(other.car.vx, other.car.vy));
          cost += beside ? 5 : (1 - gap / range) * (0.3 + closing / 12) * (0.7 + aggression);
        } else if (beside && (otherLateral - lateral) * (otherLateral - laneLateral) < 0) {
          // The lane is free, but another car stands in between.
          cost += 6;
        }
      }
      if (cost < bestCost) {
        bestCost = cost;
        best = lane;
      }
    });
    return best;
  };

  /** Speed that avoids running into the car ahead on the same path. */
  const followLimit = (race: Race, me: number): number => {
    const { entrants } = race.world;
    const { progress, lateral } = entrants[me]!.position;
    let limit = Infinity;
    for (let i = 0; i < entrants.length; i++) {
      if (i === me) continue;
      const other = entrants[i]!;
      const gap = wrapDistance(other.position.progress - progress, track.length);
      if (gap <= 0 || gap > 220) continue;
      if (Math.abs(other.position.lateral - lateral) > 19) continue;
      const room = gap - AI.contactGap - 14 * (1 - aggression);
      limit = Math.min(limit, Math.hypot(other.car.vx, other.car.vy) + room * 3.5);
    }
    return Math.max(limit, 30);
  };

  const wantsBoost = (race: Race, me: number, progress: number, speed: number, limit: number): boolean => {
    const { car, lap } = race.world.entrants[me]!;
    if (car.boostCharges === 0 || car.boostLeft > 0 || speed < 150) return false;
    // Unskilled drivers just press the button now and then.
    if (rng() > difficulty.boostSkill) return rng() < 0.05 * SIM_DT;
    if (limit < speed + 25) return false;
    const attacking = hasTarget(race, me, progress);
    const clearTime = attacking ? AI.boostAttackTime : AI.boostClearTime;
    for (let t = 0.2; t <= clearTime; t += 0.2) {
      if (blend(profiles!, progress + speed * t, shift ?? 0) < speed + 40) return false;
    }
    // Charges are spread over the race. When its moment comes, each waits for a car to attack;
    // alone it is only spent later, so that none is left over.
    const raced = clamp(lap.distance / (race.laps * track.length), 0, 1);
    return raced > nextBoostAt + (attacking ? 0 : AI.boostSoloDelay);
  };

  /** Is there a car to overtake just ahead? */
  const hasTarget = (race: Race, me: number, progress: number): boolean =>
    race.world.entrants.some((other, i) => {
      if (i === me) return false;
      const gap = wrapDistance(other.position.progress - progress, track.length);
      return gap > 0 && gap < AI.boostAttackRange;
    });

  return (race, me): Command => {
    const { world } = race;
    const { car, position, lap } = world.entrants[me]!;
    if (!profiles) {
      profiles = lines.map((line) => speedProfile(line, world.tuning, quota));
      const times = lines.map((line, k) =>
        line.step.reduce((sum, step, i) => sum + step / Math.min(profiles![k]![i]!, world.tuning.topSpeed), 0),
      );
      laneLoss = times.map((time) => time - Math.min(...times));
    }
    const { progress, lateral } = position;
    const speed = Math.hypot(car.vx, car.vy);

    // Blocked against something: back off while turning the nose towards the track.
    const trackHeading = Math.atan2(position.sample.ty, position.sample.tx);
    const headingError = wrapAngle(trackHeading - car.heading);
    if (reverseLeft > 0) {
      reverseLeft -= SIM_DT;
      return { throttle: 0, brake: 1, steer: -Math.sign(headingError), boost: false };
    }
    blockedFor = speed < BLOCKED_SPEED && race.time > 2 ? blockedFor + SIM_DT : 0;
    if (blockedFor > BLOCKED_TIME) {
      blockedFor = 0;
      if (Math.abs(headingError) > 0.35) reverseLeft = REVERSE_TIME;
    }

    // From the grid, start on the lane that matches the actual position.
    shift ??= clamp(lateral - lateralAt(progress, 0), -66, 66);
    if (--countdown <= 0) {
      countdown = AI.decisionInterval;
      targetShift = chooseLane(race, me, speed, shift);
    }
    shift = approach(shift, targetShift, AI.laneChangeSpeed * SIM_DT * (0.7 + 0.6 * aggression));

    if (mistake) {
      mistake.left -= SIM_DT;
      if (mistake.left <= 0) mistake = null;
    } else if (rng() < mistakeRate * SIM_DT) {
      const kind = (['late', 'lift', 'wide'] as const)[Math.floor(rng() * 3)] ?? 'lift';
      mistake = { kind, left: 0.5 + 0.5 * rng(), side: rng() > 0.5 ? 1 : -1 };
    }

    // Steering: aim at a point ahead on the chosen path.
    const reach = AI.lookaheadBase + speed * AI.lookaheadTime;
    const aim = sampleAt(track, progress + reach);
    const drift = mistake?.kind === 'wide' ? 22 * mistake.side : 0;
    const aimLateral = clamp(lateralAt(progress + reach, shift) + drift, -aim.halfWidth, aim.halfWidth);
    const dx = aim.x - aim.ty * aimLateral - car.x;
    const dy = aim.y + aim.tx * aimLateral - car.y;
    const aimError = wrapAngle(Math.atan2(dy, dx) - car.heading);
    const yaw = (2 * speed * Math.sin(clamp(aimError, -1.5, 1.5))) / Math.hypot(dx, dy);
    const available = fullLockYaw(Math.max(speed, 20), SURFACES[car.surface].grip, false, world.tuning);
    const steer = clamp(yaw / available, -1, 1);

    // Pace: profile of the chosen path, adjusted by gap, mistakes and traffic.
    let pace = 1;
    const human = race.leadingHumanDistance();
    if (human !== null) {
      pace -= difficulty.rubberBand * clamp((lap.distance - human) / (track.length * 0.4), -1, 1);
    }
    if (mistake?.kind === 'late') pace *= 1.1;
    const planned = blend(profiles, progress + speed * 0.04, shift);
    // On the straights the limit is the engine: a slower pace is a share of what the car can do now.
    const { topSpeed, boostTopSpeed } = world.tuning;
    const reachable = topSpeed * (car.boostLeft > 0 ? boostTopSpeed : 1) * (1 + DRAFT.topSpeed * car.draft);
    const sought = cruise * Math.min(pace, 1);
    const straight = sought < 1 ? reachable * sought : Infinity;
    const limit = Math.min(planned * Math.min(pace, 1.1), straight, followLimit(race, me));
    const excess = speed - limit;
    let throttle = excess < 0 ? clamp(-excess / 8, 0.15, 1) : 0;
    if (mistake?.kind === 'lift') throttle *= 0.4;
    const brake = excess > 5 ? clamp((excess - 5) / 30, 0.1, 1) : 0;

    const boost = !mistake && wantsBoost(race, me, progress, speed, limit);
    if (boost) {
      const total = world.tuning.boostCharges;
      nextBoostAt = planBoost(total - car.boostCharges + 1, total);
    }
    return { throttle, brake, steer, boost };
  };
}

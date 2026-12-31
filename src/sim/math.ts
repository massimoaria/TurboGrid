export function clamp(value: number, min: number, max: number): number {
  return value < min ? min : value > max ? max : value;
}

/** Wraps an angle to [-π, π]. */
export function wrapAngle(angle: number): number {
  return Math.atan2(Math.sin(angle), Math.cos(angle));
}

/** Moves `value` towards `target` by at most `maxDelta`. */
export function approach(value: number, target: number, maxDelta: number): number {
  return value + clamp(target - value, -maxDelta, maxDelta);
}

export function mod(value: number, length: number): number {
  return ((value % length) + length) % length;
}

/** Signed shortest difference on a loop of the given length, in [-length/2, length/2). */
export function wrapDistance(value: number, length: number): number {
  return mod(value + length / 2, length) - length / 2;
}

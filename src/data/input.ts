/** Analogue controller response. */
export const GAMEPAD = {
  /** Stick travel ignored around the centre (0..1). */
  stickDeadzone: 0.12,
  /** Stick travel treated as full lock, for sticks that do not reach the end (0..1). */
  stickFull: 0.95,
  /** Above 1, finer control near the centre. */
  stickCurve: 1.4,
  triggerDeadzone: 0.05,
};

/** Longest frame time that is simulated. Beyond it (hidden tab, stall) the game slows down. */
const MAX_FRAME_SECONDS = 0.1;

/**
 * Turns irregular frame times into fixed simulation steps.
 * `advance` returns the interpolation factor between the last two states.
 */
export class FixedStepper {
  private accumulator = 0;

  constructor(
    private readonly dt: number,
    private readonly step: () => void,
  ) {}

  advance(frameSeconds: number): number {
    this.accumulator += Math.min(Math.max(frameSeconds, 0), MAX_FRAME_SECONDS);
    while (this.accumulator >= this.dt) {
      this.step();
      this.accumulator -= this.dt;
    }
    return this.accumulator / this.dt;
  }
}

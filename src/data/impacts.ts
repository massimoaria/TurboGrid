/**
 * Character of the crashes. A crash is a chain of blows: the first contact, a few bounces, then
 * many small failures of the bodywork. Each blow shakes the panels and the heavy frame below.
 */
export interface ImpactSpec {
  /** Level of the frame: short, low, without a clear pitch. */
  body: number;
  /** Level of the panels, and how long they ring at 500 Hz (s). */
  panels: number;
  ring: number;
  /** Range of the panel resonances (Hz). */
  panelRange: readonly [number, number];
  /** Level of the crumpling, failures per second at the start, and how fast they die out (s). */
  crunch: number;
  density: number;
  crunchTime: number;
  /** Overdrive: a loud crash saturates the ear. */
  drive: number;
}

export const IMPACTS = {
  /** Bodywork folding: the most balanced. */
  metal: { body: 0.6, panels: 1.2, ring: 0.16, panelRange: [260, 5200], crunch: 0.85, density: 260, crunchTime: 0.09, drive: 2.2 },
  /** Heavy and dull, like a road accident heard from inside. */
  heavy: { body: 1.1, panels: 0.9, ring: 0.11, panelRange: [170, 3000], crunch: 0.55, density: 170, crunchTime: 0.13, drive: 2.8 },
  /** Dry: carbon fibre that snaps and splinters. */
  carbon: { body: 0.45, panels: 0.4, ring: 0.045, panelRange: [500, 6500], crunch: 1.25, density: 420, crunchTime: 0.07, drive: 1.8 },
} as const satisfies Record<string, ImpactSpec>;

export type ImpactId = keyof typeof IMPACTS;
export const IMPACT_IDS = Object.keys(IMPACTS) as ImpactId[];

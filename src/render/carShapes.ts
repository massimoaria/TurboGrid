import type { Graphics } from 'pixi.js';
import type { CarId } from '../data/cars';
import { shade } from './scenery/draw';

/** Outline of each model, nose towards +x, within 40 × 18 u. Only the upper half: it is mirrored. */
interface Shape {
  /** Body outline from tail to nose: [x, half width]. */
  body: readonly (readonly [number, number])[];
  frontWing: { x: number; length: number; half: number; sweep: number };
  rearWing: { x: number; length: number; half: number };
  cockpit: number;
  /** Second detail in the accent colour. */
  stripe: 'line' | 'double' | 'arrow' | 'band' | 'fin';
}

const SHAPES: Record<CarId, Shape> = {
  // Long and thin, like an arrow
  falco: {
    body: [[-17, 2.2], [-9, 3.4], [-3, 4.4], [4, 3], [12, 1.6], [20, 0.6]],
    frontWing: { x: 13.5, length: 2.6, half: 7.6, sweep: 4 },
    rearWing: { x: -20, length: 3, half: 6.4 },
    cockpit: -1,
    stripe: 'line',
  },
  // Wedge, widest at the back
  vipera: {
    body: [[-17, 4.6], [-10, 6.4], [-2, 5.4], [6, 3.2], [13, 1.8], [18, 1.2]],
    frontWing: { x: 15.5, length: 3.2, half: 7.4, sweep: -2.5 },
    rearWing: { x: -20, length: 3.6, half: 8.4 },
    cockpit: 2,
    stripe: 'arrow',
  },
  // Large wings
  mantide: {
    body: [[-16, 2.8], [-9, 4], [-2, 5], [5, 3.4], [12, 2.2], [18, 1.8]],
    frontWing: { x: 14.6, length: 5.2, half: 9, sweep: 0 },
    rearWing: { x: -20.5, length: 6, half: 8.8 },
    cockpit: 0,
    stripe: 'double',
  },
  // Broad and square
  toro: {
    body: [[-17, 5], [-12, 7], [4, 7], [8, 4.4], [16, 3.4], [18, 3]],
    frontWing: { x: 15.5, length: 4.2, half: 8.8, sweep: 0 },
    rearWing: { x: -20, length: 4.4, half: 7.6 },
    cockpit: -2,
    stripe: 'band',
  },
  // Classic
  lince: {
    body: [[-16, 3], [-10, 3.4], [-6, 5.6], [2, 5.6], [6, 3], [18, 1.5]],
    frontWing: { x: 16, length: 3.6, half: 8.6, sweep: 0 },
    rearWing: { x: -20, length: 4.4, half: 7.6 },
    cockpit: 1,
    stripe: 'line',
  },
  // Drop shape with a tail fin
  cometa: {
    body: [[-19, 1.2], [-12, 2.8], [-4, 5], [4, 6.4], [10, 5], [17, 2.4]],
    frontWing: { x: 13, length: 3.4, half: 8.2, sweep: 3 },
    rearWing: { x: -18, length: 2.6, half: 5.4 },
    cockpit: 4,
    stripe: 'fin',
  },
};

const DARK = 0x24262c;

export function drawShell(g: Graphics, model: CarId, color: number, accent: number): void {
  const { body, frontWing: front, rearWing: rear, cockpit, stripe } = SHAPES[model];
  const outline = [...body.flatMap(([x, w]) => [x, -w]), ...[...body].reverse().flatMap(([x, w]) => [x, w])];
  // Suspension arms
  g.rect(9.6, -6, 1.6, 12).fill(DARK).rect(-12.8, -5.5, 1.6, 11).fill(DARK);
  // Wings; the front one may be swept
  g.poly([
    front.x, 0, front.x - front.sweep, -front.half, front.x + front.length - front.sweep, -front.half,
    front.x + front.length, 0, front.x + front.length - front.sweep, front.half, front.x - front.sweep, front.half,
  ]).fill(accent);
  g.roundRect(rear.x, -rear.half, rear.length, rear.half * 2, 1.2).fill(accent);
  // End plates and flap lines
  for (const side of [-1, 1]) g.rect(rear.x - 0.6, side * rear.half - 0.7, rear.length + 1.2, 1.4).fill(DARK);
  g.rect(rear.x + rear.length * 0.5, -rear.half + 1, 0.7, rear.half * 2 - 2).fill({ color: 0x000000, alpha: 0.35 });
  // Rounded body: darker at the edges, lighter along the spine
  g.poly(outline).fill(shade(color, -0.36));
  for (const [k, tone] of [[0.84, -0.08], [0.6, 0.08], [0.3, 0.26]] as const) {
    g.poly([...body.flatMap(([x, w]) => [x * 0.985, -w * k]), ...[...body].reverse().flatMap(([x, w]) => [x * 0.985, w * k])]).fill(shade(color, tone));
  }
  // Air intakes in the sidepods
  for (const side of [-1, 1]) g.ellipse(cockpit + 3.4, side * 3.7, 1.5, 0.9).fill({ color: 0x000000, alpha: 0.4 });

  const detail = { color: accent, alpha: 0.9 };
  if (stripe === 'line') g.poly([-16, -0.9, 18, -0.6, 18, 0.6, -16, 0.9]).fill(detail);
  if (stripe === 'double') for (const side of [-1, 1]) g.rect(-13, side * 2 - 0.6, 27, 1.2).fill(detail);
  if (stripe === 'arrow') g.poly([-15, -4.6, 12, 0, -15, 4.6, -11, 0]).fill(detail);
  if (stripe === 'band') g.rect(-10, -6.8, 3, 13.6).fill(detail).rect(4, -5.4, 2.4, 10.8).fill(detail);
  if (stripe === 'fin') g.poly([-19, -1, 0, -1.6, 0, 1.6, -19, 1]).fill(detail).poly([9, -5, 12, -4.2, 12, 4.2, 9, 5]).fill(detail);

  // Cockpit, helmet, halo
  g.ellipse(cockpit, 0, 5, 2.7).fill(DARK).circle(cockpit - 1, 0, 2.3).fill(0xffe14d).circle(cockpit - 1.5, -0.6, 0.9).fill(0xfff6c2).rect(cockpit + 0.2, -1.4, 0.9, 2.8).fill(0x22252c);
  g.ellipse(cockpit + 0.6, 0, 4.4, 2.9).stroke({ color: DARK, width: 0.8 });
}

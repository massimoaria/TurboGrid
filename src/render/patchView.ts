import { Container, Graphics } from 'pixi.js';
import { createRng } from '../core/rng';
import { PATCHES } from '../data/weather';
import type { Patch } from '../sim/patches';
import { pointAt, sampleAt, type Track } from '../sim/track';

/** Puddles and ice on the road, growing where the simulation says. */
export class PatchView {
  /** On the ground and on the bridge. */
  readonly levels = [new Container(), new Container()] as const;
  private readonly shapes: { patch: Patch; shape: Graphics }[];

  constructor(track: Track, patches: readonly Patch[]) {
    this.shapes = patches.map((patch, i) => {
      const shape = draw(patch, createRng(i + 1));
      const { x, y } = pointAt(track, patch.progress, patch.lateral);
      const { tx, ty, level } = sampleAt(track, patch.progress);
      shape.position.set(x, y);
      shape.rotation = Math.atan2(ty, tx);
      this.levels[level > 0 ? 1 : 0].addChild(shape);
      return { patch, shape };
    });
  }

  update(): void {
    for (const { patch, shape } of this.shapes) {
      shape.visible = patch.grown > 0;
      shape.scale.set(patch.grown);
    }
  }
}

/** Irregular outline filling about the area where the grip changes. */
function outline(size: number, rng: () => number, scale: number): number[] {
  const points = 14;
  return Array.from({ length: points }, (_, i) => {
    const angle = (i / points) * Math.PI * 2;
    const r = size * scale * (0.9 + 0.2 * rng());
    return [Math.cos(angle) * r * PATCHES.stretch, Math.sin(angle) * r];
  }).flat();
}

function draw({ surface, size }: Patch, rng: () => number): Graphics {
  const g = new Graphics();
  if (surface === 'puddle') {
    // Dark water with a light rim and the sky reflected in it
    g.poly(outline(size, rng, 1), true).fill({ color: 0x2f6f9f, alpha: 0.75 }).stroke({ color: 0xbfe6ff, width: 1.8, alpha: 0.85 });
    g.poly(outline(size, rng, 0.62), true).fill({ color: 0x6fb8e6, alpha: 0.5 });
    for (const [x, y, w] of [[-0.5, -0.35, 0.5], [0.15, 0.25, 0.6], [0.1, -0.1, 0.3]] as const) {
      g.moveTo(x * size, y * size).lineTo((x + w) * size, (y - 0.06) * size).stroke({ color: 0xffffff, width: 2, alpha: 0.7, cap: 'round' });
    }
    return g;
  }
  g.poly(outline(size, rng, 1), true).fill({ color: 0x9fe3fb, alpha: 0.9 }).stroke({ color: 0x2b86ad, width: 1.8, alpha: 0.9 });
  g.poly(outline(size, rng, 0.6), true).fill({ color: 0xe2f8ff, alpha: 0.7 });
  // Cracks, so that ice is not told by colour alone
  for (let i = 0; i < 4; i++) {
    const angle = i * 1.6 + rng();
    const [cos, sin] = [Math.cos(angle) * size * 1.15, Math.sin(angle) * size * 0.8];
    g.moveTo(0, 0).lineTo(cos * 0.5 + rng() * 5, sin * 0.5 - rng() * 5).lineTo(cos, sin).stroke({ color: 0x2b86ad, width: 1.4, alpha: 0.8 });
  }
  return g;
}

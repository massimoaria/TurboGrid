import type { Application } from 'pixi.js';

/**
 * Without WebGL, PixiJS 8.24 draws on a 2D canvas. There it remembers the last blend mode, but not that
 * `restore()` brings back the one before: after the first light, cars and HUD stay additive.
 * Here the mode is set every time.
 */
export function fixCanvasBlending({ renderer }: Application): void {
  if (!('canvasContext' in renderer)) return;
  const system = renderer.canvasContext;
  system.setBlendMode = (mode) => {
    system.activeContext.globalCompositeOperation = system.blendModes[mode] ?? 'source-over';
  };
}

import { Texture } from 'pixi.js';

/** Paints a small white picture, to be tinted by whoever uses it. Sprites sharing a few textures are drawn together. */
function paint(width: number, height: number, draw: (c: CanvasRenderingContext2D) => void): Texture {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext('2d');
  if (context) draw(context);
  return Texture.from(canvas);
}

function soft(size: number, stops: readonly (readonly [at: number, alpha: number])[]): Texture {
  return paint(size, size, (c) => {
    const g = c.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
    for (const [at, alpha] of stops) g.addColorStop(at, `rgba(255,255,255,${alpha})`);
    c.fillStyle = g;
    c.fillRect(0, 0, size, size);
  });
}

function build() {
  return {
    /** Smoke and dust. */
    puff: soft(64, [[0, 0.95], [0.45, 0.6], [1, 0]]),
    /** Lights: bright in the middle, long fall-off. */
    glow: soft(64, [[0, 1], [0.2, 0.55], [0.5, 0.16], [1, 0]]),
    cloud: paint(256, 160, (c) => {
      for (const [x, y, r] of [[80, 90, 60], [130, 65, 62], [180, 92, 56], [125, 105, 54]] as const) {
        const g = c.createRadialGradient(x, y, 0, x, y, r);
        g.addColorStop(0, 'rgba(255,255,255,.75)');
        g.addColorStop(1, 'rgba(255,255,255,0)');
        c.fillStyle = g;
        c.fillRect(0, 0, 256, 160);
      }
    }),
    dot: paint(16, 16, (c) => {
      c.fillStyle = '#fff';
      c.arc(8, 8, 7, 0, 7);
      c.fill();
    }),
    square: paint(8, 8, (c) => {
      c.fillStyle = '#fff';
      c.fillRect(0, 0, 8, 8);
    }),
    /** Beam opening towards +x. */
    beam: paint(128, 64, (c) => {
      for (let i = 0; i < 9; i++) {
        const half = 6 + i * 2.8;
        const g = c.createLinearGradient(0, 0, 128, 0);
        g.addColorStop(0, 'rgba(255,255,255,.16)');
        g.addColorStop(1, 'rgba(255,255,255,0)');
        c.fillStyle = g;
        c.beginPath();
        c.moveTo(0, 30);
        c.lineTo(128, 32 - half);
        c.lineTo(128, 32 + half);
        c.lineTo(0, 34);
        c.fill();
      }
    }),
    wave: paint(48, 12, (c) => {
      c.strokeStyle = '#fff';
      c.lineWidth = 3;
      c.lineCap = 'round';
      c.beginPath();
      c.moveTo(4, 8);
      c.quadraticCurveTo(14, 0, 24, 7);
      c.quadraticCurveTo(34, 0, 44, 8);
      c.stroke();
    }),
    ring: paint(64, 64, (c) => {
      c.strokeStyle = '#fff';
      c.lineWidth = 4;
      c.arc(32, 32, 28, 0, 7);
      c.stroke();
    }),
    flag: paint(40, 24, (c) => {
      c.fillStyle = '#fff';
      c.beginPath();
      c.moveTo(0, 2);
      c.bezierCurveTo(13, -3, 26, 7, 40, 2);
      c.lineTo(40, 20);
      c.bezierCurveTo(26, 25, 13, 15, 0, 20);
      c.fill();
    }),
    bird: paint(32, 16, (c) => {
      c.strokeStyle = '#fff';
      c.lineWidth = 3;
      c.lineCap = 'round';
      c.beginPath();
      c.moveTo(2, 4);
      c.quadraticCurveTo(11, 3, 16, 12);
      c.quadraticCurveTo(21, 3, 30, 4);
      c.stroke();
    }),
  };
}

let made: ReturnType<typeof build> | null = null;

/** Made at the first use, then shared by everything. */
export const textures = (): ReturnType<typeof build> => (made ??= build());

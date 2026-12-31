import type { TrackDef } from './types';

const W = 124;

export const SUN_OVAL: TrackDef = {
  id: 'sunOval',
  theme: 'desert',
  runoff: { left: 44, right: 22 },
  points: [
    { x: 960, y: 985, width: W },
    { x: 1310, y: 985, width: W },
    { x: 1610, y: 960, width: W },
    { x: 1790, y: 820, width: W },
    { x: 1826, y: 570, width: W },
    { x: 1760, y: 300, width: W },
    { x: 1575, y: 172, width: W },
    { x: 1280, y: 176, width: W },
    { x: 960, y: 338, width: W },
    { x: 640, y: 176, width: W },
    { x: 345, y: 172, width: W },
    { x: 160, y: 300, width: W },
    { x: 94, y: 570, width: W },
    { x: 130, y: 820, width: W },
    { x: 310, y: 960, width: W },
    { x: 610, y: 985, width: W },
  ],
};

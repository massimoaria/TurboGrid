import { fromCorners } from './shape';
import type { TrackDef } from './types';

/** Right angles between the houses, walls close to the asphalt. */
export const OLD_HARBOUR: TrackDef = {
  id: 'oldHarbour',
  theme: 'harbour',
  runoff: { left: 14, right: 14 },
  points: fromCorners(
    [
      [1100, 985, 0], [100, 985, 110], [100, 610, 110], [480, 610, 110], [480, 160, 110], [900, 160, 110],
      [900, 610, 110], [1310, 610, 110], [1310, 160, 110], [1820, 160, 120], [1820, 985, 120],
    ],
    116,
  ),
};

/** Fast bends one after the other. */
export const BLACK_FOREST: TrackDef = {
  id: 'blackForest',
  theme: 'forest',
  runoff: { left: 24, right: 24 },
  points: fromCorners(
    [
      [1190, 975, 0], [110, 975, 190], [110, 400, 200], [420, 170, 180], [740, 560, 190], [1050, 200, 185],
      [1390, 600, 165], [1590, 175, 150], [1812, 330, 130], [1812, 975, 180],
    ],
    120,
  ),
};

/** Chicanes between the lights of the city. */
export const NEON_CITY: TrackDef = {
  id: 'neonCity',
  theme: 'neon',
  runoff: { left: 16, right: 16 },
  points: fromCorners(
    [
      [1010, 985, 0], [1815, 985, 150], [1815, 680, 120], [1640, 500, 120], [1640, 162, 120], [1190, 162, 120],
      [1010, 350, 120], [760, 350, 120], [580, 162, 120], [105, 162, 130], [105, 580, 120], [430, 580, 120],
      [430, 985, 120],
    ],
    116,
  ),
};

/** Hairpins climbing the mountain. */
export const ALPINE_PASS: TrackDef = {
  id: 'alpinePass',
  theme: 'alpine',
  runoff: { left: 18, right: 18 },
  points: fromCorners(
    [
      [900, 985, 0], [1815, 985, 104], [1815, 777, 104], [1230, 777, 104], [1230, 569, 104], [1815, 569, 104],
      [1815, 361, 104], [1040, 361, 170], [820, 162, 170], [105, 162, 150], [105, 985, 150],
    ],
    112,
  ),
};

/** Showers leave part of the asphalt wet. */
export const LAGOON: TrackDef = {
  id: 'lagoon',
  theme: 'tropical',
  runoff: { left: 24, right: 24 },
  points: fromCorners(
    [
      [850, 172, 0], [1800, 172, 200], [1760, 650, 170], [1330, 560, 150], [1270, 975, 150], [810, 975, 150],
      [760, 540, 150], [420, 640, 130], [440, 975, 120], [112, 975, 120], [112, 172, 190],
    ],
    120,
  ),
  zones: [
    { surface: 'wet', area: 'road', from: 0.27, to: 0.33 },
    { surface: 'wet', area: 'roadLeft', from: 0.5, to: 0.56 },
    { surface: 'wet', area: 'road', from: 0.86, to: 0.92 },
  ],
};

/** The width changes all the time, and gravel waits beside the bends. */
export const VOLCANO: TrackDef = {
  id: 'volcano',
  theme: 'volcano',
  runoff: { left: 26, right: 26 },
  points: fromCorners(
    [
      [1150, 968, 0, 130], [520, 968, 200, 124], [130, 780, 150, 104], [240, 450, 150, 100], [125, 180, 105, 124],
      [600, 180, 150, 140], [700, 640, 160, 116], [1200, 660, 170, 100], [1260, 180, 140, 118], [1800, 180, 150, 146],
      [1680, 560, 170, 108], [1800, 968, 150, 116],
    ],
    124,
  ),
  zones: [{ surface: 'gravel', area: 'sides', from: 0, to: 1 }],
};

/** Figure of eight with a bridge, under the lights of the stadium. */
export const GRAND_FINALE: TrackDef = {
  id: 'grandFinale',
  theme: 'stadium',
  runoff: { left: 20, right: 20 },
  points: fromCorners(
    [
      [680, 980, 0], [785, 980, 150], [1145, 167, 150], [1810, 167, 140], [1660, 573, 170], [1810, 980, 140],
      [1155, 980, 150], [765, 167, 150], [110, 167, 140], [240, 573, 170], [110, 980, 106],
    ],
    120,
  ),
  bridge: { from: 0.53, to: 0.68 },
};

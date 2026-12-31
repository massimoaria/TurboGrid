import type { ThemeId } from '../data/tracks/types';
import { isDark, WEATHER, type WeatherId } from '../data/weather';
import { shade } from './scenery/draw';

/** Colours of a track. What stands around it is in `scenery/places.ts`. */
export interface Theme {
  ground: number;
  groundDark: number;
  groundLight: number;
  /** Raised by the wheels off the asphalt. */
  dust: number;
  /** Strip outside the walls. */
  apron: number;
  asphalt: number;
  racingLine: number;
  edge: number;
  curbA: number;
  curbB: number;
  wall: number;
  wallAlt: number;
  gravel: number;
  /** Night races: lamps along the track. */
  lamps?: readonly number[];
}

export const THEMES: Record<ThemeId, Theme> = {
  desert: {
    ground: 0xd9a566, dust: 0xe3b77c, apron: 0xcf9c60, groundDark: 0xc48f52, groundLight: 0xe8bb80, asphalt: 0x45464d, racingLine: 0x2c2d33,
    edge: 0xf4f1ea, curbA: 0xd8322a, curbB: 0xf6f3ec, wall: 0xefece4, wallAlt: 0x3d6fb0, gravel: 0xb98a55,
  },
  harbour: {
    ground: 0xb9b4a6, dust: 0xc9c1ad, apron: 0x9b968a, groundDark: 0xa39d8d, groundLight: 0xcbc6b8, asphalt: 0x4a4c55, racingLine: 0x30323a,
    edge: 0xf4f1ea, curbA: 0x1f6fb5, curbB: 0xf6f3ec, wall: 0xf2efe6, wallAlt: 0x1f6fb5, gravel: 0xa39d8d,
  },
  forest: {
    ground: 0x4f7d3c, dust: 0x9c8a5e, apron: 0x7d9a55, groundDark: 0x3d6a30, groundLight: 0x64934b, asphalt: 0x43464b, racingLine: 0x2b2d32,
    edge: 0xf1f1e6, curbA: 0xd8322a, curbB: 0xf6f3ec, wall: 0xdedccb, wallAlt: 0x6d4f34, gravel: 0x9c8a63,
  },
  neon: {
    ground: 0x1b1c2b, dust: 0x5a5f7a, apron: 0x30334a, groundDark: 0x141522, groundLight: 0x24263a, asphalt: 0x3a3c4a, racingLine: 0x282a36,
    edge: 0x7df3ff, curbA: 0xff3fa4, curbB: 0x2b2d3f, wall: 0x2fd6ff, wallAlt: 0xff3fa4, gravel: 0x24263a,
    lamps: [0x2fd6ff, 0xff3fa4],
  },
  alpine: {
    ground: 0xe6edf2, dust: 0xffffff, apron: 0xb9c6cf, groundDark: 0xcdd9e2, groundLight: 0xf8fbfd, asphalt: 0x4b5058, racingLine: 0x31353c,
    edge: 0xffd84d, curbA: 0xd8322a, curbB: 0xffffff, wall: 0xc2ccd4, wallAlt: 0xd8322a, gravel: 0xa9b3ba,
  },
  tropical: {
    ground: 0xeed9a2, dust: 0xf3deae, apron: 0xe0c890, groundDark: 0xdcc386, groundLight: 0xf8e9c0, asphalt: 0x4a4b50, racingLine: 0x303136,
    edge: 0xf9f6ea, curbA: 0x12a7a0, curbB: 0xf6f3ec, wall: 0xf6f3ec, wallAlt: 0xff7f50, gravel: 0xc9ad72,
  },
  volcano: {
    ground: 0x3b2d2c, dust: 0x8a6f63, apron: 0x5a4742, groundDark: 0x2b2020, groundLight: 0x4c3a37, asphalt: 0x56565c, racingLine: 0x3b3b41,
    edge: 0xf4d8c0, curbA: 0xff7a1a, curbB: 0x2b2020, wall: 0x8d7b74, wallAlt: 0xff5a1f, gravel: 0x6e5a4e,
  },
  stadium: {
    ground: 0x23402f, dust: 0x7d8a5e, apron: 0x3f4a48, groundDark: 0x1b3325, groundLight: 0x2c4e3a, asphalt: 0x41434c, racingLine: 0x2b2d35,
    edge: 0xffffff, curbA: 0xffc21a, curbB: 0x24262e, wall: 0xe8e8ee, wallAlt: 0x8a4de0, gravel: 0x5c5a4c,
    lamps: [0xfff3c4],
  },
};

/** The night tracks by day. */
const BY_DAY: Partial<Record<ThemeId, Partial<Theme>>> = {
  neon: {
    ground: 0x8d929c, dust: 0xb9bcc4, apron: 0x7b808b, groundDark: 0x7d828d, groundLight: 0xa3a8b1, asphalt: 0x474a54, racingLine: 0x2f313a,
    edge: 0xf4f6fa, curbB: 0xf2f3f7, gravel: 0x8a8f99,
  },
  stadium: {
    ground: 0x5a9a4c, dust: 0xa39a6b, apron: 0x7f9a72, groundDark: 0x4b863f, groundLight: 0x6fb05f, asphalt: 0x484a52, racingLine: 0x2f3138,
    curbB: 0xf6f3ec, gravel: 0xa3976f,
  },
};

/** What lies over the ground and everything on it, but not over the lights. */
export interface Veil {
  color: number;
  alpha: number;
}

/** Colours of a track in a given weather. Lamps are lit only when it is dark. */
export function themeFor(id: ThemeId, weather: WeatherId): Theme & { veil: Veil | null } {
  const { rain, snow } = WEATHER[weather];
  const dark = isDark(weather, id);
  const base = THEMES[id];
  const { lamps = [0xfff3c4], ...colors } = dark ? base : { ...base, ...BY_DAY[id] };
  const theme: Theme = { ...colors, ...(dark && { lamps }) };
  if (rain > 0) {
    theme.asphalt = shade(theme.asphalt, -0.3 * rain);
    theme.racingLine = shade(theme.racingLine, -0.3 * rain);
  }
  if (snow) {
    Object.assign(theme, { dust: 0xffffff, edge: 0xffd84d, asphalt: dark ? 0x626c7c : 0x8a95a3, racingLine: dark ? 0x3d4452 : 0x59626f });
    if (!dark) Object.assign(theme, { ground: 0xe6edf2, groundDark: 0xc6d3dd, groundLight: 0xf8fbfd, apron: 0xc3cfd8 });
  }
  return { ...theme, veil: veilFor(dark && !base.lamps, rain, snow, dark) };
}

function veilFor(nightfall: boolean, rain: number, snow: boolean, dark: boolean): Veil | null {
  if (nightfall) return { color: 0x070d2a, alpha: 0.6 };
  if (snow) return { color: dark ? 0xaebfe0 : 0xf2f7fb, alpha: dark ? 0.22 : 0.42 };
  if (rain > 0) return { color: 0x1c2938, alpha: dark ? 0.12 : 0.14 + 0.2 * rain };
  return null;
}

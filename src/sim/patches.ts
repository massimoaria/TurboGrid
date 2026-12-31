import { createRng } from '../core/rng';
import type { Surface } from '../data/surfaces';
import { PATCHES, WEATHER, type WeatherId } from '../data/weather';
import { SIM_DT } from '../data/world';
import { wrapDistance } from './math';
import { sampleAt, type Track } from './track';

/** A puddle or a sheet of ice that forms on the road during the race. */
export interface Patch {
  surface: Extract<Surface, 'puddle' | 'ice'>;
  progress: number;
  lateral: number;
  /** Half width once formed (u); it is longer than wide, by `PATCHES.stretch`. */
  size: number;
  /** Share of the race after which it starts to form. */
  at: number;
  /** 0 not there yet, 1 fully formed. */
  grown: number;
}

/** Decides at the start where and when they will form: same seed, same race. */
export function planPatches(track: Track, weather: WeatherId, seed: number): Patch[] {
  const { patches: kind } = WEATHER[weather];
  if (!kind) return [];
  const rng = createRng(seed ^ 0x3c6ef372);
  const planned: Patch[] = [];
  const count = Math.round((kind.perThousand * track.length) / 1000);
  for (let tries = 0; planned.length < count && tries < count * 30; tries++) {
    const progress = rng() * track.length;
    // Never side by side: there is always a way around.
    if (planned.some((p) => Math.abs(wrapDistance(p.progress - progress, track.length)) < PATCHES.spacing)) continue;
    const [min, max] = PATCHES.size;
    const size = min + (max - min) * rng();
    const reach = sampleAt(track, progress).halfWidth - size - PATCHES.margin;
    const [from, to] = PATCHES.window;
    planned.push({ surface: kind.surface, progress, lateral: (rng() * 2 - 1) * reach, size, at: from + ((to - from) * planned.length) / count, grown: 0 });
  }
  return planned;
}

/** `raced` is the share of the race done by the leader. */
export function growPatches(patches: readonly Patch[], raced: number): void {
  for (const patch of patches) if (raced >= patch.at) patch.grown = Math.min(1, patch.grown + SIM_DT / PATCHES.growth);
}

/** The patch under a point of the road, if any. */
export function patchAt(patches: readonly Patch[], track: Track, progress: number, lateral: number): Patch | null {
  for (const patch of patches) {
    if (patch.grown === 0) continue;
    const size = patch.size * patch.grown;
    const across = (lateral - patch.lateral) / size;
    if (Math.abs(across) >= 1) continue;
    const along = wrapDistance(progress - patch.progress, track.length) / (size * PATCHES.stretch);
    if (across * across + along * along < 1) return patch;
  }
  return null;
}

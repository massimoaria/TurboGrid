import { CAR_COUNT, GRID } from '../data/race';
import { CAR_LENGTH, CAR_WIDTH, HUD_HEIGHT, WALL_THICKNESS, WORLD_HEIGHT, WORLD_WIDTH } from '../data/world';
import { wrapDistance } from './math';
import { locate, pointAt, type Track, type TrackSample } from './track';

/** Checks that a track can be drawn and raced on. Returns the problems found, none if it is fine. */
export function validateTrack(track: Track): string[] {
  const { samples, spacing, length } = track;
  const problems = new Set<string>();
  const where = (s: TrackSample): string => `near (${s.x.toFixed(0)}, ${s.y.toFixed(0)})`;

  samples.forEach((s) => {
    for (const offset of [-s.wallLeft - WALL_THICKNESS, s.wallRight + WALL_THICKNESS]) {
      const [x, y] = [s.x - s.ty * offset, s.y + s.tx * offset];
      const room = Math.min(x, WORLD_WIDTH - x, y - HUD_HEIGHT, WORLD_HEIGHT - y);
      if (room < 0) problems.add(`outside the screen by ${(-room).toFixed(0)} ${where(s)}`);
    }
    const inner = (s.curvature > 0 ? s.wallRight : s.wallLeft) + WALL_THICKNESS;
    if (Math.abs(s.curvature) > 1 / inner) {
      problems.add(`bend too tight: radius ${(1 / Math.abs(s.curvature)).toFixed(0)} under ${inner.toFixed(0)} ${where(s)}`);
    }
  });

  // Stretches that are not next to each other must not touch, unless one passes over the other.
  const facing = (s: TrackSample, other: TrackSample): number =>
    ((other.y - s.y) * s.tx - (other.x - s.x) * s.ty > 0 ? s.wallRight : s.wallLeft) + WALL_THICKNESS;
  for (let i = 0; i < samples.length; i += 2) {
    for (let j = i + 2; j < samples.length; j += 2) {
      const [a, b] = [samples[i] as TrackSample, samples[j] as TrackSample];
      const needed = facing(a, b) + facing(b, a);
      if (a.level !== b.level || Math.abs(wrapDistance((j - i) * spacing, length)) < 1.6 * needed) continue;
      const missing = needed - Math.hypot(a.x - b.x, a.y - b.y);
      if (missing > 0) problems.add(`stretches overlap by ${missing.toFixed(0)} ${where(a)} and ${where(b)}`);
    }
  }

  for (let slot = 0; slot < CAR_COUNT; slot++) {
    const lateral = slot % 2 === 0 ? -GRID.lateral : GRID.lateral;
    const progress = -(GRID.firstSlot + slot * GRID.spacing);
    const { x, y } = pointAt(track, progress, lateral);
    const { sample } = locate(track, x, y);
    if (GRID.lateral + CAR_WIDTH / 2 > sample.halfWidth) problems.add(`grid slot ${slot + 1} is not on the asphalt`);
    if (Math.abs(sample.curvature) > 1 / 900) problems.add(`grid slot ${slot + 1} is in a bend`);
  }
  if (GRID.spacing * 2 < CAR_LENGTH || GRID.lateral * 2 < CAR_WIDTH) problems.add('grid slots overlap');
  return [...problems];
}

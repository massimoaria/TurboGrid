import { describe, expect, it } from 'vitest';
import { CAR_IDS, CARS, tuningFor } from '../src/data/cars';
import { DRIVERS } from '../src/data/drivers';
import { TRACKS } from '../src/data/tracks';
import { DEFAULT_TUNING as T } from '../src/data/tuning';
import { createCar } from '../src/sim/car';
import { collideCars } from '../src/sim/collisions';
import { buildTrack, locate, pointAt } from '../src/sim/track';
import { validateTrack } from '../src/sim/validateTrack';
import { World } from '../src/sim/world';

const byId = (id: string) => buildTrack(TRACKS.find((t) => t.id === id)!);

describe('tracks', () => {
  it('are eight, all different', () => {
    expect(new Set(TRACKS.map((t) => t.id)).size).toBe(8);
    expect(new Set(TRACKS.map((t) => t.theme)).size).toBe(8);
  });

  it.each(TRACKS.map((t) => [t.id, t] as const))('%s is valid', (_, def) => {
    expect(validateTrack(buildTrack(def))).toEqual([]);
  });

  it('are refused when they leave the screen or cross without a bridge', () => {
    const finale = TRACKS.find((t) => t.id === 'grandFinale')!;
    const flat = { ...finale, bridge: { from: 0, to: 0 } };
    expect(validateTrack(buildTrack(flat)).join()).toContain('overlap');
    const shifted = { ...finale, points: finale.points.map((p) => ({ ...p, x: p.x + 160 })) };
    expect(validateTrack(buildTrack(shifted)).join()).toContain('outside');
  });

  it('have wet and gravel zones where declared', () => {
    const lagoon = byId('lagoon');
    const at = (share: number, lateral: number, track = lagoon) => {
      const { x, y } = pointAt(track, share * track.length, lateral);
      return locate(track, x, y).surface;
    };
    expect(at(0.3, 20)).toBe('wet');
    expect([at(0.53, -20), at(0.53, 20)]).toEqual(['wet', 'asphalt']);
    expect(at(0.1, 0)).toBe('asphalt');
    const volcano = byId('volcano');
    expect(at(0.05, volcano.samples[30]!.halfWidth + 20, volcano)).toBe('gravel');
  });
});

describe('bridge', () => {
  const track = byId('grandFinale');
  // Where the two roads cross
  const deck = track.samples.map((s, i) => ({ s, i })).filter(({ s }) => s.level > 0);
  const [over, under] = deck
    .flatMap(({ s, i }) => track.samples.map((o, j) => ({ i, j, level: o.level, d: Math.hypot(o.x - s.x, o.y - s.y) })))
    .filter((c) => c.level === 0 && Math.abs(c.i - c.j) > 60 && Math.abs(c.i - c.j) < track.samples.length - 60)
    .sort((a, b) => a.d - b.d)
    .map((c) => [c.i, c.j] as const)[0]!;

  it('keeps each car on its own road', () => {
    const { x, y } = track.samples[over]!;
    expect(locate(track, x, y, over * track.spacing).sample.level).toBe(1);
    expect(locate(track, x, y, under * track.spacing).sample.level).toBe(0);
  });

  it('lets cars pass over each other without touching', () => {
    const contacts = (first: number, second: number): number => {
      const world = new World(track, T, 2);
      [first, second].forEach((sample, i) => {
        const { x, y, tx, ty } = track.samples[sample]!;
        const entrant = world.entrants[i]!;
        Object.assign(entrant.car, { x, y, heading: Math.atan2(ty, tx), vx: i === 0 ? tx * 200 : 0, vy: i === 0 ? ty * 200 : 0 });
        entrant.position = locate(track, x, y, sample * track.spacing);
      });
      world.step([]);
      return world.entrants[0]!.collisions;
    };
    expect(contacts(over, under)).toBe(0);
    expect(contacts(over, over + 3)).toBeGreaterThan(0);
  });
});

describe('cars', () => {
  it('have 30 points each and limited differences', () => {
    for (const id of CAR_IDS) {
      const { speed, acceleration, grip, brakes, toughness, trim } = CARS[id];
      expect(speed + acceleration + grip + brakes + toughness).toBe(30);
      expect(Math.abs(trim)).toBeLessThanOrEqual(0.02);
      const tuning = tuningFor(T, CARS[id]);
      expect(Math.abs(tuning.topSpeed / T.topSpeed - 1)).toBeLessThanOrEqual(0.08);
      for (const key of ['acceleration', 'lateralGrip', 'braking'] as const) {
        expect(Math.abs(tuning[key] / T[key] - 1)).toBeLessThanOrEqual(0.151);
      }
    }
    expect(DRIVERS).toHaveLength(12);
  });

  it('push lighter cars away', () => {
    const [toro, mantide] = [tuningFor(T, CARS.toro), tuningFor(T, CARS.mantide)];
    const a = createCar(0, 0, 0, toro);
    const b = createCar(30, 0, Math.PI, mantide);
    a.vx = 100;
    b.vx = -100;
    expect(collideCars(a, b, toro.mass, mantide.mass)).toBeGreaterThan(0);
    expect(Math.abs(a.vx - 100)).toBeLessThan(Math.abs(b.vx + 100));
  });
});

import { writeFileSync } from 'node:fs';
import { parseArgs } from 'node:util';
import { createField } from '../src/ai/field';
import { buildRacingLines } from '../src/ai/racingLine';
import { DIFFICULTIES, DIFFICULTY_IDS, type DifficultyId } from '../src/data/difficulty';
import { boostChargesFor, DEFAULT_LAPS } from '../src/data/race';
import { TRACKS } from '../src/data/tracks';
import { DEFAULT_TUNING } from '../src/data/tuning';
import { difficultyUnder, underWeather, WEATHER_IDS, type WeatherId } from '../src/data/weather';
import { planPatches } from '../src/sim/patches';
import { Race } from '../src/sim/race';
import { buildTrack } from '../src/sim/track';

const { values } = parseArgs({
  options: {
    track: { type: 'string', default: 'all' },
    difficulty: { type: 'string', default: 'pro' },
    races: { type: 'string', default: '20' },
    laps: { type: 'string', default: String(DEFAULT_LAPS) },
    weather: { type: 'string', default: 'sun' },
    seed: { type: 'string', default: '1' },
    out: { type: 'string', default: 'results.csv' },
  },
});

const tracks = TRACKS.filter((t) => values.track === 'all' || t.id === values.track);
const difficulties = DIFFICULTY_IDS.filter((d) => values.difficulty === 'all' || d === values.difficulty);
const weather = WEATHER_IDS.find((w) => w === values.weather);
if (tracks.length === 0 || difficulties.length === 0 || !weather) {
  console.error(`Tracks: all, ${TRACKS.map((t) => t.id).join(', ')}`);
  console.error(`Difficulties: all, ${DIFFICULTY_IDS.join(', ')}`);
  console.error(`Weather: ${WEATHER_IDS.join(', ')}`);
  process.exit(1);
}

const laps = Number(values.laps);
const tuning = { ...underWeather(DEFAULT_TUNING, weather as WeatherId), boostCharges: boostChargesFor(laps, DEFAULT_TUNING.boostCharges) };
const rows = ['race_id,seed,track,difficulty,driver,car,grid,finish,best_lap,total_time,collisions,resets,weather'];
let raceId = 0;
for (const def of tracks) {
  const track = buildTrack(def);
  const lines = buildRacingLines(track);
  for (const difficulty of difficulties) {
    const total = { laps: 0, best: 0, collisions: 0, resets: 0, finished: 0, retired: 0, spread: 0, gained: 0, cars: 0 };
    for (let r = 0; r < Number(values.races); r++) {
      // Different on each track, or the same grids would come back on all of them.
      const seed = Number(values.seed) + r + 1000 * TRACKS.indexOf(def);
      raceId++;
      const field = createField({ track, lines, difficulty: difficultyUnder(DIFFICULTIES[difficulty as DifficultyId], weather as WeatherId), seed, humans: [], laps });
      const race = new Race(track, tuning, field, laps, 0, planPatches(track, weather as WeatherId, seed));
      while (race.phase !== 'over') race.step();
      race.standings.forEach((car, place) => {
        const { lap, collisions, resets } = race.world.entrants[car]!;
        const time = race.finishTimes[car] ?? null;
        rows.push(
          [
            raceId, seed, track.id, difficulty, field[car]!.livery.code, field[car]!.model, car + 1, place + 1,
            lap.best?.toFixed(3) ?? '', time?.toFixed(3) ?? '', collisions, resets, weather,
          ].join(','),
        );
        total.cars++;
        if (race.world.entrants[car]!.out) total.retired++;
        total.best += lap.best ?? 0;
        total.collisions += collisions;
        total.resets += resets;
        total.gained += Math.abs(car - place);
        if (time !== null) {
          total.finished++;
          total.laps += time / race.laps;
        }
      });
      const times = race.finishTimes.filter((t) => t !== null);
      total.spread += Math.max(...times) - Math.min(...times);
    }
    const per = (x: number): string => (x / total.cars).toFixed(2);
    console.log(
      `${track.id} ${difficulty}: finished ${total.finished}/${total.cars}, retired ${total.retired}, avg lap ${(total.laps / total.finished).toFixed(2)}, ` +
        `best lap ${per(total.best)}, first-last ${(total.spread / Number(values.races)).toFixed(1)} s, places changed ${per(total.gained)}, ` +
        `collisions ${per(total.collisions)}, resets ${per(total.resets)} (per car)`,
    );
  }
}
writeFileSync(values.out, `${rows.join('\n')}\n`);
console.log(`${rows.length - 1} rows written to ${values.out}`);

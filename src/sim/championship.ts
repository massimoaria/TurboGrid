import { createRng } from '../core/rng';
import { CAR_IDS, CARS, type CarId, type CarSpec } from '../data/cars';
import { POINTS, PRIZES, UPGRADE_IDS, WORKSHOP, type UpgradeId } from '../data/championship';
import type { DifficultyId } from '../data/difficulty';
import { DRIVERS } from '../data/drivers';
import { CAR_COUNT } from '../data/race';
import { TRACKS } from '../data/tracks';
import { resolveWeather, type WeatherChoice, type WeatherId } from '../data/weather';
import { shuffle } from './math';

export interface HumanSetup {
  name: string;
  car: CarId;
  /** Index of `DRIVERS`. */
  color: number;
  aids: boolean;
}

export interface Competitor {
  /** Index of `DRIVERS`: who drives, or whose colour the player has. */
  driver: number;
  /** Set for the human players, P1 first. */
  human: HumanSetup | null;
  car: CarId;
  /** Season of an AI driver: 0 the best, 1 the worst. */
  talent: number;
  money: number;
  upgrades: Record<UpgradeId, number>;
  /** Boost charges bought for the next race. */
  extraBoost: number;
}

/** Everything there is to save. Points and standings are worked out from the results. */
export interface Championship {
  version: 1;
  seed: number;
  difficulty: DifficultyId;
  laps: number;
  workshop: boolean;
  weather: WeatherChoice;
  /** Humans first, then the AI. */
  competitors: Competitor[];
  /** For each race run, the competitors from first to last. */
  results: number[][];
}

export const ROUNDS = TRACKS.length;

export function createChampionship(
  options: Pick<Championship, 'seed' | 'difficulty' | 'laps' | 'workshop' | 'weather'>,
  humans: readonly HumanSetup[],
): Championship {
  const { seed, difficulty, laps, workshop, weather } = options;
  const rng = createRng(seed);
  const fresh = { money: 0, extraBoost: 0 };
  const free = DRIVERS.map((_, i) => i).filter((i) => humans.every((h) => h.color !== i));
  const drivers = shuffle(free, rng).slice(0, CAR_COUNT - humans.length);
  const models = shuffle(Array.from({ length: CAR_COUNT }, (_, i) => CAR_IDS[i % CAR_IDS.length] as CarId), rng);
  return {
    version: 1,
    seed,
    difficulty,
    laps,
    workshop,
    weather,
    competitors: [
      ...humans.map((human): Competitor => ({ ...fresh, driver: human.color, human: { ...human }, car: human.car, talent: 0, upgrades: noUpgrades() })),
      ...drivers.map((driver, i): Competitor => ({ ...fresh, driver, human: null, car: models[i] as CarId, talent: rng(), upgrades: noUpgrades() })),
    ],
    results: [],
  };
}

const noUpgrades = (): Record<UpgradeId, number> => ({ speed: 0, acceleration: 0, grip: 0, brakes: 0 });

export const isFinished = ({ results }: Championship): boolean => results.length >= ROUNDS;

/** Track of the next race; the last one when the championship is over. */
export function nextTrack({ results }: Pick<Championship, 'results'>): string {
  return (TRACKS[Math.min(results.length, ROUNDS - 1)] as (typeof TRACKS)[number]).id;
}

/** Weather of the next race. Drawn from the seed: loading a saved game does not change it. */
export function nextWeather({ weather, seed, results }: Pick<Championship, 'weather' | 'seed' | 'results'>): WeatherId {
  const round = Math.min(results.length, ROUNDS - 1);
  const rng = createRng((seed ^ 0x2545f491) + round * 7919);
  rng();
  return resolveWeather(weather, (TRACKS[round] as (typeof TRACKS)[number]).theme, rng());
}

export function pointsFor(place: number): number {
  return POINTS[place] ?? 0;
}

/** Points of a competitor after the first `rounds` races. */
export function pointsOf({ results }: Championship, competitor: number, rounds = results.length): number {
  return results.slice(0, rounds).reduce((sum, order) => sum + pointsFor(order.indexOf(competitor)), 0);
}

/** Competitors from first to last. Ties: more wins, then more second places and so on, then the last race. */
export function standings(championship: Championship, rounds = championship.results.length): number[] {
  const races = championship.results.slice(0, rounds);
  const places = championship.competitors.map((_, i) => races.map((order) => order.indexOf(i)));
  const count = (i: number, place: number): number => places[i]?.filter((p) => p === place).length ?? 0;
  return championship.competitors
    .map((_, i) => i)
    .sort((a, b) => {
      const points = pointsOf(championship, b, rounds) - pointsOf(championship, a, rounds);
      if (points !== 0) return points;
      for (let place = 0; place < CAR_COUNT; place++) {
        const more = count(b, place) - count(a, place);
        if (more !== 0) return more;
      }
      return (places[a]?.at(-1) ?? a) - (places[b]?.at(-1) ?? b) || a - b;
    });
}

/** Grid of the next race: drawn for the first one, then the leader starts last. */
export function gridOrder(championship: Championship): number[] {
  if (championship.results.length > 0) return standings(championship).reverse();
  return shuffle(championship.competitors.map((_, i) => i), createRng(championship.seed + 1));
}

/** Everything the next race needs to know about its grid. */
export function gridOf(championship: Championship): { driver: number; player: number | null; model: CarId; stats: CarSpec; talent: number }[] {
  return gridOrder(championship).map((i) => {
    const competitor = championship.competitors[i] as Competitor;
    const { driver, car, talent, human } = competitor;
    return { driver, player: human ? i : null, model: car, stats: specOf(competitor), talent };
  });
}

export function specOf({ car, upgrades, extraBoost }: Competitor): CarSpec {
  const spec: CarSpec = { ...CARS[car], extraBoost };
  for (const id of UPGRADE_IDS) spec[id] += WORKSHOP.pointsPerLevel * upgrades[id];
  return spec;
}

/** Records a race: order of arrival, prize money, spent boost charges, and the AI's shopping. */
export function recordRace(championship: Championship, order: readonly number[]): void {
  if (isFinished(championship)) return;
  championship.results.push([...order]);
  for (const competitor of championship.competitors) competitor.extraBoost = 0;
  if (!championship.workshop || isFinished(championship)) return;
  order.forEach((i, place) => {
    const competitor = championship.competitors[i];
    if (competitor) competitor.money += PRIZES[place] ?? 0;
  });
  championship.competitors.forEach((competitor, i) => {
    if (!competitor.human) shopForAi(competitor, createRng(championship.seed + 97 * championship.results.length + i));
  });
}

export type Purchase = UpgradeId | 'boost';

/** Price of the next level, or null if there is nothing more to buy. */
export function priceOf(competitor: Competitor, item: Purchase): number | null {
  if (item === 'boost') return competitor.extraBoost < WORKSHOP.maxBoost ? WORKSHOP.boostPrice : null;
  return WORKSHOP.prices[competitor.upgrades[item]] ?? null;
}

/** Returns false if it costs too much or there is nothing more to buy. */
export function buy(competitor: Competitor, item: Purchase): boolean {
  const price = priceOf(competitor, item);
  if (price === null || price > competitor.money) return false;
  competitor.money -= price;
  if (item === 'boost') competitor.extraBoost++;
  else competitor.upgrades[item]++;
  return true;
}

/** Gives back what was bought in this visit, at the same price. `before` is the state on arrival. */
export function giveBack(competitor: Competitor, item: Purchase, before: Competitor): boolean {
  if (item === 'boost') {
    if (competitor.extraBoost <= before.extraBoost) return false;
    competitor.extraBoost--;
    competitor.money += WORKSHOP.boostPrice;
    return true;
  }
  if (competitor.upgrades[item] <= before.upgrades[item]) return false;
  competitor.upgrades[item]--;
  competitor.money += WORKSHOP.prices[competitor.upgrades[item]] ?? 0;
  return true;
}

/** What the workshop changes on a car. */
export type Outfit = Pick<Competitor, 'upgrades' | 'extraBoost'>;

/** The competitor after buying all that is missing to get to `wanted`. Null if the money is not enough, or something had to be sold. */
export function outfit(before: Competitor, wanted: Outfit): Competitor | null {
  const after: Competitor = { ...before, upgrades: { ...before.upgrades } };
  const levelOf = ({ upgrades, extraBoost }: Outfit, item: Purchase): number => (item === 'boost' ? extraBoost : upgrades[item]);
  for (const item of [...UPGRADE_IDS, 'boost'] as const) {
    const goal = levelOf(wanted, item);
    while (levelOf(after, item) < goal) if (!buy(after, item)) return null;
    if (levelOf(after, item) !== goal) return null;
  }
  return after;
}

/** Measured with the simulator: the AI brakes too early to gain anything from better brakes. */
const AI_WISHES = UPGRADE_IDS.filter((id) => id !== 'brakes');

/** The AI improves what costs least, with some whims; now and then it prefers a boost, or saves. */
function shopForAi(competitor: Competitor, rng: () => number): void {
  const { boostEagerness } = (DRIVERS[competitor.driver] as (typeof DRIVERS)[number]).personality;
  if (rng() < 0.25 * boostEagerness) buy(competitor, 'boost');
  for (;;) {
    const wishes = AI_WISHES.map((id) => ({ id, price: priceOf(competitor, id), whim: rng() }))
      .flatMap(({ price, ...wish }) => (price === null ? [] : [{ ...wish, price }]))
      .sort((a, b) => a.price * (0.6 + a.whim) - b.price * (0.6 + b.whim));
    // Only the first wish: if it costs too much, the money is kept for the next time.
    if (!wishes[0] || !buy(competitor, wishes[0].id)) return;
  }
}

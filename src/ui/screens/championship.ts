import { Container, Graphics } from 'pixi.js';
import { createRng } from '../../core/rng';
import { DRIVERS, playerLivery, type Livery } from '../../data/drivers';
import { DEFAULT_TUNING } from '../../data/tuning';
import { WORLD_HEIGHT, WORLD_WIDTH } from '../../data/world';
import { t, type TextKey } from '../../i18n';
import { CarView } from '../../render/carView';
import { centred } from '../../render/overlays';
import { createText } from '../../render/text';
import { createCar } from '../../sim/car';
import { nextTrack, nextWeather, pointsFor, pointsOf, ROUNDS, standings, type Championship, type Competitor } from '../../sim/championship';
import type { Track } from '../../sim/track';
import { SLOTS, type SavedGame, type Saves, type SlotId } from '../../storage/saves';
import type { Settings } from '../../storage/settings';
import { COLOR, createPage, drawMap, MenuList, type MenuRow, type Screen } from './common';
import { raceRows } from './menus';

const CENTRE = WORLD_WIDTH / 2;
const PANEL = { color: COLOR.panel, alpha: 0.95 };

export function liveryOf({ driver, human }: Competitor, index: number): Livery {
  return human ? playerLivery(index, driver) : (DRIVERS[driver] as Livery);
}

export function nameOf({ driver, human }: Competitor, index: number): string {
  return human ? human.name || `P${index + 1}` : (DRIVERS[driver]?.name ?? '');
}

export function createChampionshipSetup(settings: Settings, go: { next: () => void; back: () => void }): Screen {
  const view = createPage(t('championshipSetup'));
  const list = new MenuList(
    [
      ...raceRows(settings, go.next),
      {
        label: t('workshopChoice'),
        value: () => t(settings.workshop ? 'on' : 'off'),
        change: () => (settings.workshop = !settings.workshop),
        confirm: go.next,
      },
      { label: t('next'), confirm: go.next },
    ],
    900,
  );
  list.view.position.set(CENTRE - 450, 190);
  view.addChild(list.view);
  (['championshipText1', 'championshipText2', 'championshipText3', 'championshipText4'] as const).forEach((key, i) =>
    view.addChild(centred(t(key), 680 + i * 48, 25, COLOR.muted)),
  );
  return {
    view,
    press: (_, action) => (action === 'back' ? go.back() : list.press(action)),
    update: () => list.update(),
  };
}

/** Standings with the points of the last race and the places won or lost. */
function createTable(championship: Championship, x: number, y: number): Container {
  const view = new Container();
  view.position.set(x, y);
  const { competitors, results } = championship;
  const last = results.at(-1);
  const before = standings(championship, Math.max(0, results.length - 1));
  const [width, row] = [1000, 60];
  view.addChild(
    new Graphics().roundRect(0, 0, width, 52 + row * competitors.length, 14).fill(PANEL),
    createText(t('lastRace'), 770, 18, 15, COLOR.muted),
    createText(t('points'), 890, 18, 15, COLOR.muted),
  );
  standings(championship).forEach((i, place) => {
    const competitor = competitors[i];
    if (!competitor) return;
    const top = 44 + place * row;
    const color = competitor.human ? COLOR.accent : COLOR.text;
    const { color: paint, number } = liveryOf(competitor, i);
    if (competitor.human) view.addChild(new Graphics().roundRect(10, top, width - 20, row - 6, 8).fill(0x3a3d49));
    // Before the first two races there is nothing to compare with.
    const moved = results.length > 1 ? before.indexOf(i) - place : 0;
    view.addChild(
      createText(String(place + 1), 30, top + 11, 27, color, '800'),
      createText(moved === 0 ? '' : moved > 0 ? `▲${moved}` : `▼${-moved}`, 78, top + 16, 18, moved > 0 ? COLOR.ready : 0xff8f80),
      new Graphics().roundRect(136, top + 14, 22, 26, 4).fill(paint).stroke({ color: 0xffffff, width: 1, alpha: 0.6 }),
      createText(`${number}  ${nameOf(competitor, i)}`, 176, top + 11, 27, color),
      createText(t(competitor.car), 560, top + 15, 21, COLOR.muted),
      createText(last ? `+${pointsFor(last.indexOf(i))}` : '', 772, top + 14, 23, COLOR.muted),
      createText(String(pointsOf(championship, i)), 892, top + 11, 27, color, '800'),
    );
  });
  return view;
}

/** Between two races, with other computers. */
export interface SharedPaddock {
  /** Everybody here can start. */
  settled: () => boolean;
  /** What the others are doing, if there is something to say. */
  note: () => string;
}

/** Between two races: standings, next track and what to do. */
export function createPaddock(
  championship: Championship,
  tracks: ReadonlyMap<string, Track>,
  go: { race: () => void; workshop: () => void; /** Only where the championship is kept. */ save: (() => void) | null; title: () => void },
  shared: SharedPaddock | null = null,
): Screen {
  const view = createPage(t('championshipSetup'));
  const round = championship.results.length;
  const next = nextTrack(championship);
  const rows: MenuRow[] = [
    ...(championship.workshop && round > 0 ? [{ label: t('workshop'), confirm: go.workshop }] : []),
    { label: t('nextRace'), confirm: go.race, ...(shared && { info: () => (shared.settled() ? t('lobbyReady') : '') }) },
    ...(go.save ? [{ label: t('saveGame'), confirm: go.save }] : []),
    { label: t(go.save ? 'toTitle' : 'leaveRoom'), confirm: go.title },
  ];
  const list = new MenuList(rows, 640, 66);
  list.view.position.set(1170, 668);
  const map = new Graphics();
  const track = tracks.get(next);
  if (track) drawMap(map, track, 0.3);
  map.position.set(1202, 252);
  const heading = createText(`${t('round')} ${round + 1} ${t('of')} ${ROUNDS}: ${t(next as TextKey)}`, 1490, 212, 32, COLOR.text, '800');
  const text = createText(t(`${next}Text` as TextKey), 1490, 592, 22, COLOR.muted);
  const forecast = createText(`${t('weather')}: ${t(nextWeather(championship))}`, 1490, 622, 24, COLOR.accent, '800');
  const note = createText(t('autoSaved'), 1490, 990, 18, COLOR.muted);
  for (const node of [heading, text, forecast, note]) node.anchor.set(0.5);
  view.addChild(
    createTable(championship, 110, 170),
    new Graphics().roundRect(1170, 170, 640, 474, 14).fill(PANEL),
    map,
    heading,
    text,
    forecast,
    note,
    list.view,
  );
  return {
    view,
    // Back does nothing: leaving a championship takes a clear choice.
    press: (_, action) => list.press(action),
    update: () => {
      list.update();
      if (!shared) return;
      const news = shared.note();
      note.text = news || t(go.save ? 'autoSaved' : 'roomSettled');
      note.style.fill = news ? COLOR.accent : COLOR.muted;
    },
  };
}

function describe({ championship, savedAt }: SavedGame, language: string): string {
  const names = championship.competitors.flatMap((c, i) => (c.human ? [nameOf(c, i)] : [])).join(', ');
  const date = new Date(savedAt).toLocaleString(language, { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
  return `${names}  ·  ${t('round')} ${championship.results.length + 1} ${t('of')} ${ROUNDS}  ·  ${t(championship.difficulty)}  ·  ${date}`;
}

const slotName = (slot: SlotId): string => (slot === 'auto' ? t('autoSlot') : `${t('slot')} ${slot}`);

export function createSaveScreen(saves: Saves, language: string, go: { save: (slot: SlotId) => boolean; back: () => void }): Screen {
  const view = createPage(t('saveGame'));
  const slots = SLOTS.filter((slot) => slot !== 'auto');
  const texts = slots.map((slot) => {
    const saved = saves.read(slot);
    return saved ? describe(saved, language) : t('slotEmpty');
  });
  const used = slots.map((slot) => saves.read(slot) !== null);
  /** Row waiting for a second press, before an older game is lost. */
  let asking: number | null = null;
  const list = new MenuList(
    [
      ...slots.map((slot, i): MenuRow => ({
        label: slotName(slot),
        info: () => (asking === i ? t('overwrite') : (texts[i] ?? '')),
        confirm: () => {
          if (used[i] && asking !== i) asking = i;
          else {
            asking = null;
            texts[i] = t(go.save(slot) ? 'saved' : 'saveFailed');
            // Pressing again now only repeats the same save.
            used[i] = false;
          }
        },
      })),
      { label: t('back'), confirm: go.back },
    ],
    1300,
  );
  list.view.position.set(CENTRE - 650, 300);
  view.addChild(list.view);
  return {
    view,
    press: (_, action) => {
      if (action !== 'confirm') asking = null;
      if (action === 'back') go.back();
      else list.press(action);
    },
    update: () => list.update(),
  };
}

export function createLoadScreen(saves: Saves, language: string, go: { load: (championship: Championship) => void; back: () => void }): Screen {
  const view = createPage(t('loadGame'));
  const rows = SLOTS.flatMap((slot): MenuRow[] => {
    const saved = saves.read(slot);
    return saved ? [{ label: slotName(slot), info: () => describe(saved, language), confirm: () => go.load(saved.championship) }] : [];
  });
  const list = new MenuList([...rows, { label: t('back'), confirm: go.back }], 1300);
  list.view.position.set(CENTRE - 650, 300);
  view.addChild(list.view);
  return {
    view,
    press: (_, action) => (action === 'back' ? go.back() : list.press(action)),
    update: () => list.update(),
  };
}

const PODIUM = [
  { x: CENTRE, height: 260, color: 0xffc93d },
  { x: CENTRE - 400, height: 210, color: 0xc4cad4 },
  { x: CENTRE + 400, height: 170, color: 0xd08a4e },
];

/** Prize-giving: the first three on the podium, everyone else below. */
export function createAwards(championship: Championship, done: () => void): Screen {
  const order = standings(championship);
  const winner = championship.competitors[order[0] ?? 0] as Competitor;
  const view = createPage('', t('finalHint'));
  const title = centred(`${t('champion')}: ${nameOf(winner, order[0] ?? 0).toUpperCase()}`, 120, 72, COLOR.accent);
  title.style.fontWeight = '900';
  view.addChild(title);
  const floor = 780;
  PODIUM.forEach(({ x, height, color }, place) => {
    const i = order[place] ?? 0;
    const competitor = championship.competitors[i] as Competitor;
    const car = new CarView(liveryOf(competitor, i), competitor.car, false);
    car.update(createCar(0, 0, 0, DEFAULT_TUNING), 0, 0, 0);
    car.view.scale.set(6);
    car.view.position.set(x, floor - height - 90);
    const step = createText(String(place + 1), x, floor - height / 2 - 18, 90, 0x15161b, '900');
    const name = createText(nameOf(competitor, i), x, floor - height - 205, 34, competitor.human ? COLOR.accent : COLOR.text, '800');
    const points = createText(`${pointsOf(championship, i)} ${t('points')}`, x, floor - 28, 22, 0x15161b, '700');
    for (const node of [step, name, points]) node.anchor.set(0.5);
    view.addChild(
      new Graphics().roundRect(x - 180, floor - height, 360, height, 10).fill(color),
      new Graphics().roundRect(x - 150, floor - height - 165, 300, 150, 14).fill({ color: 0x6b6f7d, alpha: 0.9 }),
      car.view,
      step,
      name,
      points,
    );
  });
  order.slice(3).forEach((i, k) => {
    const competitor = championship.competitors[i] as Competitor;
    const text = `${k + 4}.  ${nameOf(competitor, i)}   ${pointsOf(championship, i)}`;
    view.addChild(createText(text, 330 + Math.floor(k / 3) * 450, 830 + (k % 3) * 48, 26, competitor.human ? COLOR.accent : COLOR.muted));
  });

  const rng = createRng(championship.seed);
  const colors = DRIVERS.map((d) => d.color);
  const confetti = Array.from({ length: 140 }, (_, i) => {
    const piece = new Graphics().rect(-6, -4, 12, 8).fill(colors[i % colors.length] ?? 0xffffff);
    piece.position.set(rng() * WORLD_WIDTH, rng() * -WORLD_HEIGHT);
    view.addChild(piece);
    return { piece, fall: 2 + 2.5 * rng(), spin: 0.03 + 0.1 * rng(), sway: rng() * 6 };
  });
  let time = 0;
  return {
    view,
    press: (_, action) => void (action === 'confirm' && time > 60 && done()),
    update: () => {
      time++;
      for (const { piece, fall, spin, sway } of confetti) {
        piece.y += fall;
        piece.x += Math.sin(time * 0.03 + sway);
        piece.rotation += spin;
        if (piece.y > WORLD_HEIGHT + 10) piece.y = -10;
      }
    },
  };
}

import { Graphics } from 'pixi.js';
import { nextOf } from '../../core/lobby';
import { CAR_IDS } from '../../data/cars';
import { DIFFICULTY_IDS } from '../../data/difficulty';
import { playerLivery } from '../../data/drivers';
import { ENGINE_IDS } from '../../data/engines';
import { IMPACT_IDS } from '../../data/impacts';
import { LAP_CHOICES } from '../../data/race';
import { TRACKS } from '../../data/tracks';
import { WEATHER_CHOICES } from '../../data/weather';
import { DEFAULT_TUNING } from '../../data/tuning';
import { WORLD_WIDTH } from '../../data/world';
import { t, type TextKey } from '../../i18n';
import { CarView } from '../../render/carView';
import { centred } from '../../render/overlays';
import { createText, formatTime } from '../../render/text';
import { createCar } from '../../sim/car';
import type { Track } from '../../sim/track';
import type { LapRecord, Records } from '../../storage/records';
import { LANGUAGES, MAX_VOLUME, type Settings } from '../../storage/settings';
import { COLOR, createPage, drawMap, MenuList, type MenuRow, type Screen } from './common';

const CENTRE = WORLD_WIDTH / 2;
const LENGTH_TEXT: Record<number, TextKey> = { 5: 'raceShort', 10: 'raceMedium', 15: 'raceLong' };

const recordText = ({ name, car, difficulty }: LapRecord): string =>
  [name, t(car), t(difficulty)].filter(Boolean).join(', ');

export function createTitleScreen(go: { race: () => void; championship: () => void; load: (() => void) | null; network: () => void; records: () => void; options: () => void }): Screen {
  const view = createPage('', undefined, 0.6);
  const title = centred(t('title'), 260, 150, COLOR.accent);
  title.style.fontWeight = '900';
  title.style.fontStyle = 'italic';
  const list = new MenuList(
    [
      { label: t('singleRace'), confirm: go.race },
      { label: t('championship'), confirm: go.championship },
      ...(go.load ? [{ label: t('loadGame'), confirm: go.load }] : []),
      { label: t('network'), confirm: go.network },
      { label: t('records'), confirm: go.records },
      { label: t('options'), confirm: go.options },
    ],
    520,
    58,
  );
  list.view.position.set(CENTRE - 260, 565);
  // The six models lined up under the title
  const cars = CAR_IDS.map((model, i) => {
    const car = new CarView({ ...playerLivery(0, [10, 0, 1, 2, 5, 4][i] ?? i), accent: 0xffffff }, model, false);
    car.update(createCar(0, 0, 0, DEFAULT_TUNING), 0, 0, 0);
    car.view.scale.set(4.6);
    car.view.position.set(CENTRE + (i - 2.5) * 265, 445);
    return car.view;
  });
  view.addChild(title, ...cars, list.view);
  return {
    view,
    press: (_, action) => list.press(action),
    update: () => list.update(),
  };
}

/** Difficulty, length and weather: the same for single races and championships. */
export function raceRows(settings: Settings, confirm: () => void, weatherChanged: () => void = () => undefined): MenuRow[] {
  return [
    {
      label: t('difficulty'),
      value: () => t(settings.difficulty),
      // Levels do not wrap: after the hardest one there is nothing.
      change: (step) => {
        settings.difficulty = DIFFICULTY_IDS[DIFFICULTY_IDS.indexOf(settings.difficulty) + step] ?? settings.difficulty;
      },
      confirm,
    },
    {
      label: t('laps'),
      value: () => {
        const length = LENGTH_TEXT[settings.laps];
        return `${settings.laps}${length ? ` (${t(length)})` : ''}`;
      },
      change: (step) => (settings.laps = nextOf(LAP_CHOICES, settings.laps, step)),
      confirm,
    },
    {
      label: t('weather'),
      value: () => t(settings.weather),
      change: (step) => {
        settings.weather = nextOf(WEATHER_CHOICES, settings.weather, step);
        weatherChanged();
      },
      confirm,
    },
  ];
}

export function createSetupScreen(
  settings: Settings,
  tracks: ReadonlyMap<string, Track>,
  records: Records,
  go: { next: () => void; back: () => void; /** Track or weather. */ trackChanged: () => void },
): Screen {
  const view = createPage(t('raceSetup'), undefined, 0.68);
  const ids = TRACKS.map((track) => track.id);
  const list = new MenuList(
    [
      {
        label: t('track'),
        value: () => t(settings.track as TextKey),
        change: (step) => {
          settings.track = nextOf(ids, settings.track, step);
          go.trackChanged();
        },
        confirm: go.next,
      },
      ...raceRows(settings, go.next, go.trackChanged),
      { label: t('next'), confirm: go.next },
    ],
    720,
  );
  list.view.position.set(110, 290);
  const map = new Graphics();
  map.position.set(900, 200);
  const name = createText('', 1365, 790, 44, COLOR.text, '800');
  const text = createText('', 1365, 846, 26, COLOR.muted);
  const record = createText('', 1365, 896, 26, COLOR.accent);
  for (const node of [name, text, record]) node.anchor.set(0.5);
  view.addChild(new Graphics().roundRect(880, 170, 970, 770, 18).fill({ color: COLOR.panel, alpha: 0.95 }), map, name, text, record, list.view);
  let shown = '';
  return {
    view,
    press: (_, action) => (action === 'back' ? go.back() : list.press(action)),
    update: () => {
      list.update();
      if (shown === settings.track) return;
      shown = settings.track;
      const track = tracks.get(shown);
      if (track) drawMap(map, track, 0.485);
      name.text = `${ids.indexOf(shown) + 1}. ${t(shown as TextKey)}`;
      text.text = t(`${shown}Text` as TextKey);
      const best = records.get(shown);
      record.text = best ? `${t('record')}: ${formatTime(best.time)}  ${recordText(best)}` : `${t('record')}: -:--.--`;
    },
  };
}

export function createRecordsScreen(tracks: ReadonlyMap<string, Track>, records: Records, back: () => void): Screen {
  const view = createPage(t('records'));
  TRACKS.forEach(({ id }, i) => {
    const y = 175 + i * 100;
    const best = records.get(id);
    const map = new Graphics();
    const track = tracks.get(id);
    if (track) drawMap(map, track, 0.082);
    map.position.set(CENTRE - 555, y + 2);
    view.addChild(
      new Graphics().roundRect(CENTRE - 580, y, 1160, 90, 12).fill({ color: COLOR.panel, alpha: 0.95 }),
      map,
      createText(t(id as TextKey), CENTRE - 370, y + 29, 28),
      createText(formatTime(best?.time ?? null), CENTRE + 60, y + 26, 32, COLOR.accent, '800'),
      createText(best ? recordText(best) : '', CENTRE + 270, y + 31, 24, COLOR.muted),
    );
  });
  return { view, press: (_, action) => void ((action === 'back' || action === 'confirm') && back()) };
}

export function createOptionsScreen(
  settings: Settings,
  changed: { audio: () => void; engine: () => void; impact: () => void; keys: () => void; language: () => void },
  back: () => void,
): Screen {
  const view = createPage(t('options'));
  const volume = (key: 'music' | 'effects') => ({
    label: t(key),
    value: () => (settings[key] === 0 ? t('off') : `${'▮'.repeat(settings[key])}${'▯'.repeat(MAX_VOLUME - settings[key])}`),
    change: (step: number) => {
      settings[key] = Math.min(MAX_VOLUME, Math.max(0, settings[key] + step));
      changed.audio();
    },
  });
  const list = new MenuList(
    [
      volume('music'),
      volume('effects'),
      {
        label: t('engine'),
        value: () => t(settings.engine),
        change: (step) => {
          settings.engine = nextOf(ENGINE_IDS, settings.engine, step);
          changed.engine();
        },
      },
      {
        label: t('impacts'),
        value: () => t(settings.impact),
        change: (step) => {
          settings.impact = nextOf(IMPACT_IDS, settings.impact, step);
          changed.impact();
        },
        // Hear it again
        confirm: changed.impact,
      },
      {
        label: t('shake'),
        value: () => t(settings.shake ? 'on' : 'off'),
        change: () => (settings.shake = !settings.shake),
      },
      {
        label: t('detail'),
        value: () => t(settings.fullDetail ? 'detailFull' : 'detailLight'),
        change: () => (settings.fullDetail = !settings.fullDetail),
      },
      { label: t('keys'), info: () => t('keysInfo'), confirm: changed.keys },
      {
        label: t('language'),
        value: () => t('languageName'),
        change: (step) => {
          settings.language = nextOf(LANGUAGES, settings.language, step);
          changed.language();
        },
      },
      { label: t('back'), confirm: back },
    ],
    900,
  );
  list.view.position.set(CENTRE - 450, 180);
  view.addChild(list.view);
  return {
    view,
    press: (_, action) => (action === 'back' ? back() : list.press(action)),
    update: () => list.update(),
  };
}


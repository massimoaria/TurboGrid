import { Application, Container, Graphics } from 'pixi.js';
import { withAssist } from './ai/assist';
import { createField, type HumanEntry } from './ai/field';
import { buildRacingLines, type RacingLine } from './ai/racingLine';
import { AudioPlayer } from './audio/player';
import { isKeyboard, Lobby, nextOf, type DeviceId, type MenuAction } from './core/lobby';
import { FixedStepper } from './core/loop';
import { DIFFICULTIES } from './data/difficulty';
import { ENGINE_IDS } from './data/engines';
import { boostChargesFor, START } from './data/race';
import { TRACKS } from './data/tracks';
import { DEFAULT_TUNING, type Tuning } from './data/tuning';
import { difficultyUnder, resolveWeather, underWeather, type WeatherId } from './data/weather';
import { SIM_DT, WORLD_HEIGHT, WORLD_WIDTH } from './data/world';
import { setLanguage } from './i18n';
import { anyCommand, deviceCommand, onMenuKeys, padIndex, padMenuAction } from './input/controls';
import { Gamepads, type PadAction } from './input/gamepad';
import { Keyboard } from './input/keyboard';
import { Demo } from './render/demo';
import { RaceView } from './render/raceView';
import { createTrackView, type TrackView } from './render/trackView';
import type { Command } from './sim/car';
import { createChampionship, gridOf, gridOrder, isFinished, nextTrack, nextWeather, pointsFor, recordRace, type Championship } from './sim/championship';
import { planPatches } from './sim/patches';
import { Race, type RaceEvent } from './sim/race';
import { buildTrack, type Track } from './sim/track';
import { Records } from './storage/records';
import { Saves } from './storage/saves';
import { adoptPlayers, loadSettings, MAX_VOLUME, saveSettings, type PlayerSetup } from './storage/settings';
import { createAwards, createChampionshipSetup, createLoadScreen, createPaddock, createSaveScreen } from './ui/screens/championship';
import type { Screen } from './ui/screens/common';
import { createKeysScreen } from './ui/screens/keys';
import { createGarageScreen } from './ui/screens/garage';
import { createOptionsScreen, createRecordsScreen, createSetupScreen, createTitleScreen } from './ui/screens/menus';
import { createWorkshop } from './ui/screens/workshop';

/** Results and finish messages stay at least this long (s). */
const READING_TIME = 1.2;

async function start(): Promise<void> {
  const app = new Application();
  await app.init({
    resizeTo: window,
    background: 0x14100d,
    antialias: true,
    autoDensity: true,
    resolution: Math.min(2, window.devicePixelRatio || 1),
    preference: 'webgl',
  });
  document.body.append(app.canvas);

  const tuning: Tuning = { ...DEFAULT_TUNING };
  const settings = loadSettings(localStorage, window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  setLanguage(settings.language);
  const save = (): void => saveSettings(localStorage, settings);
  const records = new Records(localStorage);
  const saves = new Saves(localStorage);
  const audio = new AudioPlayer(settings, settings.engine, settings.impact);
  const lobby = new Lobby(settings);
  const tracks = new Map(TRACKS.map((def) => [def.id, buildTrack(def)]));
  const racingLines = new Map<string, RacingLine[]>();

  const scene = new Container();
  app.stage.addChild(scene);
  /** Covers a change of screen, then clears. */
  const curtain = new Graphics().rect(-WORLD_WIDTH, -WORLD_HEIGHT, WORLD_WIDTH * 3, WORLD_HEIGHT * 3).fill(0x0b0c10);
  app.stage.addChild(curtain);
  // The whole world is always visible: scale to fit, keeping 16:9.
  const fit = (shift = { x: 0, y: 0 }): void => {
    const { width, height } = app.screen;
    const scale = Math.min(width / WORLD_WIDTH, height / WORLD_HEIGHT);
    for (const node of [scene, curtain]) {
      node.scale.set(scale);
      node.position.set((width - WORLD_WIDTH * scale) / 2 + shift.x * scale, (height - WORLD_HEIGHT * scale) / 2 + shift.y * scale);
    }
  };
  app.renderer.on('resize', () => fit());
  fit();

  let paused = false;
  let current: { race: Race; view: RaceView } | null = null;
  let screen: Screen | null = null;
  /** The championship being played, or null for single races. */
  let championship: Championship | null = null;
  /** How long the results have been on screen (s). */
  let overFor = 0;
  let inGarage = false;
  /** The chosen track, drawn behind races and menus. */
  let scenery: { id: string; view: TrackView } | null = null;
  /** Luck of the next single race, for the weather by surprise: what the menus show is what will be raced. */
  let luck = Math.random();
  /** The race going on behind the main menus. */
  let demo: Demo | null = null;
  /** Player (from 0) whose controller went missing during the race. */
  let lost: number | null = null;

  const keyboard = new Keyboard(window);
  const gamepads = new Gamepads(() => navigator.getGamepads(), onPad, onPadLost);

  function showTrack(): TrackView {
    const id = championship ? nextTrack(championship) : settings.track;
    const track = tracks.get(id) as Track;
    const weather: WeatherId = championship ? nextWeather(championship) : resolveWeather(settings.weather, track.theme, luck);
    if (scenery?.id === id && scenery.view.weather === weather) return scenery.view;
    stopDemo();
    scenery?.view.destroy();
    const view = createTrackView(track, weather);
    scenery = { id, view };
    scene.addChildAt(view.ground, 0);
    return view;
  }

  const linesOf = (track: Track): RacingLine[] => {
    const lines = racingLines.get(track.id) ?? buildRacingLines(track);
    racingLines.set(track.id, lines);
    return lines;
  };
  function stopDemo(): void {
    demo?.destroy();
    demo = null;
  }
  /** Another track or weather: the surprise changes too. */
  const raceChanged = (): void => {
    luck = Math.random();
    startDemo();
  };
  function startDemo(): void {
    const view = showTrack();
    if (demo || !settings.fullDetail) return;
    const track = tracks.get(settings.track) as Track;
    demo = new Demo(track, linesOf(track), view, app.renderer, true);
    scene.addChildAt(demo.view, 1);
  }

  /** Screens are built when opened: they always show the current language and data. */
  function open(create: () => Screen, withDemo = false): void {
    current?.view.destroy();
    current = null;
    paused = false;
    lost = null;
    inGarage = false;
    screen?.view.destroy({ children: true });
    curtain.alpha = 1;
    if (withDemo) startDemo();
    else {
      stopDemo();
      showTrack();
    }
    screen = create();
    scene.addChild(screen.view);
  }
  const openTitle = (): void => {
    championship = null;
    open(() =>
      createTitleScreen({
        race: openSetup,
        championship: openChampionshipSetup,
        load: saves.isEmpty ? null : openLoad,
        records: openRecords,
        options: openOptions,
      }),
      true,
    );
  };
  const openRecords = (): void => open(() => createRecordsScreen(tracks, records, openTitle));
  const openSetup = (): void =>
    open(() => createSetupScreen(settings, tracks, records, { next: openGarage, back: openTitle, trackChanged: raceChanged }), true);
  const garage = (start: () => void, back: () => void): void => {
    open(() => createGarageScreen(lobby, settings, (index) => gamepads.name(index), { start, back }));
    inGarage = true;
  };
  const isPresent = (device: DeviceId): boolean => isKeyboard(device) || gamepads.isConnected(padIndex(device) ?? -1);
  const openGarage = (): void => {
    lobby.reopen();
    lobby.keepConnected(isPresent);
    garage(startRace, openSetup);
  };

  const openChampionshipSetup = (): void => {
    championship = null;
    open(() => createChampionshipSetup(settings, { next: openChampionshipGarage, back: openTitle }));
  };
  const openChampionshipGarage = (): void => {
    lobby.reopen();
    lobby.keepConnected(isPresent);
    garage(() => {
      const seed = Math.floor(Math.random() * 2 ** 31);
      championship = createChampionship({ ...settings, seed }, settings.players.slice(0, lobby.players.length));
      autosave();
      openPaddock();
    }, openChampionshipSetup);
  };
  const openLoad = (): void =>
    open(() =>
      createLoadScreen(saves, settings.language, {
        load: (saved) => {
          championship = saved;
          seatPlayers(openPaddock, openTitle);
        },
        back: openTitle,
      }),
    );
  /** The players of a running championship take their places again, from P1 on. */
  function seatPlayers(then: () => void, back: () => void): void {
    const humans = championship?.competitors.flatMap(({ human }) => human ?? []) ?? [];
    adoptPlayers(settings, humans);
    save();
    lobby.players.length = 0;
    lobby.reopen(humans.length);
    garage(then, back);
  }
  const autosave = (): void => {
    if (championship) saves.write('auto', championship, Date.now());
  };
  const openPaddock = (): void => {
    const running = championship;
    if (!running) return;
    open(() =>
      createPaddock(running, tracks, {
        race: () => {
          // Somebody's controller may have been switched off since the last race.
          if (lobby.players.every((p) => isPresent(p.device))) startRace();
          else seatPlayers(startRace, openPaddock);
        },
        workshop: () =>
          open(() =>
            createWorkshop(running, lobby, () => {
              autosave();
              openPaddock();
            }),
          ),
        save: () =>
          open(() =>
            createSaveScreen(saves, settings.language, {
              save: (slot) => saves.write(slot, running, Date.now()),
              back: openPaddock,
            }),
          ),
        title: openTitle,
      }),
    );
  };
  const openOptions = (): void =>
    open(() =>
      createOptionsScreen(
        settings,
        {
          audio: () => audio.setVolumes(settings),
          engine: () => audio.setEngine(settings.engine),
          impact: () => audio.setImpact(settings.impact),
          keys: () => open(() => createKeysScreen(settings.keys, save, openOptions)),
          language: () => {
            setLanguage(settings.language);
            openOptions();
          },
        },
        openTitle,
      ),
    );

  function startRace(): void {
    keyboard.releaseAll();
    current?.view.destroy();
    screen?.view.destroy({ children: true });
    screen = null;
    stopDemo();
    curtain.alpha = 1;
    const ground = showTrack();
    const { laps, difficulty: level } = championship ?? settings;
    const track = tracks.get(championship ? nextTrack(championship) : settings.track) as Track;
    const lines = linesOf(track);
    const idealLine = lines.find((line) => line.shift === 0) as RacingLine;
    const difficulty = DIFFICULTIES[level];
    tuning.boostCharges = boostChargesFor(laps, DEFAULT_TUNING.boostCharges);
    const alone = lobby.players.length === 1;
    const humans = lobby.players.map((player, slot): HumanEntry => {
      const { car, color, aids, name } = settings.players[slot] as PlayerSetup;
      const saved = championship?.competitors[slot]?.human;
      if (saved) saved.aids = aids;
      // Read from the player each time: a reconnected controller may have another number.
      const input = (): Command => (alone ? anyCommand(keyboard, gamepads, settings.keys) : deviceCommand(player.device, keyboard, gamepads, settings.keys));
      return { controller: aids ? withAssist(input, difficulty.assist, track, idealLine) : input, model: car, color, name };
    });
    // The race itself is deterministic; only these two choices are not.
    const seed = Math.floor(Math.random() * 2 ** 31);
    const extraHold = Math.random() * START.extraHold;
    const field = createField({ track, lines, difficulty: difficultyUnder(difficulty, ground.weather), laps, seed, humans, ...(championship && { grid: gridOf(championship) }) });
    const race = new Race(track, underWeather(tuning, ground.weather), field, laps, extraHold, planPatches(track, ground.weather, seed));
    current = { race, view: new RaceView(race, field, settings, app.renderer, ground, championship && pointsFor) };
    scene.addChild(current.view.view);
    overFor = 0;
    paused = false;
    lost = null;
  }

  function onRaceEvent(event: RaceEvent, { race, view }: { race: Race; view: RaceView }): void {
    audio.onEvent(event, race);
    view.onEvent(event);
    if (event.type === 'over' && championship) finishRound(championship, race);
    if (event.type !== 'lap' || !event.best) return;
    const slot = race.players.indexOf(event.car);
    const setup = settings.players[slot];
    if (!setup) return;
    const lap = { time: event.time, car: setup.car, difficulty: (championship ?? settings).difficulty, name: setup.name };
    if (records.submit(race.world.track.id, lap)) view.announceRecord(event.car);
  }

  /** The result counts, and is saved, as soon as the race is over: even if the window is closed now. */
  function finishRound(running: Championship, race: Race): void {
    // Grid places back to competitors
    const grid = gridOrder(running);
    recordRace(running, race.standings.map((car) => grid[car] ?? car));
    if (isFinished(running)) saves.clear('auto');
    else autosave();
  }

  function menuPress(device: DeviceId, action: MenuAction): void {
    if (current) {
      // Return in any case: the same press must not reach the screen that opens now.
      if (action === 'confirm') goOn();
      return;
    }
    if (!screen) return;
    audio.onMenu(action);
    screen.press(device, action);
    save();
  }

  /**
   * After the finish line: first to the results, then out of them. Returns false while somebody is racing.
   * Not at once: whoever was pressing boost at the finish must not skip anything.
   */
  function goOn(): boolean {
    if (!current || paused) return false;
    const { race } = current;
    if (race.phase === 'over') {
      if (overFor > READING_TIME) leave();
      return true;
    }
    if (race.waiting === null) return false;
    if (race.waiting > READING_TIME) race.conclude();
    return true;
  }

  function togglePause(): void {
    if (current) paused = !paused && current.race.phase !== 'over';
    if (!paused) lost = null;
  }

  /** With company, a race can be dropped only from the pause or at the end: not by a slip of the thumb. */
  const canLeave = (): boolean => current !== null && (paused || current.race.phase === 'over');
  const restart = (): void => {
    if (championship) return;
    if (canLeave() || (current && lobby.players.length === 1)) {
      luck = Math.random();
      startRace();
    }
  };
  const leave = (): void => {
    if (!canLeave()) return;
    if (!championship) {
      luck = Math.random();
      openSetup();
    } else if (isFinished(championship)) {
      const finished = championship;
      open(() => createAwards(finished, openTitle));
    } else openPaddock();
  };

  function onPad(index: number, action: PadAction): void {
    audio.unlock();
    const device: DeviceId = `pad${index}`;
    if (!current) {
      const meaning = padMenuAction(action);
      if (meaning) menuPress(device, meaning);
      return;
    }
    const missing = lost === null ? undefined : lobby.players[lost];
    if (missing && lobby.players.every((p) => p.device !== device || p === missing)) {
      // The first button only gives the car back to its player.
      missing.device = device;
      lost = null;
      return;
    }
    if (action === 'start' && !goOn()) togglePause();
    if (action === 'top') restart();
    if (action === 'back') leave();
    if (action === 'confirm') menuPress(device, 'confirm');
  }

  function onPadLost(index: number): void {
    const slot = lobby.players.findIndex((p) => p.device === `pad${index}`);
    if (slot < 0) return;
    if (!current) {
      // Elsewhere the places are fixed: they are checked before the next race.
      if (inGarage) lobby.keepConnected((device) => device !== `pad${index}`);
    } else if (current.race.phase !== 'over') {
      paused = true;
      lost = slot;
    }
  }

  keyboard.onType = (key) => {
    const taken = !current && lobby.type(key);
    if (taken) save();
    return taken;
  };
  keyboard.onCode = (code) => screen?.capture?.(code) ?? false;
  onMenuKeys(keyboard, menuPress);
  keyboard.onPress('KeyR', restart);
  keyboard.onPress('KeyQ', leave);
  keyboard.onPress('Escape', () => {
    if (current) {
      if (!goOn()) togglePause();
    }
    // In the garage Esc first takes back the choices of the players at the keyboard.
    else menuPress(lobby.players.findLast((p) => isKeyboard(p.device))?.device ?? 'wasd', 'back');
  });
  let musicBefore = settings.music || MAX_VOLUME;
  keyboard.onPress('KeyM', () => {
    if (settings.music > 0) musicBefore = settings.music;
    settings.music = settings.music > 0 ? 0 : musicBefore;
    save();
    audio.setVolumes(settings);
  });
  keyboard.onPress('KeyN', () => {
    settings.engine = nextOf(ENGINE_IDS, settings.engine);
    save();
    audio.setEngine(settings.engine);
  });
  document.addEventListener('visibilitychange', () => keyboard.releaseAll());
  openTitle();

  const stepper = new FixedStepper(SIM_DT, () => {
    if (!current) return;
    current.view.beforeStep();
    for (const event of current.race.step()) onRaceEvent(event, current);
  });
  let alpha = 1;
  app.ticker.add((ticker) => {
    const seconds = ticker.elapsedMS / 1000;
    gamepads.poll();
    if (current) {
      if (!paused) alpha = stepper.advance(seconds);
      if (current.race.phase === 'over') overFor += seconds;
      current.view.update(alpha, paused, seconds, lost === null ? null : lost + 1);
      fit(settings.shake && !paused ? current.view.shake : undefined);
    }
    demo?.update(seconds);
    if (scenery && !paused) scenery.view.update(seconds, settings.fullDetail, !settings.shake);
    screen?.update?.();
    curtain.alpha = Math.max(0, curtain.alpha - seconds / 0.3);
    curtain.visible = curtain.alpha > 0;
    audio.update(current?.race ?? null, paused, scenery?.view.weather ?? 'sun');
  });

  if (import.meta.env.DEV) {
    const { createTuningPanel } = await import('./ui/tuningPanel');
    const retune = (): void => {
      if (!current) return;
      Object.assign(current.race.world.tuning, underWeather(tuning, scenery?.view.weather ?? 'sun'));
      current.race.world.retune();
    };
    keyboard.onPress('KeyT', createTuningPanel(tuning, retune));
    // For inspection from the browser console.
    Object.assign(window, { turboGrid: { app, race: () => current?.race, audio, lobby, settings, saves, championship: () => championship } });
  }
}

void start();

import { Application, Container } from 'pixi.js';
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
import { SIM_DT, WORLD_HEIGHT, WORLD_WIDTH } from './data/world';
import { setLanguage } from './i18n';
import { anyCommand, deviceCommand, onMenuKeys, padIndex, padMenuAction } from './input/controls';
import { Gamepads, type PadAction } from './input/gamepad';
import { Keyboard } from './input/keyboard';
import { RaceView } from './render/raceView';
import { createTrackView, type TrackView } from './render/trackView';
import type { Command } from './sim/car';
import { Race, type RaceEvent } from './sim/race';
import { buildTrack, type Track } from './sim/track';
import { Records } from './storage/records';
import { loadSettings, MAX_VOLUME, saveSettings, type PlayerSetup } from './storage/settings';
import type { Screen } from './ui/screens/common';
import { createGarageScreen } from './ui/screens/garage';
import { createOptionsScreen, createRecordsScreen, createSetupScreen, createTitleScreen } from './ui/screens/menus';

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
  const settings = loadSettings(localStorage);
  setLanguage(settings.language);
  const save = (): void => saveSettings(localStorage, settings);
  const records = new Records(localStorage);
  const audio = new AudioPlayer(settings, settings.engine);
  const lobby = new Lobby(settings);
  const tracks = new Map(TRACKS.map((def) => [def.id, buildTrack(def)]));
  const racingLines = new Map<string, RacingLine[]>();

  const scene = new Container();
  app.stage.addChild(scene);
  // The whole world is always visible: scale to fit, keeping 16:9.
  const fit = (): void => {
    const { width, height } = app.screen;
    const scale = Math.min(width / WORLD_WIDTH, height / WORLD_HEIGHT);
    scene.scale.set(scale);
    scene.position.set((width - WORLD_WIDTH * scale) / 2, (height - WORLD_HEIGHT * scale) / 2);
  };
  app.renderer.on('resize', fit);
  fit();

  let paused = false;
  let current: { race: Race; view: RaceView } | null = null;
  let screen: Screen | null = null;
  /** The chosen track, drawn behind races and menus. */
  let scenery: { id: string; view: TrackView } | null = null;
  /** Player (from 0) whose controller went missing during the race. */
  let lost: number | null = null;

  const keyboard = new Keyboard(window);
  const gamepads = new Gamepads(() => navigator.getGamepads(), onPad, onPadLost);

  function showTrack(): TrackView {
    if (scenery?.id === settings.track) return scenery.view;
    scenery?.view.ground.destroy({ children: true });
    scenery?.view.bridge?.destroy({ children: true });
    const view = createTrackView(tracks.get(settings.track) as Track);
    scenery = { id: settings.track, view };
    scene.addChildAt(view.ground, 0);
    return view;
  }

  /** Screens are built when opened: they always show the current language and data. */
  function open(create: () => Screen): void {
    current?.view.destroy();
    current = null;
    paused = false;
    lost = null;
    screen?.view.destroy({ children: true });
    showTrack();
    screen = create();
    scene.addChild(screen.view);
  }
  const openTitle = (): void =>
    open(() => createTitleScreen({ race: openSetup, records: openRecords, options: openOptions }));
  const openRecords = (): void => open(() => createRecordsScreen(tracks, records, openTitle));
  const openSetup = (): void =>
    open(() => createSetupScreen(settings, tracks, records, { next: openGarage, back: openTitle, trackChanged: showTrack }));
  const openGarage = (): void => {
    lobby.reopen();
    lobby.keepConnected((device) => isKeyboard(device) || gamepads.isConnected(padIndex(device) ?? -1));
    open(() => createGarageScreen(lobby, settings, (index) => gamepads.name(index), { start: startRace, back: openSetup }));
  };
  const openOptions = (): void =>
    open(() =>
      createOptionsScreen(
        settings,
        {
          audio: () => audio.setVolumes(settings),
          engine: () => audio.setEngine(settings.engine),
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
    const { bridge } = showTrack();
    const track = tracks.get(settings.track) as Track;
    const lines = racingLines.get(track.id) ?? buildRacingLines(track);
    racingLines.set(track.id, lines);
    const idealLine = lines.find((line) => line.shift === 0) as RacingLine;
    const { laps } = settings;
    const difficulty = DIFFICULTIES[settings.difficulty];
    tuning.boostCharges = boostChargesFor(laps, DEFAULT_TUNING.boostCharges);
    const alone = lobby.players.length === 1;
    const humans = lobby.players.map((player, slot): HumanEntry => {
      const { car, color, aids, name } = settings.players[slot] as PlayerSetup;
      // Read from the player each time: a reconnected controller may have another number.
      const input = (): Command => (alone ? anyCommand(keyboard, gamepads) : deviceCommand(player.device, keyboard, gamepads));
      return { controller: aids ? withAssist(input, difficulty.assist, track, idealLine) : input, model: car, color, name };
    });
    // The race itself is deterministic; only these two choices are not.
    const seed = Math.floor(Math.random() * 2 ** 31);
    const extraHold = Math.random() * START.extraHold;
    const field = createField({ track, lines, difficulty, laps, seed, humans });
    const race = new Race(track, tuning, field, laps, extraHold);
    current = { race, view: new RaceView(race, field, settings, app.renderer, bridge) };
    scene.addChild(current.view.view);
    paused = false;
    lost = null;
  }

  function onRaceEvent(event: RaceEvent, { race, view }: { race: Race; view: RaceView }): void {
    audio.onEvent(event, race);
    if (event.type !== 'lap' || !event.best) return;
    const slot = race.players.indexOf(event.car);
    const setup = settings.players[slot];
    if (!setup) return;
    const lap = { time: event.time, car: setup.car, difficulty: settings.difficulty, name: setup.name };
    if (records.submit(settings.track, lap)) view.announceRecord(event.car);
  }

  function menuPress(device: DeviceId, action: MenuAction): void {
    screen?.press(device, action);
    save();
  }

  function togglePause(): void {
    if (current) paused = !paused && current.race.phase !== 'over';
    if (!paused) lost = null;
  }

  /** With company, a race can be dropped only from the pause or at the end: not by a slip of the thumb. */
  const canLeave = (): boolean => current !== null && (paused || current.race.phase === 'over');
  const restart = (): void => {
    if (canLeave() || (current && lobby.players.length === 1)) startRace();
  };
  const leave = (): void => {
    if (canLeave()) openSetup();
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
    if (action === 'start') togglePause();
    if (action === 'top') restart();
    if (action === 'back') leave();
  }

  function onPadLost(index: number): void {
    const slot = lobby.players.findIndex((p) => p.device === `pad${index}`);
    if (slot < 0) return;
    if (!current) lobby.keepConnected((device) => device !== `pad${index}`);
    else if (current.race.phase !== 'over') {
      paused = true;
      lost = slot;
    }
  }

  keyboard.onType = (key) => {
    const taken = !current && lobby.type(key);
    if (taken) save();
    return taken;
  };
  onMenuKeys(keyboard, menuPress);
  keyboard.onPress('KeyR', restart);
  keyboard.onPress('KeyQ', leave);
  keyboard.onPress('Escape', () => {
    if (current) togglePause();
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
      current.view.update(alpha, paused, seconds, lost === null ? null : lost + 1);
    }
    screen?.update?.();
    audio.update(current?.race ?? null, paused);
  });

  if (import.meta.env.DEV) {
    const { createTuningPanel } = await import('./ui/tuningPanel');
    keyboard.onPress('KeyT', createTuningPanel(tuning, () => current?.race.world.retune()));
    // For inspection from the browser console.
    Object.assign(window, { turboGrid: { app, race: () => current?.race, audio, lobby, settings } });
  }
}

void start();

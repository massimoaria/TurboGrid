import { Application, Container } from 'pixi.js';
import { withAssist } from './ai/assist';
import { createField } from './ai/field';
import { buildRacingLines, type RacingLine } from './ai/racingLine';
import { AudioPlayer } from './audio/player';
import { FixedStepper } from './core/loop';
import { isKeyboard, Lobby, nextOf, type DeviceId, type MenuAction } from './core/lobby';
import { AUDIO_MODES } from './data/audio';
import { DIFFICULTIES, DIFFICULTY_IDS } from './data/difficulty';
import { ENGINE_IDS } from './data/engines';
import { boostChargesFor, START } from './data/race';
import { SUN_OVAL } from './data/tracks/sunOval';
import { DEFAULT_TUNING, type Tuning } from './data/tuning';
import { SIM_DT, WORLD_HEIGHT, WORLD_WIDTH } from './data/world';
import { anyCommand, deviceCommand, onMenuKeys, padIndex, padMenuAction } from './input/controls';
import { Gamepads, type PadAction } from './input/gamepad';
import { Keyboard } from './input/keyboard';
import { LobbyView } from './render/lobbyView';
import { RaceView } from './render/raceView';
import { createTrackView } from './render/trackView';
import type { Command } from './sim/car';
import { Race, type Controller } from './sim/race';
import { buildTrack } from './sim/track';
import { loadSettings, saveSettings } from './storage/settings';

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
  const track = buildTrack(SUN_OVAL);
  const lines = buildRacingLines(track);
  const scene = new Container();
  scene.addChild(createTrackView(track));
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

  const settings = loadSettings(localStorage);
  const save = (): void => saveSettings(localStorage, settings);
  const audio = new AudioPlayer(settings.audio, settings.engine);
  const idealLine = lines.find((line) => line.shift === 0) as RacingLine;
  const lobby = new Lobby(settings);

  let paused = false;
  let current: { race: Race; view: RaceView } | null = null;
  /** Player (from 0) whose controller went missing during the race. */
  let lost: number | null = null;

  const keyboard = new Keyboard(window);
  const gamepads = new Gamepads(() => navigator.getGamepads(), onPad, onPadLost);
  const lobbyView = new LobbyView(lobby, settings, (index) => gamepads.name(index));
  scene.addChild(lobbyView.view);

  function startRace(): void {
    keyboard.releaseAll();
    current?.view.destroy();
    const { laps } = settings;
    const difficulty = DIFFICULTIES[settings.difficulty];
    tuning.boostCharges = boostChargesFor(laps, DEFAULT_TUNING.boostCharges);
    const alone = lobby.players.length === 1;
    const humans = lobby.players.map((player, slot): Controller => {
      // Read from the player each time: a reconnected controller may have another number.
      const input = (): Command => (alone ? anyCommand(keyboard, gamepads) : deviceCommand(player.device, keyboard, gamepads));
      return settings.aids[slot] ? withAssist(input, difficulty.assist, track, idealLine, tuning) : input;
    });
    // The race itself is deterministic; only these two choices are not.
    const seed = Math.floor(Math.random() * 2 ** 31);
    const extraHold = Math.random() * START.extraHold;
    const field = createField({ track, lines, difficulty, laps, seed, humans });
    const race = new Race(track, tuning, field, laps, extraHold);
    current = { race, view: new RaceView(race, field, settings, app.renderer) };
    scene.addChild(current.view.view);
    lobbyView.view.visible = false;
    paused = false;
    lost = null;
  }

  function openLobby(): void {
    current?.view.destroy();
    current = null;
    lobby.reopen();
    lobby.keepConnected((device) => gamepads.isConnected(padIndex(device) ?? -1) || isKeyboard(device));
    lobbyView.view.visible = true;
    paused = false;
    lost = null;
  }

  function lobbyPress(device: DeviceId, action: MenuAction): void {
    if (current) return;
    const go = lobby.press(device, action);
    save();
    if (go) startRace();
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
    if (canLeave()) openLobby();
  };

  function onPad(index: number, action: PadAction): void {
    audio.unlock();
    const device: DeviceId = `pad${index}`;
    if (!current) {
      lobbyPress(device, padMenuAction(action));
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

  onMenuKeys(keyboard, lobbyPress);
  keyboard.onPress('KeyR', restart);
  keyboard.onPress('KeyQ', leave);
  keyboard.onPress('Escape', () => {
    if (current) togglePause();
    else lobby.keyboardBack();
  });
  keyboard.onPress('KeyL', () => lobbyPress('wasd', 'laps'));
  DIFFICULTY_IDS.forEach((id, i) => {
    keyboard.onPress(`Digit${i + 1}`, () => {
      if (current) return;
      settings.difficulty = id;
      save();
    });
  });
  keyboard.onPress('KeyM', () => {
    settings.audio = nextOf(AUDIO_MODES, settings.audio);
    save();
    audio.setMode(settings.audio);
  });
  keyboard.onPress('KeyN', () => {
    settings.engine = nextOf(ENGINE_IDS, settings.engine);
    save();
    audio.setEngine(settings.engine);
  });
  document.addEventListener('visibilitychange', () => keyboard.releaseAll());

  const stepper = new FixedStepper(SIM_DT, () => {
    if (!current) return;
    current.view.beforeStep();
    for (const event of current.race.step()) audio.onEvent(event, current.race);
  });
  let alpha = 1;
  app.ticker.add((ticker) => {
    const seconds = ticker.elapsedMS / 1000;
    gamepads.poll();
    if (current) {
      if (!paused) alpha = stepper.advance(seconds);
      current.view.update(alpha, paused, seconds, lost === null ? null : lost + 1);
    } else {
      lobbyView.update();
    }
    audio.update(current?.race ?? null, paused);
  });

  if (import.meta.env.DEV) {
    const { createTuningPanel } = await import('./ui/tuningPanel');
    keyboard.onPress('KeyT', createTuningPanel(tuning));
    // For inspection from the browser console.
    Object.assign(window, { turboGrid: { app, race: () => current?.race, audio, lobby } });
  }
}

void start();

import { Application, Container } from 'pixi.js';
import { withAssist } from './ai/assist';
import { createField } from './ai/field';
import { buildRacingLines, type RacingLine } from './ai/racingLine';
import { AudioPlayer } from './audio/player';
import { FixedStepper } from './core/loop';
import { AUDIO_MODES } from './data/audio';
import { DIFFICULTIES, DIFFICULTY_IDS } from './data/difficulty';
import { ENGINE_IDS } from './data/engines';
import { boostChargesFor, LAP_CHOICES } from './data/race';
import { SUN_OVAL } from './data/tracks/sunOval';
import { DEFAULT_TUNING, type Tuning } from './data/tuning';
import { SIM_DT, WORLD_HEIGHT, WORLD_WIDTH } from './data/world';
import { combine, GamepadInput } from './input/gamepad';
import { Keyboard, SINGLE_PLAYER_KEYS } from './input/keyboard';
import type { HelpStatus } from './render/overlays';
import { RaceView } from './render/raceView';
import { createTrackView } from './render/trackView';
import type { Command } from './sim/car';
import { Race } from './sim/race';
import { buildTrack } from './sim/track';
import { loadSettings, saveSettings } from './storage/settings';

function nextOf<T>(choices: readonly T[], current: T): T {
  return choices[(choices.indexOf(current) + 1) % choices.length] as T;
}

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

  let paused = false;
  const keyboard = new Keyboard(window);
  const gamepad = new GamepadInput(
    () => navigator.getGamepads(),
    () => (paused = true),
  );

  const settings = loadSettings(localStorage);
  const audio = new AudioPlayer(settings.audio, settings.engine);
  const idealLine = lines.find((line) => line.shift === 0) as RacingLine;

  const helpStatus = (): HelpStatus => {
    const { steering, braking } = DIFFICULTIES[settings.difficulty].assist;
    const offered = steering > 0 || braking > 0;
    return { ...settings, aids: !offered ? 'none' : settings.aids ? 'on' : 'off' };
  };
  const createRace = (): { race: Race; view: RaceView; player: number } => {
    const { laps } = settings;
    const difficulty = DIFFICULTIES[settings.difficulty];
    tuning.boostCharges = boostChargesFor(laps, DEFAULT_TUNING.boostCharges);
    const input = (): Command => combine(keyboard.command(SINGLE_PLAYER_KEYS), gamepad.command);
    const human = settings.aids ? withAssist(input, difficulty.assist, track, idealLine, tuning) : input;
    const field = createField({
      track,
      lines,
      difficulty,
      laps,
      // The race itself is deterministic; only the choice of the seed is not.
      seed: Math.floor(Math.random() * 2 ** 31),
      humans: [human],
    });
    const race = new Race(track, tuning, field, laps);
    const player = field.findIndex((entry) => entry.human);
    return { race, player, view: new RaceView(race, field, player, helpStatus, app.renderer) };
  };
  let current = createRace();
  scene.addChild(current.view.view);

  const restart = (): void => {
    keyboard.releaseAll();
    current.view.destroy();
    current = createRace();
    scene.addChild(current.view.view);
    paused = false;
  };
  const togglePause = (): void => {
    paused = !paused && current.race.phase !== 'over';
  };
  /** Changes that need a new race. Ignored while racing, so a wrong key does not throw it away. */
  const configure = (change: () => void): void => {
    if (current.race.phase === 'racing' && !paused) return;
    change();
    saveSettings(localStorage, settings);
    restart();
  };
  keyboard.onPress('KeyR', restart);
  keyboard.onPress('Escape', togglePause);
  gamepad.onPress('top', restart);
  gamepad.onPress('start', togglePause);
  DIFFICULTY_IDS.forEach((id, i) => {
    keyboard.onPress(`Digit${i + 1}`, () => configure(() => (settings.difficulty = id)));
  });
  keyboard.onPress('KeyL', () => configure(() => (settings.laps = nextOf(LAP_CHOICES, settings.laps))));
  keyboard.onPress('KeyH', () => configure(() => (settings.aids = !settings.aids)));
  keyboard.onPress('KeyM', () => {
    settings.audio = nextOf(AUDIO_MODES, settings.audio);
    saveSettings(localStorage, settings);
    audio.setMode(settings.audio);
  });
  keyboard.onPress('KeyN', () => {
    settings.engine = nextOf(ENGINE_IDS, settings.engine);
    saveSettings(localStorage, settings);
    audio.setEngine(settings.engine);
  });
  document.addEventListener('visibilitychange', () => keyboard.releaseAll());

  const stepper = new FixedStepper(SIM_DT, () => {
    current.view.beforeStep();
    const { race, player } = current;
    for (const event of race.step()) audio.onEvent(event, race, player);
  });
  let alpha = 1;
  app.ticker.add((ticker) => {
    gamepad.poll();
    if (gamepad.command.boost || gamepad.command.throttle > 0) audio.unlock();
    if (!paused) alpha = stepper.advance(ticker.elapsedMS / 1000);
    current.view.update(alpha, paused, ticker.elapsedMS / 1000);
    audio.update(current.race, current.player, paused);
  });

  if (import.meta.env.DEV) {
    const { createTuningPanel } = await import('./ui/tuningPanel');
    keyboard.onPress('KeyT', createTuningPanel(tuning));
    // For inspection from the browser console.
    Object.assign(window, { turboGrid: { app, race: () => current.race, audio } });
  }
}

void start();

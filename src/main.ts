import { Application, Container } from 'pixi.js';
import { withAssist } from './ai/assist';
import { createField } from './ai/field';
import { buildRacingLines, type RacingLine } from './ai/racingLine';
import { FixedStepper } from './core/loop';
import { DIFFICULTIES, DIFFICULTY_IDS, type DifficultyId } from './data/difficulty';
import { DEFAULT_LAPS } from './data/race';
import { SUN_OVAL } from './data/tracks/sunOval';
import { DEFAULT_TUNING, type Tuning } from './data/tuning';
import { SIM_DT, WORLD_HEIGHT, WORLD_WIDTH } from './data/world';
import { combine, GamepadInput } from './input/gamepad';
import { Keyboard, SINGLE_PLAYER_KEYS } from './input/keyboard';
import { RaceView } from './render/raceView';
import { createTrackView } from './render/trackView';
import type { Command } from './sim/car';
import { Race } from './sim/race';
import { buildTrack } from './sim/track';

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

  let difficulty: DifficultyId = 'base';
  let aidsWanted = true;
  const idealLine = lines.find((line) => line.shift === 0) as RacingLine;
  const createRace = (): { race: Race; view: RaceView } => {
    const { assist } = DIFFICULTIES[difficulty];
    const hasAids = assist.steering > 0 || assist.braking > 0;
    const input = (): Command => combine(keyboard.command(SINGLE_PLAYER_KEYS), gamepad.command);
    const human = aidsWanted ? withAssist(input, assist, track, idealLine, tuning) : input;
    const field = createField({
      track,
      lines,
      difficulty: DIFFICULTIES[difficulty],
      // The race itself is deterministic; only the choice of the seed is not.
      seed: Math.floor(Math.random() * 2 ** 31),
      humans: [human],
    });
    const race = new Race(track, tuning, field, DEFAULT_LAPS);
    const player = field.findIndex((entry) => entry.human);
    const aids = !hasAids ? 'none' : aidsWanted ? 'on' : 'off';
    return { race, view: new RaceView(race, field, player, difficulty, aids, app.renderer) };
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
  keyboard.onPress('KeyR', restart);
  keyboard.onPress('Escape', togglePause);
  keyboard.onPress('KeyH', () => {
    aidsWanted = !aidsWanted;
    restart();
  });
  gamepad.onPress('top', restart);
  gamepad.onPress('start', togglePause);
  DIFFICULTY_IDS.forEach((id, i) => {
    keyboard.onPress(`Digit${i + 1}`, () => {
      difficulty = id;
      restart();
    });
  });
  document.addEventListener('visibilitychange', () => keyboard.releaseAll());

  const stepper = new FixedStepper(SIM_DT, () => {
    current.view.beforeStep();
    current.race.step();
  });
  let alpha = 1;
  app.ticker.add((ticker) => {
    gamepad.poll();
    if (!paused) alpha = stepper.advance(ticker.elapsedMS / 1000);
    current.view.update(alpha, paused, ticker.elapsedMS / 1000);
  });

  if (import.meta.env.DEV) {
    const { createTuningPanel } = await import('./ui/tuningPanel');
    keyboard.onPress('KeyT', createTuningPanel(tuning));
    // For inspection from the browser console.
    Object.assign(window, { turboGrid: { app, race: () => current.race } });
  }
}

void start();

import { Application, Container } from 'pixi.js';
import { FixedStepper } from './core/loop';
import { SUN_OVAL } from './data/tracks/sunOval';
import { DEFAULT_TUNING, type Tuning } from './data/tuning';
import { SIM_DT, WORLD_HEIGHT, WORLD_WIDTH } from './data/world';
import { combine, GamepadInput } from './input/gamepad';
import { Keyboard, SINGLE_PLAYER_KEYS } from './input/keyboard';
import { CarView } from './render/carView';
import { createHelp, createPauseOverlay, Hud } from './render/hud';
import { SkidMarks } from './render/skidMarks';
import { createTrackView } from './render/trackView';
import { wrapAngle } from './sim/math';
import { buildTrack } from './sim/track';
import { World } from './sim/world';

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
  const keyboard = new Keyboard(window);
  let world = new World(track, tuning, 1);

  const scene = new Container();
  const skids = new SkidMarks(app.renderer);
  const carView = new CarView(0xe5252a, 0xf7f7f7);
  const hud = new Hud(() => tuning.boostCharges);
  const help = createHelp();
  const pauseOverlay = createPauseOverlay();
  scene.addChild(createTrackView(track), help, skids.view, carView.view, hud.view, pauseOverlay);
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

  const player = (): World['entrants'][number] => world.entrants[0] as World['entrants'][number];
  const pose = (): { x: number; y: number; heading: number } => {
    const { x, y, heading } = player().car;
    return { x, y, heading };
  };
  let previous = pose();

  const setPaused = (paused: boolean): void => {
    pauseOverlay.visible = paused;
  };
  const gamepad = new GamepadInput(
    () => navigator.getGamepads(),
    () => setPaused(true),
  );

  const stepper = new FixedStepper(SIM_DT, () => {
    previous = pose();
    const command = combine(keyboard.command(SINGLE_PLAYER_KEYS), gamepad.command);
    if (command.throttle > 0) help.visible = false;
    for (const event of world.step([command])) {
      // Free practice: every lap starts with full boost. Races will not do this.
      if (event.type === 'lap') player().car.boostCharges = tuning.boostCharges;
    }
  });

  document.addEventListener('visibilitychange', () => keyboard.releaseAll());

  const restart = (): void => {
    keyboard.releaseAll();
    world = new World(track, tuning, 1);
    previous = pose();
    skids.lift();
    setPaused(false);
  };
  const togglePause = (): void => setPaused(!pauseOverlay.visible);
  keyboard.onPress('KeyR', restart);
  keyboard.onPress('Escape', togglePause);
  gamepad.onPress('top', restart);
  gamepad.onPress('start', togglePause);

  app.ticker.add((ticker) => {
    gamepad.poll();
    hud.update(player(), gamepad.name);
    if (pauseOverlay.visible) return;
    const alpha = stepper.advance(ticker.elapsedMS / 1000);
    const { car } = player();
    carView.update(
      car,
      previous.x + (car.x - previous.x) * alpha,
      previous.y + (car.y - previous.y) * alpha,
      previous.heading + wrapAngle(car.heading - previous.heading) * alpha,
    );
    skids.update([car]);
  });

  if (import.meta.env.DEV) {
    const { createTuningPanel } = await import('./ui/tuningPanel');
    keyboard.onPress('KeyT', createTuningPanel(tuning));
    // For inspection from the browser console.
    Object.assign(window, { turboGrid: { app, world: () => world } });
  }
}

void start();

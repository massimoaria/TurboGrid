import { Container, type Renderer } from 'pixi.js';
import type { FieldEntry } from '../ai/field';
import { wrapAngle } from '../sim/math';
import type { Race, RaceEvent } from '../sim/race';
import { CarEffects } from './carEffects';
import { CarView } from './carView';
import { PatchView } from './patchView';
import { SkidMarks } from './skidMarks';
import type { TrackView } from './trackView';

interface Pose {
  x: number;
  y: number;
  heading: number;
}

/** A car moved further than this in one step was put back on track: do not interpolate. */
const TELEPORT = 12;

/** Cars, tyre marks and effects of one race, above the static track. No words and no numbers. */
export class RaceScene {
  readonly view = new Container();
  readonly cars: readonly CarView[];
  readonly effects: CarEffects;
  /** Tyre marks on the ground and, if there is one, on the bridge. */
  private readonly skids: SkidMarks[];
  /** Cars on the ground and on the bridge. */
  private readonly levels = [new Container(), new Container()] as const;
  /** Headlights on the asphalt of each level. */
  private readonly beams = [new Container(), new Container()] as const;
  private readonly patches: PatchView;
  private previous: Pose[];

  constructor(private readonly race: Race, field: readonly FieldEntry[], renderer: Renderer, private readonly track: TrackView, full: boolean) {
    const { bridge, sky, theme, weather } = track;
    const onLevel = (level: number) => (i: number) => race.world.entrants[i]?.position.sample.level === level;
    this.skids = (bridge ? [0, 1] : [0]).map((level) => new SkidMarks(renderer, onLevel(level)));
    this.cars = field.map(({ livery, model, human }) => new CarView(livery, model, human, theme.lamps !== undefined));
    this.patches = new PatchView(race.world.track, race.world.patches);
    this.effects = new CarEffects(race, theme, weather, full);
    this.previous = this.poses();
    const [ground, above] = this.levels;
    ground.addChild(...this.cars.map((c) => c.view));
    const upper = bridge && this.skids[1] ? [bridge, this.patches.levels[1], this.skids[1].view, this.beams[1]] : [];
    this.view.addChild(this.patches.levels[0], (this.skids[0] as SkidMarks).view, this.beams[0], ground, ...upper, above, this.effects.view, sky);
  }

  /** Call before each simulation step: rendering interpolates from here. */
  beforeStep(): void {
    this.previous = this.poses();
  }

  onEvent(event: RaceEvent): void {
    this.effects.onEvent(event);
  }

  update(alpha: number, paused: boolean, seconds: number): void {
    const { entrants } = this.race.world;
    entrants.forEach(({ car, position, out }, i) => {
      const from = this.previous[i] as Pose;
      const jumped = Math.hypot(car.x - from.x, car.y - from.y) > TELEPORT;
      const k = jumped ? 1 : alpha;
      const view = this.cars[i];
      if (!view) return;
      view.update(car, from.x + (car.x - from.x) * k, from.y + (car.y - from.y) * k, from.heading + wrapAngle(car.heading - from.heading) * k);
      view.view.alpha = out ? 0.6 : 1;
      const deck = position.sample.level > 0 ? 1 : 0;
      if (view.view.parent !== this.levels[deck]) this.levels[deck].addChild(view.view);
      const { headlight } = view;
      if (!headlight) return;
      headlight.visible = !out;
      if (headlight.parent !== this.beams[deck]) this.beams[deck].addChild(headlight);
    });
    this.patches.update();
    const states = entrants.map((e) => e.car);
    for (const skids of this.skids) skids.update(states);
    if (!paused) this.effects.update(seconds);
  }

  destroy(): void {
    for (const skids of this.skids) skids.destroy();
    // These belong to the track, which outlives the race.
    this.track.bridge?.removeFromParent();
    this.track.sky.removeFromParent();
    this.view.destroy({ children: true });
  }

  private poses(): Pose[] {
    return this.race.world.entrants.map(({ car: { x, y, heading } }) => ({ x, y, heading }));
  }
}

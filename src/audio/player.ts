import type { MenuAction } from '../core/lobby';
import type { EngineId } from '../data/engines';
import type { ImpactId } from '../data/impacts';
import type { WeatherId } from '../data/weather';
import type { Race, RaceEvent } from '../sim/race';
import { GameAudio, type Volumes } from './audio';

/** Starts the sound at the player's first action, as browsers require, and stops it in the background. */
export class AudioPlayer {
  private context: AudioContext | null = null;
  private audio: GameAudio | null = null;

  constructor(private volumes: Volumes, private engine: EngineId, private impact: ImpactId) {
    for (const type of ['keydown', 'pointerdown']) window.addEventListener(type, () => this.unlock());
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) void this.context?.suspend();
      else this.unlock();
    });
  }

  /** Also worth calling when a controller button is pressed: some browsers accept it. */
  unlock(): void {
    if (this.volumes.music + this.volumes.effects === 0 && !this.context) return;
    if (!this.context) {
      this.context = new AudioContext({ latencyHint: 'interactive' });
      this.audio = new GameAudio(this.context, this.volumes, this.engine, this.impact);
    }
    if (this.context.state !== 'running') void this.context.resume();
  }

  setVolumes({ music, effects }: Volumes): void {
    this.volumes = { music, effects };
    this.audio?.setVolumes(this.volumes);
    this.unlock();
  }

  setEngine(engine: EngineId): void {
    this.engine = engine;
    this.audio?.setEngine(engine);
    this.unlock();
  }

  setImpact(impact: ImpactId): void {
    this.impact = impact;
    this.unlock();
    this.audio?.setImpact(impact);
  }

  onMenu(action: MenuAction): void {
    if (this.context?.state === 'running') this.audio?.onMenu(action);
  }

  update(race: Race | null, paused: boolean, weather: WeatherId): void {
    if (this.context?.state === 'running') this.audio?.update(race, paused, weather);
  }

  onEvent(event: RaceEvent, race: Race): void {
    if (this.context?.state === 'running') this.audio?.onEvent(event, race);
  }
}

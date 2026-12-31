import type { AudioMode } from '../data/audio';
import type { EngineId } from '../data/engines';
import type { Race, RaceEvent } from '../sim/race';
import { GameAudio } from './audio';

/** Starts the sound at the player's first action, as browsers require, and stops it in the background. */
export class AudioPlayer {
  private context: AudioContext | null = null;
  private audio: GameAudio | null = null;

  constructor(private mode: AudioMode, private engine: EngineId) {
    for (const type of ['keydown', 'pointerdown']) window.addEventListener(type, () => this.unlock());
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) void this.context?.suspend();
      else this.unlock();
    });
  }

  /** Also worth calling when a controller button is pressed: some browsers accept it. */
  unlock(): void {
    if (this.mode === 'off' && !this.context) return;
    if (!this.context) {
      this.context = new AudioContext({ latencyHint: 'interactive' });
      this.audio = new GameAudio(this.context, this.mode, this.engine);
    }
    if (this.context.state !== 'running') void this.context.resume();
  }

  setMode(mode: AudioMode): void {
    this.mode = mode;
    this.audio?.setMode(mode);
    this.unlock();
  }

  setEngine(engine: EngineId): void {
    this.engine = engine;
    this.audio?.setEngine(engine);
    this.unlock();
  }

  update(race: Race, player: number, paused: boolean): void {
    if (this.context?.state === 'running') this.audio?.update(race, player, paused);
  }

  onEvent(event: RaceEvent, race: Race, player: number): void {
    if (this.context?.state === 'running') this.audio?.onEvent(event, race, player);
  }
}

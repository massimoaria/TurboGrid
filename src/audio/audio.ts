import { AUDIO, type AudioMode } from '../data/audio';
import type { EngineId } from '../data/engines';
import { WORLD_WIDTH } from '../data/world';
import { clamp } from '../sim/math';
import type { Race, RaceEvent } from '../sim/race';
import { EngineVoice } from './engineSound';
import { Music } from './music';
import { createNoise } from './noise';

/** All the game's sound. It only listens to the race: it never changes it. */
export class GameAudio {
  private readonly effects: GainNode;
  private readonly musicBus: GainNode;
  private readonly music: Music;
  private readonly noise: AudioBuffer;
  private readonly player: EngineVoice;
  private readonly others: EngineVoice[];
  private readonly skid: GainNode;
  private lastCount = 0;

  constructor(private readonly context: BaseAudioContext, private mode: AudioMode, engine: EngineId) {
    const limiter = new DynamicsCompressorNode(context, { threshold: -14, ratio: 8 });
    const master = new GainNode(context, { gain: AUDIO.master });
    limiter.connect(master).connect(context.destination);
    this.effects = new GainNode(context, { gain: 0 });
    this.musicBus = new GainNode(context, { gain: 0 });
    this.effects.connect(limiter);
    this.musicBus.connect(limiter);

    this.noise = createNoise(context);
    this.music = new Music(context, this.musicBus);
    this.player = new EngineVoice(context, this.effects, this.noise, engine);
    this.others = Array.from({ length: AUDIO.otherVoices }, () => new EngineVoice(context, this.effects, this.noise, engine));

    this.skid = new GainNode(context, { gain: 0 });
    const squeal = new BiquadFilterNode(context, { type: 'bandpass', frequency: 1500, Q: 2.5 });
    const hiss = new AudioBufferSourceNode(context, { buffer: this.noise, loop: true });
    hiss.connect(squeal).connect(this.skid).connect(this.effects);
    hiss.start();
  }

  setMode(mode: AudioMode): void {
    this.mode = mode;
  }

  setEngine(engine: EngineId): void {
    for (const voice of [this.player, ...this.others]) voice.setEngine(engine);
  }

  /** Call every frame. */
  update(race: Race, player: number, paused: boolean): void {
    const now = this.context.currentTime;
    const { mode } = this;
    const withEffects = mode === 'all' || mode === 'effects';
    const withMusic = mode === 'all' || mode === 'music';
    this.effects.gain.setTargetAtTime(withEffects && !paused ? AUDIO.effects : 0, now, 0.05);
    this.musicBus.gain.setTargetAtTime(withMusic ? AUDIO.music * (paused ? AUDIO.pausedMusic : 1) : 0, now, 0.1);
    if (withMusic) this.music.schedule();
    if (paused) return;
    this.updateEngines(race, player);
    this.updateCountdown(race);
  }

  /** Call for each event of the simulation. */
  onEvent(event: RaceEvent, race: Race, player: number): void {
    if (event.type === 'go') this.tone(880, 0.55, 0.3);
    if (event.type === 'over') return;
    if (!('car' in event)) return;
    const car = race.world.entrants[event.car]?.car;
    if (!car) return;
    const own = event.car === player;
    const pan = (car.x / WORLD_WIDTH) * 1.4 - 0.7;
    // A contact between two cars is reported by both: play it once.
    if (event.type === 'collision' && (event.other === null || own || (event.other !== player && event.car < event.other))) {
      const strength = clamp(event.impact / AUDIO.loudImpact, 0.15, 1);
      this.burst({ from: 900, to: 120, length: 0.22, level: strength * (own ? 0.8 : 0.22), pan });
    }
    if (event.type === 'boost') this.burst({ from: 500, to: 3800, length: 0.7, level: own ? 0.5 : 0.1, pan });
    if (event.type === 'fault') this.burst({ from: 500, to: 80, length: 0.5, level: 0.4, pan });
    if (own && event.type === 'lap' && event.best) this.tone(1320, 0.12, 0.12);
    if (own && event.type === 'finish') [523, 659, 784, 1047].forEach((f, i) => this.tone(f, 0.22, 0.22, i * 0.12));
  }

  private updateEngines(race: Race, player: number): void {
    const { entrants, tuning } = race.world;
    const me = entrants[player];
    if (!me) return;
    const relative = (car: typeof me.car): number => Math.hypot(car.vx, car.vy) / tuning.topSpeed;
    const load = (car: typeof me.car): number => (car.braking ? 0.1 : car.boostLeft > 0 ? 1 : 0.7);
    const pan = (x: number): number => (x / WORLD_WIDTH) * 1.4 - 0.7;
    this.player.update(relative(me.car), load(me.car), AUDIO.playerEngine, pan(me.car.x) * 0.5);

    const nearest = entrants
      .filter((e, i) => i !== player && !e.out)
      .map(({ car }) => ({ car, distance: Math.hypot(car.x - me.car.x, car.y - me.car.y) }))
      .sort((a, b) => a.distance - b.distance);
    this.others.forEach((voice, i) => {
      const other = nearest[i];
      if (!other) return voice.update(0, 0, 0, 0);
      const volume = AUDIO.otherEngine / (1 + other.distance / AUDIO.halfDistance);
      // Slightly different engines, or the voices would merge into one.
      voice.update(relative(other.car) * (0.94 + 0.05 * i), load(other.car), volume, pan(other.car.x));
    });

    const onTarmac = me.car.surface === 'asphalt' || me.car.surface === 'curb';
    const squeal = onTarmac ? clamp((me.car.slide - 18) / 90, 0, 1) : 0;
    this.skid.gain.setTargetAtTime(squeal * AUDIO.skid, this.context.currentTime, 0.04);
  }

  private updateCountdown(race: Race): void {
    const count = race.phase === 'countdown' ? Math.ceil(-race.time) : 0;
    if (count > 0 && count !== this.lastCount) this.tone(440, 0.16, 0.25);
    this.lastCount = count;
  }

  private tone(frequency: number, length: number, level: number, delay = 0): void {
    const start = this.context.currentTime + delay;
    const osc = new OscillatorNode(this.context, { type: 'triangle', frequency });
    const gain = new GainNode(this.context, { gain: level });
    gain.gain.setValueAtTime(level, start);
    gain.gain.setTargetAtTime(0, start + length * 0.6, length * 0.15);
    osc.connect(gain).connect(this.effects);
    osc.start(start);
    osc.stop(start + length * 1.6);
  }

  /** Filtered noise sweeping between two frequencies: hits, boost, breakdowns. */
  private burst(o: { from: number; to: number; length: number; level: number; pan: number }): void {
    const now = this.context.currentTime;
    const source = new AudioBufferSourceNode(this.context, { buffer: this.noise });
    const filter = new BiquadFilterNode(this.context, { type: 'lowpass', frequency: o.from, Q: 2 });
    const gain = new GainNode(this.context, { gain: o.level });
    filter.frequency.setValueAtTime(o.from, now);
    filter.frequency.exponentialRampToValueAtTime(o.to, now + o.length);
    gain.gain.setValueAtTime(o.level, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + o.length);
    source.connect(filter).connect(gain).connect(new StereoPannerNode(this.context, { pan: o.pan })).connect(this.effects);
    source.start(now, Math.random() * 0.2, o.length);
  }
}

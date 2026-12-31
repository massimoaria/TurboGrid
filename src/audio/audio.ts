import { AUDIO } from '../data/audio';
import type { MenuAction } from '../core/lobby';
import type { EngineId } from '../data/engines';
import type { ImpactId } from '../data/impacts';
import { MAX_PLAYERS } from '../data/drivers';
import { WEATHER, type WeatherId } from '../data/weather';
import { WORLD_WIDTH } from '../data/world';
import type { CarState } from '../sim/car';
import { clamp } from '../sim/math';
import type { Race, RaceEvent } from '../sim/race';
import type { Settings } from '../storage/settings';
import { Crowd } from './crowd';
import { ImpactPlayer, impactStrength, TyreVoice } from './contactSounds';
import { EngineVoice } from './engineSound';
import { Music } from './music';
import { createNoise } from './noise';
import { Rain } from './rain';

const panOf = (x: number): number => (x / WORLD_WIDTH) * 1.4 - 0.7;

/** 0..1: how much the tyres of a car squeal. */
export function squealAmount(car: Pick<CarState, 'slide' | 'surface'>): number {
  if (car.surface === 'grass' || car.surface === 'gravel') return 0;
  return clamp((car.slide - AUDIO.skidFrom) / (AUDIO.skidFull - AUDIO.skidFrom), 0, 1) ** 0.7;
}

export type Volumes = Pick<Settings, 'music' | 'effects'>;

/** All the game's sound. It only listens to the race: it never changes it. */
export class GameAudio {
  private readonly effects: GainNode;
  private readonly musicBus: GainNode;
  private readonly music: Music;
  private readonly noise: AudioBuffer;
  private readonly impacts: ImpactPlayer;
  private readonly players: { engine: EngineVoice; tyres: TyreVoice }[];
  private readonly others: { engine: EngineVoice; tyres: TyreVoice }[];
  /** Open in the menus too, where the race effects are silent. */
  private readonly preview: GainNode;
  private readonly crowd: Crowd;
  private readonly rain: Rain;
  private lastLights = 0;
  /** Places of the players in the last frame: gaining one makes the public cheer. */
  private lastPlaces: number[] = [];
  private second: ReturnType<typeof setTimeout> | undefined;
  private lastHit = { pair: '', time: -1 };

  constructor(private readonly context: BaseAudioContext, private volumes: Volumes, engine: EngineId, impact: ImpactId) {
    const limiter = new DynamicsCompressorNode(context, { threshold: -14, ratio: 8 });
    const master = new GainNode(context, { gain: AUDIO.master });
    limiter.connect(master).connect(context.destination);
    this.effects = new GainNode(context, { gain: 0 });
    this.musicBus = new GainNode(context, { gain: 0 });
    this.effects.connect(limiter);
    this.musicBus.connect(limiter);
    this.preview = new GainNode(context);
    this.preview.connect(limiter);

    this.noise = createNoise(context);
    this.impacts = new ImpactPlayer(context, this.effects, impact);
    this.crowd = new Crowd(context, this.effects, this.noise);
    this.rain = new Rain(context, this.effects, this.noise);
    this.music = new Music(context, this.musicBus);
    const voices = (count: number): { engine: EngineVoice; tyres: TyreVoice }[] =>
      Array.from({ length: count }, () => ({
        engine: new EngineVoice(context, this.effects, this.noise, engine),
        tyres: new TyreVoice(context, this.effects, this.noise),
      }));
    this.players = voices(MAX_PLAYERS);
    this.others = voices(AUDIO.otherVoices);
  }

  setVolumes(volumes: Volumes): void {
    this.volumes = volumes;
  }

  setEngine(engine: EngineId): void {
    for (const voice of [...this.players, ...this.others]) voice.engine.setEngine(engine);
  }

  /** Changes the character of the crashes and lets it be heard: against a car, then against a wall. */
  setImpact(impact: ImpactId): void {
    this.impacts.setCharacter(impact);
    this.previewImpact();
  }

  private previewImpact(): void {
    this.preview.gain.value = AUDIO.effects * (this.volumes.effects / 8) ** 2;
    const hit = { strength: 0.9, volume: AUDIO.playerImpact, pan: 0 };
    this.impacts.play({ ...hit, wall: false }, this.preview);
    clearTimeout(this.second);
    this.second = setTimeout(() => this.impacts.play({ ...hit, wall: true }, this.preview), 650);
  }

  /** Call every frame. `race` is null in the menus. */
  update(race: Race | null, paused: boolean, weather: WeatherId): void {
    const now = this.context.currentTime;
    const quiet = paused || !race;
    // Squared, so each step sounds like the same change.
    const effects = AUDIO.effects * (this.volumes.effects / 8) ** 2;
    const music = AUDIO.music * (this.volumes.music / 8) ** 2;
    this.effects.gain.setTargetAtTime(quiet ? 0 : effects, now, 0.05);
    this.musicBus.gain.setTargetAtTime(music * (paused ? AUDIO.pausedMusic : 1), now, 0.1);
    if (music > 0) this.music.schedule();
    if (quiet) return;
    this.rain.update(WEATHER[weather].rain);
    this.updateCars(race, WEATHER[weather].squeal);
    this.updateCrowd(race);
    if (race.lights > this.lastLights) this.tone(440, 0.16, 0.25);
    this.lastLights = race.lights;
  }

  /** A click for each choice in the menus. */
  onMenu(action: MenuAction): void {
    this.preview.gain.value = AUDIO.effects * (this.volumes.effects / 8) ** 2;
    if (action === 'confirm') [660, 990].forEach((f, i) => this.tone(f, 0.07, AUDIO.menu, i * 0.055, this.preview));
    else this.tone(action === 'back' ? 330 : 520, 0.045, AUDIO.menu * 0.7, 0, this.preview);
  }

  private updateCrowd(race: Race): void {
    const places = race.players.map((p) => race.standings.indexOf(p));
    if (race.phase === 'racing' && race.time > 4) {
      const gained = places.some((place, i) => place < (this.lastPlaces[i] ?? place) && race.finishTimes[race.players[i] ?? -1] === null);
      if (gained) this.crowd.cheer(places.some((place) => place === 0) ? 0.6 : 0.32);
    }
    this.lastPlaces = places;
    const progress = Math.max(0, ...race.players.map((p) => race.world.entrants[p]?.lap.completed ?? 0)) / race.laps;
    this.crowd.update(race.phase === 'racing' ? Math.min(1, 0.3 + 0.7 * progress) : 0.7);
  }

  /** Call for each event of the simulation. */
  onEvent(event: RaceEvent, race: Race): void {
    if (event.type === 'go') {
      this.tone(880, 0.55, 0.3);
      this.crowd.cheer(0.7);
    }
    if (!('car' in event)) return;
    const car = race.world.entrants[event.car]?.car;
    if (!car) return;
    const own = race.players.includes(event.car);
    const pan = panOf(car.x);
    if (event.type === 'collision') this.hit(event, race, own, pan);
    if (event.type === 'boost') this.burst({ from: 500, to: 3800, length: 0.7, level: own ? 0.5 : 0.1, pan });
    if (event.type === 'fault') this.burst({ from: 500, to: 80, length: 0.5, level: 0.4, pan });
    if (event.type === 'jumpStart') this.tone(196, 0.4, 0.35);
    if (own && event.type === 'lap' && event.best) this.tone(1320, 0.12, 0.12);
    if (own && event.type === 'finish') this.crowd.cheer(race.standings.indexOf(event.car) < 3 ? 1 : 0.6);
    if (own && event.type === 'finish') [523, 659, 784, 1047].forEach((f, i) => this.tone(f, 0.22, 0.22, i * 0.12));
  }

  private hit(event: Extract<RaceEvent, { type: 'collision' }>, race: Race, own: boolean, pan: number): void {
    // Two cars usually both report their contact, but not always: play whichever comes first.
    const pair = event.other === null ? `${event.car}` : [event.car, event.other].sort().join('-');
    const now = this.context.currentTime;
    if (event.other !== null && pair === this.lastHit.pair && now - this.lastHit.time < 0.05) return;
    this.lastHit = { pair, time: now };
    const withPlayer = own || (event.other !== null && race.players.includes(event.other));
    const volume = withPlayer ? AUDIO.playerImpact : AUDIO.otherImpact * this.nearness(race, event.car);
    this.impacts.play({
      strength: impactStrength(event.impact),
      wall: event.other === null,
      volume,
      pan,
    });
  }

  /** 1 next to a player's car, fading with distance. */
  private nearness(race: Race, index: number): number {
    return 1 / (1 + this.distanceToPlayers(race, index) / AUDIO.halfDistance);
  }

  private distanceToPlayers(race: Race, index: number): number {
    const { entrants } = race.world;
    const car = entrants[index]?.car;
    if (!car) return Infinity;
    return Math.min(
      ...race.players.map((p) => {
        const mine = entrants[p]?.car;
        return mine ? Math.hypot(mine.x - car.x, mine.y - car.y) : Infinity;
      }),
    );
  }

  private updateCars(race: Race, squeal: number): void {
    const { entrants, tuning } = race.world;
    const speed = (car: CarState): number => Math.hypot(car.vx, car.vy) / tuning.topSpeed;
    const load = (car: CarState): number => (car.braking ? 0.1 : car.boostLeft > 0 ? 1 : 0.7);
    const play = (voice: (typeof this.players)[number], car: CarState | undefined, engine: number, tyres: number, tone = 1): void => {
      if (!car) {
        voice.engine.update(0, 0, 0, 0);
        voice.tyres.update(0, 0, 0, 0);
        return;
      }
      const loose = car.surface === 'grass' || car.surface === 'gravel';
      voice.engine.update(speed(car) * tone, load(car), engine, panOf(car.x));
      voice.tyres.update(squealAmount(car) * squeal, loose ? Math.min(1, speed(car) * 2) : 0, tyres, panOf(car.x));
    };
    // More players, softer engines: together they stay as loud as one.
    const share = 1 / Math.sqrt(Math.max(1, race.players.length));
    this.players.forEach((voice, i) => {
      play(voice, entrants[race.players[i] ?? -1]?.car, AUDIO.playerEngine * share, share, 1 - 0.03 * i);
    });
    const nearest = entrants
      .map((entrant, i) => ({ entrant, i, distance: this.distanceToPlayers(race, i) }))
      .filter(({ entrant, i }) => !entrant.out && !race.players.includes(i))
      .sort((a, b) => a.distance - b.distance);
    this.others.forEach((voice, i) => {
      const other = nearest[i];
      const near = other ? this.nearness(race, other.i) : 0;
      // Slightly different engines, or the voices would merge into one.
      play(voice, other?.entrant.car, AUDIO.otherEngine * near, 0.5 * near, 0.94 + 0.05 * i);
    });
  }

  private tone(frequency: number, length: number, level: number, delay = 0, output: AudioNode = this.effects): void {
    const start = this.context.currentTime + delay;
    const osc = new OscillatorNode(this.context, { type: 'triangle', frequency });
    const gain = new GainNode(this.context, { gain: level });
    gain.gain.setValueAtTime(level, start);
    gain.gain.setTargetAtTime(0, start + length * 0.6, length * 0.15);
    osc.connect(gain).connect(output);
    osc.start(start);
    osc.stop(start + length * 1.6);
  }

  /** Filtered noise sweeping between two frequencies: boost, breakdowns. */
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

import { EFFECTS } from '../data/effects';
import { WEATHER, type Weather, type WeatherId } from '../data/weather';
import type { CarState } from '../sim/car';
import { clamp } from '../sim/math';
import type { Race, RaceEvent } from '../sim/race';
import { Particles } from './particles';
import { textures } from './textures';
import type { Theme } from './themes';

const random = (from: number, to: number): number => from + (to - from) * Math.random();
const CONFETTI = [0xffc93d, 0xe5252a, 0x4fa3ff, 0x2fb56a, 0xffffff, 0xff8a1f, 0xc05af0] as const;
const SPARKS = [0xfff3b0, 0xffc24a, 0xff8a2a] as const;
const pick = <T>(items: readonly T[]): T => items[Math.floor(Math.random() * items.length)] as T;

/** Turns what the cars do into particles. It only watches the race. */
export class CarEffects {
  private readonly particles: Particles;
  /** Shift of the screen after a hit, 0..1. */
  private jolt = 0;
  private readonly weather: Weather;

  constructor(private readonly race: Race, private readonly theme: Theme, weather: WeatherId, full: boolean) {
    this.weather = WEATHER[weather];
    this.particles = new Particles(textures().puff, full ? 1 : EFFECTS.reduced);
  }

  get view(): Particles['view'] {
    return this.particles.view;
  }

  /** Where the screen is pushed now (u). */
  get shake(): { x: number; y: number } {
    const size = EFFECTS.shake * this.jolt ** 2;
    return { x: random(-size, size), y: random(-size, size) };
  }

  update(seconds: number): void {
    this.jolt *= Math.exp(-EFFECTS.shakeDecay * seconds);
    this.race.world.entrants.forEach(({ car, fault, out }) => {
      if (fault || out) this.engineSmoke(car, seconds, out ? 0.35 : 1);
      if (!out) this.wheels(car, seconds);
      if (car.boostLeft > 0) this.boost(car, seconds);
    });
    this.particles.update(seconds);
  }

  onEvent(event: RaceEvent): void {
    const { entrants } = this.race.world;
    if (event.type === 'collision') {
      const car = entrants[event.car]?.car;
      const other = event.other === null ? null : entrants[event.other]?.car;
      if (!car) return;
      const strength = clamp(event.impact / EFFECTS.fullImpact, 0.12, 1);
      if (this.race.players.includes(event.car)) this.jolt = Math.max(this.jolt, 0.35 + 0.65 * strength);
      const side = Math.sign(entrants[event.car]?.position.lateral ?? 1);
      const sample = entrants[event.car]?.position.sample;
      // Between the two cars, or on the side of the wall
      if (other) this.sparks((car.x + other.x) / 2, (car.y + other.y) / 2, car, strength);
      else if (sample) this.sparks(car.x - sample.ty * side * 10, car.y + sample.tx * side * 10, car, strength);
    }
    if (event.type === 'finish' && this.race.players.includes(event.car)) this.confetti(event.car);
  }

  private wheels(car: CarState, seconds: number): void {
    const speed = Math.hypot(car.vx, car.vy);
    const { puff } = textures();
    const [cos, sin] = [Math.cos(car.heading), Math.sin(car.heading)];
    const rear = (): [number, number] => {
      const side = Math.random() < 0.5 ? -6.5 : 6.5;
      return [car.x - 13 * cos - side * sin, car.y - 13 * sin + side * cos];
    };
    if (car.surface === 'grass' || car.surface === 'gravel') {
      for (let n = this.particles.due(EFFECTS.dustRate * Math.min(1, speed / 180), seconds); n > 0; n--) {
        this.particles.emit(...rear(), {
          texture: puff, color: this.theme.dust, life: random(0.5, 1), size: [7, random(24, 38)], alpha: 0.55, drag: 2.5,
          vx: car.vx * 0.3 + random(-25, 25), vy: car.vy * 0.3 + random(-25, 25),
        });
      }
      return;
    }
    // In the rain every car lifts a cloud of water; it is thinner than on the puddles, or it would hide the race.
    const wet = car.surface === 'puddle' ? 1.8 : car.surface === 'wet' ? 1 : this.weather.rain * EFFECTS.rainSpray;
    if (this.weather.snow) this.powder(car, speed, seconds, rear);
    if (wet > 0) {
      for (let n = this.particles.due(EFFECTS.sprayRate * wet * Math.min(1, speed / 250), seconds); n > 0; n--) {
        const mist = Math.random() < 0.6;
        this.particles.emit(...rear(), {
          texture: mist ? puff : textures().dot, color: mist ? 0xd6ecf8 : 0xb9e2f7, life: random(0.25, 0.55),
          size: mist ? [6, 26] : [3, 1.5], alpha: (mist ? 0.45 : 0.9) * Math.min(1, 0.5 + 0.5 * wet), drag: 3,
          vx: car.vx * 0.45 + random(-70, 70), vy: car.vy * 0.45 + random(-70, 70),
        });
      }
      return;
    }
    if (this.weather.snow) return;
    const slide = clamp((car.slide - EFFECTS.smokeFrom) / (EFFECTS.smokeFull - EFFECTS.smokeFrom), 0, 1);
    const launching = this.race.phase === 'racing' && this.race.time < EFFECTS.launchTime && speed > 4;
    const rate = (slide > 0 ? 0.35 + 0.65 * slide : 0) * EFFECTS.smokeRate + (launching ? EFFECTS.launchRate : 0);
    for (let n = this.particles.due(rate, seconds); n > 0; n--) {
      this.particles.emit(...rear(), {
        texture: puff, color: 0xe6e8ee, life: random(0.45, 0.95), size: [6, random(20, 34)], alpha: 0.2 + 0.22 * slide, drag: 2.2,
        vx: car.vx * 0.22 + random(-14, 14), vy: car.vy * 0.22 + random(-14, 14),
      });
    }
  }

  /** Snow raised by the wheels, more when sliding. */
  private powder(car: CarState, speed: number, seconds: number, rear: () => [number, number]): void {
    const rate = EFFECTS.powderRate * Math.min(1, speed / 250) * (0.5 + clamp(car.slide / EFFECTS.smokeFull, 0, 1));
    for (let n = this.particles.due(rate, seconds); n > 0; n--) {
      this.particles.emit(...rear(), {
        texture: textures().puff, color: 0xffffff, life: random(0.35, 0.8), size: [6, random(18, 30)], alpha: 0.4, drag: 2.6,
        vx: car.vx * 0.3 + random(-30, 30), vy: car.vy * 0.3 + random(-30, 30),
      });
    }
  }

  private boost(car: CarState, seconds: number): void {
    const [cos, sin] = [Math.cos(car.heading), Math.sin(car.heading)];
    for (let n = this.particles.due(EFFECTS.boostRate, seconds); n > 0; n--) {
      this.particles.emit(car.x - 24 * cos, car.y - 24 * sin, {
        texture: textures().glow, color: pick([0xff7a1a, 0xffa52e, 0x5fb4ff]), life: random(0.15, 0.36), size: [15, 5], alpha: 0.8, drag: 1,
        vx: car.vx * 0.35 - cos * 50 + random(-16, 16), vy: car.vy * 0.35 - sin * 50 + random(-16, 16),
      }, true);
    }
  }

  private engineSmoke(car: CarState, seconds: number, strength: number): void {
    for (let n = this.particles.due(EFFECTS.faultRate * strength, seconds); n > 0; n--) {
      this.particles.emit(car.x + random(-5, 5), car.y + random(-5, 5), {
        texture: textures().puff, color: pick([0x8f9198, 0xb9bbc2, 0x6d6f77]), life: random(0.9, 1.6), size: [9, random(32, 46)], alpha: 0.5,
        vx: random(6, 24), vy: random(-34, -14),
      });
    }
  }

  private sparks(x: number, y: number, car: CarState, strength: number): void {
    const count = Math.ceil(EFFECTS.sparks * strength);
    for (let i = 0; i < count; i++) {
      const angle = Math.random() * Math.PI * 2;
      const speed = random(50, 240) * (0.5 + strength);
      this.particles.emit(x, y, {
        texture: textures().dot, color: pick(SPARKS), life: random(0.15, 0.45), size: [3.6, 1.2], alpha: 1, drag: 4, streak: 3.4,
        vx: car.vx * 0.5 + Math.cos(angle) * speed, vy: car.vy * 0.5 + Math.sin(angle) * speed,
      }, true);
    }
    this.particles.emit(x, y, { texture: textures().glow, color: 0xffd88a, life: 0.14, size: [26 + 40 * strength, 12], alpha: 0.9, vx: 0, vy: 0 }, true);
  }

  /** From both ends of the finish line; more for the podium. */
  private confetti(index: number): void {
    const line = this.race.world.track.samples[0];
    if (!line) return;
    const podium = this.race.standings.indexOf(index) < 3;
    for (let i = 0; i < EFFECTS.confetti * (podium ? 1 : 0.35); i++) {
      const side = i % 2 === 0 ? 1 : -1;
      const reach = side * (line.halfWidth + 12);
      const [speed, spread] = [random(60, 330), random(-0.9, 0.9)];
      const aim = Math.atan2(-side * line.tx, side * line.ty) + spread;
      this.particles.emit(line.x - line.ty * reach, line.y + line.tx * reach, {
        texture: textures().square, color: pick(CONFETTI), life: random(1.6, 3.2), size: [8, 7], alpha: 1, drag: 1.7, fall: 26, spin: random(3, 11),
        vx: Math.cos(aim) * speed, vy: Math.sin(aim) * speed,
      });
    }
  }
}

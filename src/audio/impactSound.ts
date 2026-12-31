import { createRng } from '../core/rng';
import type { ImpactSpec } from '../data/impacts';

/** Length of a rendered crash (s). */
const LENGTH = 0.8;
const PANELS = 34;
/** The frame: close resonances that die at once, so that none is heard as a note. */
const FRAME = [58, 83, 109, 147, 196, 251];

/**
 * Computes a crash sample by sample: a series of blows drives a bank of damped resonances.
 * Pure function of its seed; peaks at 0.95.
 */
export function renderImpact(sampleRate: number, spec: ImpactSpec, wall: boolean, seed: number): Float32Array<ArrayBuffer> {
  const rng = createRng(seed);
  const n = Math.round(LENGTH * sampleRate);
  const force = new Float32Array(n);
  const grit = new Float32Array(n);

  /** A blow: contact lasts a few milliseconds, rough while the surfaces scrape. */
  const blow = (at: number, strength: number, duration: number, roughness: number): void => {
    const start = Math.floor(at * sampleRate);
    const length = Math.max(4, Math.floor(duration * sampleRate));
    for (let i = 0; i < length && start + i < n; i++) {
      const shape = Math.sin((Math.PI * i) / length) ** 2;
      force[start + i]! += (strength * shape) / Math.sqrt(duration * 1000);
      grit[start + i]! += strength * roughness * (1 - i / length) * (rng() * 2 - 1);
    }
  };
  blow(0, 1, 0.0035, 1);
  // Bounces of the two bodies
  let at = 0;
  for (let k = 0; k < (wall ? 2 : 3); k++) {
    at += 0.022 + 0.05 * rng();
    blow(at, 0.55 * 0.6 ** k, 0.002 + 0.003 * rng(), 0.8);
  }
  // Crumpling: random small failures, fewer and weaker with time, a few of them much louder
  const { crunchTime, density } = spec;
  for (let time = 0.004; time < LENGTH * 0.7; ) {
    const fade = Math.exp(-time / crunchTime);
    time += -Math.log(1 - rng()) / (density * Math.max(fade, 0.04));
    const size = 0.07 + 0.4 * rng() ** 5;
    blow(time, size * Math.exp(-time / (crunchTime * 1.8)), 0.0004 + 0.0025 * rng(), 2.2);
  }

  const frame = new Float32Array(n);
  const panels = new Float32Array(n);
  const crunch = new Float32Array(n);
  /** Damped resonance driven by the blows. `ring` is the time to fade by 60 dB (s). */
  const resonate = (out: Float32Array, frequency: number, ring: number, gain: number): void => {
    const r = Math.exp(-6.9 / (ring * sampleRate));
    const w = (2 * Math.PI * frequency) / sampleRate;
    const [a, b, input] = [2 * r * Math.cos(w), -r * r, gain * Math.sin(w)];
    let [y1, y2] = [0, 0];
    for (let i = 0; i < n; i++) {
      const y = a * y1 + b * y2 + input * (force[i]! + 0.35 * grit[i]!);
      y2 = y1;
      y1 = y;
      out[i]! += y;
    }
  };
  for (const frequency of FRAME) resonate(frame, frequency * (0.9 + 0.2 * rng()), 0.09 + 0.06 * rng(), 1);
  const [low, high] = spec.panelRange;
  for (let k = 0; k < PANELS; k++) {
    // Spread over the range, but irregular: evenly spaced ones would sound like a bell.
    const frequency = low * (high / low) ** ((k + rng()) / PANELS);
    const ring = spec.ring * (500 / frequency) ** 0.45 * (0.6 + 0.8 * rng());
    resonate(panels, frequency, ring, (0.3 + rng()) * (frequency / 500) ** 0.5);
  }

  // The dry crunch itself, without its sharpest edge; against walls the body also scrapes along.
  let [smooth, slow, rough] = [0, 0, 0];
  const cut = 1 - Math.exp((-2 * Math.PI * 4200) / sampleRate);
  const base = 1 - Math.exp((-2 * Math.PI * 350) / sampleRate);
  for (let i = 0; i < n; i++) {
    const time = i / sampleRate;
    if (i % 90 === 0) rough = rng() ** 2;
    const scrape = wall ? 0.5 * rough * (rng() * 2 - 1) * Math.min(1, time / 0.02) * Math.exp(-time / 0.14) : 0;
    smooth += cut * (grit[i]! + scrape - smooth);
    slow += base * (smooth - slow);
    crunch[i] = smooth - slow;
  }

  // Each layer is brought to the same loudness first: the levels in the data are the real mix.
  const out = new Float32Array(n);
  const mix = (layer: Float32Array, level: number): void => {
    const first = layer.subarray(0, Math.round(0.12 * sampleRate));
    const gain = level / Math.sqrt(first.reduce((sum, v) => sum + v * v, 1e-12) / first.length);
    for (let i = 0; i < n; i++) out[i]! += gain * layer[i]!;
  };
  mix(frame, spec.body * (wall ? 1.25 : 1));
  mix(panels, spec.panels);
  mix(crunch, spec.crunch);
  return finish(out, sampleRate, spec.drive);
}

/** Overdrive, short echoes from the ground and the barriers, fade-out and level. */
function finish(dry: Float32Array<ArrayBuffer>, sampleRate: number, drive: number): Float32Array<ArrayBuffer> {
  const n = dry.length;
  let peak = 1e-9;
  for (const v of dry) peak = Math.max(peak, Math.abs(v));
  const out = dry.map((v) => Math.tanh((drive * v) / peak));
  for (const [delay, gain] of [[0.013, 0.22], [0.029, 0.16], [0.047, 0.11], [0.071, 0.07]] as const) {
    const shift = Math.round(delay * sampleRate);
    let dull = 0;
    for (let i = shift; i < n; i++) {
      dull += 0.25 * (Math.tanh((drive * dry[i - shift]!) / peak) - dull);
      out[i]! += gain * dull;
    }
  }
  peak = 1e-9;
  for (const v of out) peak = Math.max(peak, Math.abs(v));
  const tail = Math.round(0.1 * sampleRate);
  return out.map((v, i) => (0.95 / peak) * v * Math.min(1, (n - 1 - i) / tail));
}

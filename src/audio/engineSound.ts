import { DOWNSHIFT_MARGIN, ENGINES, GEAR_TOPS, type EngineId, type EngineSpec } from '../data/engines';
import { clamp } from '../sim/math';

/** Overtones of the engine cycle that are computed. */
const ORDERS = 90;
const SHIFT_TIME = 0.07;

/** Gear for a speed relative to top speed, given the one in use. */
export function selectGear(gear: number, speed: number): number {
  let next = gear;
  while (next < GEAR_TOPS.length - 1 && speed > (GEAR_TOPS[next] ?? 1)) next++;
  while (next > 0 && speed < (GEAR_TOPS[next - 1] ?? 0) - DOWNSHIFT_MARGIN) next--;
  return next;
}

/** Revs per minute: proportional to speed within a gear, as in a real gearbox. */
export function engineRevs(spec: EngineSpec, gear: number, speed: number): number {
  const share = speed / (GEAR_TOPS[gear] ?? 1);
  return clamp(spec.redline * share, spec.idle, spec.redline * 1.06);
}

/**
 * Spectrum of one engine cycle (two crank turns). Every cylinder fires once per cycle, so the
 * strongest overtones are multiples of the cylinder count; uneven firing fills in the others,
 * which is what makes it sound like a car and not like a buzzer.
 */
function cycleWave(context: BaseAudioContext, { cylinders, roughness }: EngineSpec): PeriodicWave {
  const real = new Float32Array(ORDERS + 1);
  const imag = new Float32Array(ORDERS + 1);
  for (let order = 1; order <= ORDERS; order++) {
    const relative = order / cylinders;
    let level: number;
    if (order % cylinders === 0) level = 1 / relative ** 0.8;
    else if (order % (cylinders / 2) === 0) level = (0.8 * roughness) / relative ** 0.6;
    else level = (roughness * (0.12 + 0.2 * Math.abs(Math.sin(order * 12.9898)))) / (relative + 0.4);
    // Scattered phases: aligned ones would add up to one sharp click per cycle.
    const phase = order * order * 0.7;
    real[order] = level * Math.cos(phase);
    imag[order] = level * Math.sin(phase);
  }
  return new PeriodicWave(context, { real, imag });
}

function saturation(): Float32Array<ArrayBuffer> {
  return Float32Array.from({ length: 513 }, (_, i) => Math.tanh(((i - 256) / 256) * 2.2));
}

/** One running engine. */
export class EngineVoice {
  private readonly cylinders: OscillatorNode[];
  private readonly whistle: OscillatorNode;
  private readonly whistleGain: GainNode;
  private readonly intakeFilter: BiquadFilterNode;
  private readonly intakeGain: GainNode;
  private readonly resonances: BiquadFilterNode[];
  private readonly tone: BiquadFilterNode;
  private readonly shift: GainNode;
  private readonly gain: GainNode;
  private readonly pan: StereoPannerNode;
  private spec: EngineSpec = ENGINES.v8;
  private gear = 0;

  constructor(private readonly context: BaseAudioContext, output: AudioNode, noise: AudioBuffer, engine: EngineId) {
    const drive = new GainNode(context, { gain: 0.7 });
    const shaper = new WaveShaperNode(context, { curve: saturation() });
    this.resonances = [0, 1, 2].map(() => new BiquadFilterNode(context, { type: 'peaking', Q: 1.1 }));
    this.tone = new BiquadFilterNode(context, { type: 'lowpass', frequency: 800, Q: 0.6 });
    this.shift = new GainNode(context);
    this.gain = new GainNode(context, { gain: 0 });
    this.pan = new StereoPannerNode(context);
    let node: AudioNode = drive.connect(shaper);
    for (const filter of this.resonances) node = node.connect(filter);
    node.connect(this.tone).connect(this.shift).connect(this.gain).connect(this.pan).connect(output);

    // Two banks of cylinders, a hair apart: the sound moves instead of standing still.
    this.cylinders = [0, 7].map((detune) => new OscillatorNode(context, { detune, frequency: 20 }));
    for (const osc of this.cylinders) {
      osc.connect(drive);
      osc.start();
    }
    const air = new AudioBufferSourceNode(context, { buffer: noise, loop: true });
    this.intakeFilter = new BiquadFilterNode(context, { type: 'bandpass', frequency: 600, Q: 0.9 });
    this.intakeGain = new GainNode(context, { gain: 0 });
    air.connect(this.intakeFilter).connect(this.intakeGain).connect(this.shift);
    air.start(0, Math.random());
    this.whistle = new OscillatorNode(context, { frequency: 3000 });
    this.whistleGain = new GainNode(context, { gain: 0 });
    this.whistle.connect(this.whistleGain).connect(this.shift);
    this.whistle.start();
    this.setEngine(engine);
  }

  setEngine(engine: EngineId): void {
    this.spec = ENGINES[engine];
    const wave = cycleWave(this.context, this.spec);
    for (const osc of this.cylinders) osc.setPeriodicWave(wave);
    this.spec.resonances.forEach(([frequency, gain], i) => {
      const filter = this.resonances[i];
      if (!filter) return;
      filter.frequency.value = frequency;
      filter.gain.value = gain;
    });
  }

  /** `speed` is relative to top speed; `load` is 0..1: how hard the engine is pushing. */
  update(speed: number, load: number, volume: number, pan: number): void {
    const { spec } = this;
    const now = this.context.currentTime;
    const gear = selectGear(this.gear, speed);
    if (gear > this.gear && volume > 0) {
      // The brief cut of power of an up-shift
      this.shift.gain.cancelScheduledValues(now);
      this.shift.gain.setTargetAtTime(0.25, now, 0.012);
      this.shift.gain.setTargetAtTime(1, now + SHIFT_TIME, 0.02);
    }
    this.gear = gear;
    const revs = engineRevs(spec, gear, speed);
    const share = revs / spec.redline;
    for (const osc of this.cylinders) osc.frequency.setTargetAtTime(revs / 120, now, 0.035);
    this.tone.frequency.setTargetAtTime(spec.brightness * (0.22 + 0.33 * share + 0.45 * load), now, 0.06);
    this.intakeFilter.frequency.setTargetAtTime(400 + 1500 * share, now, 0.06);
    this.intakeGain.gain.setTargetAtTime(spec.intake * load * share, now, 0.08);
    this.whistle.frequency.setTargetAtTime(2200 + 3200 * share, now, 0.15);
    this.whistleGain.gain.setTargetAtTime(spec.whistle * load * share, now, 0.15);
    this.gain.gain.setTargetAtTime(volume * spec.level * (0.5 + 0.25 * load + 0.25 * share), now, 0.06);
    this.pan.pan.setTargetAtTime(pan, now, 0.05);
  }
}

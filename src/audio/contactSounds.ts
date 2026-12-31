import { AUDIO } from '../data/audio';
import { clamp } from '../sim/math';

/** Tyres of one car: squeal while sliding on tarmac, rumble on loose ground. */
export class TyreVoice {
  private readonly squeal: GainNode;
  private readonly rumble: GainNode;
  private readonly pan: StereoPannerNode;
  private readonly tones: { frequency: AudioParam; base: number }[] = [];

  constructor(private readonly context: BaseAudioContext, output: AudioNode, noise: AudioBuffer) {
    this.pan = new StereoPannerNode(context);
    this.pan.connect(output);
    this.squeal = new GainNode(context, { gain: 0 });
    this.rumble = new GainNode(context, { gain: 0 });
    this.squeal.connect(this.pan);
    this.rumble.connect(this.pan);

    const hiss = new AudioBufferSourceNode(context, { buffer: noise, loop: true });
    hiss.start(0, Math.random());
    // Rubber sticks and slips: a few narrow bands of noise, and a rough tone trembling with it.
    for (const [base, Q, gain] of [[820, 9, 1.6], [1240, 12, 1.5], [2100, 7, 0.7]] as const) {
      const band = new BiquadFilterNode(context, { type: 'bandpass', frequency: base, Q });
      hiss.connect(band).connect(new GainNode(context, { gain })).connect(this.squeal);
      this.tones.push({ frequency: band.frequency, base });
    }
    const tone = new OscillatorNode(context, { type: 'sawtooth', frequency: 790 });
    const tremble = new BiquadFilterNode(context, { type: 'lowpass', frequency: 45 });
    hiss.connect(tremble).connect(new GainNode(context, { gain: 900 })).connect(tone.frequency);
    const soften = new BiquadFilterNode(context, { type: 'bandpass', frequency: 1300, Q: 0.8 });
    tone.connect(soften).connect(new GainNode(context, { gain: 0.32 })).connect(this.squeal);
    tone.start();
    this.tones.push({ frequency: tone.frequency, base: 790 });

    const low = new BiquadFilterNode(context, { type: 'lowpass', frequency: 240, Q: 0.8 });
    hiss.connect(low).connect(new GainNode(context, { gain: 2.4 })).connect(this.rumble);
  }

  /** `slide` and `offRoad` are 0..1. */
  update(slide: number, offRoad: number, volume: number, pan: number): void {
    const now = this.context.currentTime;
    // Fast attack, slower release: short slides are still heard.
    this.squeal.gain.setTargetAtTime(slide * volume * AUDIO.skid, now, slide > 0 ? 0.025 : 0.09);
    this.rumble.gain.setTargetAtTime(offRoad * volume * AUDIO.rumble, now, 0.05);
    for (const { frequency, base } of this.tones) frequency.setTargetAtTime(base * (0.9 + 0.22 * slide), now, 0.06);
    this.pan.pan.setTargetAtTime(pan, now, 0.05);
  }
}

/** How strong a contact sounds, 0..1. Most contacts are light, and must be heard all the same. */
export function impactStrength(impact: number): number {
  return clamp(0.4 + 0.6 * Math.sqrt(Math.max(0, impact - 25) / AUDIO.loudImpact), 0, 1);
}

/** Resonances of bent sheet metal (Hz): unrelated to each other, or it would ring like a bell. */
const METAL = [870, 1390, 2130, 3170, 4480, 6350];
const WALL_METAL = [640, 1130, 1870, 2690, 3910, 5570];

/**
 * A hit between metal bodies: several tiny blows close together, each shaking the sheet metal,
 * with a dry crunch. No low pure tone, which would sound like a drum. Walls add some scraping.
 */
export function playImpact(
  context: BaseAudioContext,
  output: AudioNode,
  noise: AudioBuffer,
  { strength, wall, volume, pan }: { strength: number; wall: boolean; volume: number; pan: number },
): void {
  const now = context.currentTime;
  const bus = new StereoPannerNode(context, { pan });
  bus.connect(output);
  const level = volume * strength;
  /** A burst of noise through a filter: the sharper the filter, the more it rings. */
  const burst = (type: BiquadFilterType, frequency: number, Q: number, gain: number, start: number, length: number): void => {
    const source = new AudioBufferSourceNode(context, { buffer: noise });
    const envelope = new GainNode(context, { gain: 0 });
    envelope.gain.setValueAtTime(gain, start);
    envelope.gain.exponentialRampToValueAtTime(0.0008, start + length);
    source.connect(new BiquadFilterNode(context, { type, frequency, Q })).connect(envelope).connect(bus);
    source.start(start, Math.random() * 0.4, length);
  };

  const blows = 2 + Math.round(3 * strength);
  for (let blow = 0; blow < blows; blow++) {
    const start = now + (blow === 0 ? 0 : 0.012 + blow * 0.022 + Math.random() * 0.016);
    const force = level * 0.72 ** blow;
    burst('highpass', 1500, 0.7, force * 0.75, start, 0.03 + 0.03 * strength);
    (wall ? WALL_METAL : METAL).forEach((frequency, i) => {
      const detuned = frequency * (0.93 + 0.14 * Math.random());
      burst('bandpass', detuned, 16, force * (2.6 - 0.22 * i), start, (0.07 + 0.13 * strength) * (wall ? 1.3 : 1));
    });
  }
  // The weight of the cars: short and without a pitch.
  burst('lowpass', 420, 0.5, level * 0.9, now, 0.05);
  if (wall) burst('bandpass', 3600, 1.2, level * 0.45, now + 0.03, 0.16 + 0.24 * strength);
}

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

/** A hit: a low thud, a crunch and, against a wall, a metallic ring with some scraping. */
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
  const fading = (gain: number, length: number): GainNode => {
    const node = new GainNode(context, { gain });
    node.gain.setValueAtTime(gain, now);
    node.gain.exponentialRampToValueAtTime(0.0008, now + length);
    node.connect(bus);
    return node;
  };
  const crackle = (type: BiquadFilterType, frequency: number, gain: number, length: number): void => {
    const source = new AudioBufferSourceNode(context, { buffer: noise });
    source.connect(new BiquadFilterNode(context, { type, frequency, Q: 0.8 })).connect(fading(gain, length));
    source.start(now, Math.random() * 0.4, length);
  };

  const thud = new OscillatorNode(context, { frequency: 170 });
  thud.frequency.setValueAtTime(wall ? 150 : 190, now);
  thud.frequency.exponentialRampToValueAtTime(48, now + 0.14);
  thud.connect(fading(level, 0.2 + 0.12 * strength));
  thud.start(now);
  thud.stop(now + 0.35);

  crackle('bandpass', 1500, level * 1.1, 0.07 + 0.09 * strength);
  if (wall) crackle('highpass', 2800, level * 0.35, 0.18 + 0.25 * strength);
  // Unrelated overtones: struck metal, not a musical note.
  for (const frequency of wall ? [410, 655, 1130, 1790] : [560, 930]) {
    const ring = new OscillatorNode(context, { type: 'triangle', frequency: frequency * (0.96 + 0.08 * Math.random()) });
    const length = wall ? 0.3 : 0.1;
    ring.connect(fading(level * 0.16, length));
    ring.start(now);
    ring.stop(now + length);
  }
}

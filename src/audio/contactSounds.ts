import { AUDIO } from '../data/audio';
import { IMPACTS, type ImpactId } from '../data/impacts';
import { clamp } from '../sim/math';
import { renderImpact } from './impactSound';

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

/** Different crashes of each kind, so that two in a row never sound the same. */
const VARIANTS = 5;

/** Plays crashes computed in advance. */
export class ImpactPlayer {
  private samples: { car: AudioBuffer[]; wall: AudioBuffer[] };

  constructor(private readonly context: BaseAudioContext, private readonly output: AudioNode, id: ImpactId) {
    this.samples = this.render(id);
  }

  setCharacter(id: ImpactId): void {
    this.samples = this.render(id);
  }

  play({ strength, wall, volume, pan }: { strength: number; wall: boolean; volume: number; pan: number }, output = this.output): void {
    const { context } = this;
    const now = context.currentTime;
    const choices = wall ? this.samples.wall : this.samples.car;
    const buffer = choices[Math.floor(Math.random() * choices.length)] ?? null;
    // Stronger hits are slower and heavier, brighter, and take longer to settle.
    const source = new AudioBufferSourceNode(context, { buffer, playbackRate: 1.22 - 0.26 * strength + 0.12 * Math.random() });
    const tone = new BiquadFilterNode(context, { type: 'lowpass', frequency: 1800 * 8 ** strength, Q: 0.3 });
    const envelope = new GainNode(context, { gain: volume * strength ** 1.4 });
    envelope.gain.setTargetAtTime(0, now + 0.03 + 0.2 * strength, 0.03 + 0.12 * strength);
    source.connect(tone).connect(envelope).connect(new StereoPannerNode(context, { pan })).connect(output);
    source.start(now);
  }

  private render(id: ImpactId): { car: AudioBuffer[]; wall: AudioBuffer[] } {
    const { sampleRate } = this.context;
    const kind = (wall: boolean): AudioBuffer[] =>
      Array.from({ length: VARIANTS }, (_, i) => {
        const data = renderImpact(sampleRate, IMPACTS[id], wall, i + (wall ? 101 : 1));
        const buffer = new AudioBuffer({ length: data.length, sampleRate });
        buffer.copyToChannel(data, 0);
        return buffer;
      });
    return { car: kind(false), wall: kind(true) };
  }
}

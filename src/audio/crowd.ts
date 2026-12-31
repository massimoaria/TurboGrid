import { AUDIO } from '../data/audio';

/** The people in the stands: a murmur always there, which swells into a cheer. */
export class Crowd {
  private readonly level: GainNode;
  private readonly bright: BiquadFilterNode;
  private readonly cheerGain: GainNode;

  constructor(private readonly context: BaseAudioContext, output: AudioNode, noise: AudioBuffer) {
    this.level = new GainNode(context, { gain: 0 });
    this.cheerGain = new GainNode(context, { gain: 0 });
    this.bright = new BiquadFilterNode(context, { type: 'lowpass', frequency: 1500 });
    this.bright.connect(this.level).connect(output);
    this.cheerGain.connect(output);
    // Voices are bands around the vowels, each coming and going at its own pace.
    const voices: readonly (readonly [band: number, Q: number, gain: number, pace: number, pan: number])[] = [
      [420, 2.2, 0.9, 0.31, -0.5], [640, 2.8, 0.8, 0.47, 0.4], [980, 3, 0.55, 0.73, -0.2], [1500, 2.6, 0.32, 1.1, 0.6], [2300, 2, 0.14, 1.7, 0],
    ];
    voices.forEach(([frequency, Q, gain, pace, pan], i) => {
      const source = new AudioBufferSourceNode(context, { buffer: noise, loop: true, playbackRate: 0.83 + i * 0.09 });
      const band = new BiquadFilterNode(context, { type: 'bandpass', frequency, Q });
      const swell = new GainNode(context, { gain });
      const slow = new OscillatorNode(context, { frequency: pace });
      slow.connect(new GainNode(context, { gain: gain * 0.35 })).connect(swell.gain);
      const place = new StereoPannerNode(context, { pan });
      source.connect(band).connect(swell).connect(place);
      place.connect(this.bright);
      // Cheering is the same people, higher and louder
      const high = new BiquadFilterNode(context, { type: 'bandpass', frequency: frequency * 1.45, Q });
      source.connect(high).connect(new GainNode(context, { gain })).connect(this.cheerGain);
      source.start(0, i * 0.17);
      slow.start();
    });
  }

  /** `excitement` is 0..1. */
  update(excitement: number): void {
    const now = this.context.currentTime;
    this.level.gain.setTargetAtTime(AUDIO.crowd * (0.55 + 0.45 * excitement), now, 0.4);
    this.bright.frequency.setTargetAtTime(1300 + 1500 * excitement, now, 0.4);
  }

  /** `strength` is 0..1. */
  cheer(strength: number): void {
    const now = this.context.currentTime;
    const { gain } = this.cheerGain;
    gain.cancelScheduledValues(now);
    gain.setTargetAtTime(AUDIO.cheer * strength, now, 0.12);
    gain.setTargetAtTime(0, now + 0.4 + 1.6 * strength, 0.35 + 0.6 * strength);
  }
}

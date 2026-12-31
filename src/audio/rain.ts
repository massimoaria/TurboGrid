import { AUDIO } from '../data/audio';

/** Rain on the ground: a steady hiss, and drops drumming closer. */
export class Rain {
  private readonly level: GainNode;

  constructor(private readonly context: BaseAudioContext, output: AudioNode, noise: AudioBuffer) {
    this.level = new GainNode(context, { gain: 0 });
    this.level.connect(output);
    for (const [type, frequency, Q, gain, rate] of [['highpass', 2600, 0.5, 0.5, 1], ['bandpass', 900, 0.7, 0.55, 0.61], ['lowpass', 260, 0.7, 0.5, 0.37]] as const) {
      const source = new AudioBufferSourceNode(context, { buffer: noise, loop: true, playbackRate: rate });
      source.connect(new BiquadFilterNode(context, { type, frequency, Q })).connect(new GainNode(context, { gain })).connect(this.level);
      source.start();
    }
  }

  /** `rain` is 0..1. */
  update(rain: number): void {
    this.level.gain.setTargetAtTime(AUDIO.rain * rain, this.context.currentTime, 0.3);
  }
}

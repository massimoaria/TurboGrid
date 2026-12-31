const GEARS = 6;

/** Pitch of an engine (Hz) from speed relative to top speed: it climbs in each gear, then drops. */
export function enginePitch(relativeSpeed: number): number {
  const position = Math.max(0, relativeSpeed) * GEARS;
  const gear = Math.min(GEARS - 1, Math.floor(position));
  const within = position - gear;
  const revs = gear === 0 ? 0.3 + 0.7 * within : 0.62 + 0.38 * within;
  return 55 + revs * (150 + gear * 14);
}

/** One running engine: three detuned oscillators through a filter that opens with the throttle. */
export class EngineVoice {
  private readonly oscillators: { node: OscillatorNode; ratio: number }[];
  private readonly filter: BiquadFilterNode;
  private readonly gain: GainNode;
  private readonly pan: StereoPannerNode;

  constructor(private readonly context: BaseAudioContext, output: AudioNode) {
    this.filter = new BiquadFilterNode(context, { type: 'lowpass', frequency: 600, Q: 1.5 });
    this.gain = new GainNode(context, { gain: 0 });
    this.pan = new StereoPannerNode(context);
    this.filter.connect(this.gain).connect(this.pan).connect(output);
    this.oscillators = (
      [
        ['sawtooth', 1],
        ['sawtooth', 1.008],
        ['square', 0.5],
      ] as const
    ).map(([type, ratio]) => {
      const node = new OscillatorNode(context, { type, frequency: 60 * ratio });
      node.connect(this.filter);
      node.start();
      return { node, ratio };
    });
  }

  /** `load` is 0..1: how hard the engine is pushing. */
  update(relativeSpeed: number, load: number, volume: number, pan: number): void {
    const now = this.context.currentTime;
    const pitch = enginePitch(relativeSpeed);
    for (const { node, ratio } of this.oscillators) node.frequency.setTargetAtTime(pitch * ratio, now, 0.03);
    this.filter.frequency.setTargetAtTime(350 + pitch * 2 + load * 1400, now, 0.05);
    this.gain.gain.setTargetAtTime(volume * (0.55 + 0.45 * load), now, 0.06);
    this.pan.pan.setTargetAtTime(pan, now, 0.05);
  }
}

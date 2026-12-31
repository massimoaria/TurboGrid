import { MUSIC } from '../data/music';
import { createNoise } from './noise';

const STEPS = 16;
const STEP = 60 / MUSIC.bpm / 4;
/** Notes are scheduled this far ahead, so a slow frame does not break the rhythm (s). */
const AHEAD = 0.25;

const frequency = (midi: number): number => 440 * 2 ** ((midi - 69) / 12);

/** Plays the tune in a loop, one step at a time. */
export class Music {
  private readonly noise: AudioBuffer;
  private step = 0;
  private nextTime = 0;

  constructor(private readonly context: BaseAudioContext, private readonly output: AudioNode) {
    this.noise = createNoise(context);
  }

  /** Call every frame. `until` can be set further ahead to render offline. */
  schedule(until = this.context.currentTime + AHEAD): void {
    // After a silence, start again from now instead of rushing through what was missed.
    if (this.nextTime < this.context.currentTime) this.nextTime = this.context.currentTime + 0.05;
    while (this.nextTime < until) {
      this.play(this.step, this.nextTime);
      this.step = (this.step + 1) % (MUSIC.chords.length * STEPS);
      this.nextTime += STEP;
    }
  }

  private play(position: number, time: number): void {
    const bar = Math.floor(position / STEPS);
    const s = position % STEPS;
    const [root, third] = MUSIC.chords[bar] ?? MUSIC.chords[0];

    if (MUSIC.kick[s]) this.kick(time);
    if (MUSIC.snare[s]) this.hit(time, 1800, 0.13, 0.32);
    if (MUSIC.hat[s]) this.hit(time, 8000, 0.035, 0.16);

    const bass = MUSIC.bass[s];
    if (bass) this.note('sawtooth', root - 12 + (bass === 2 ? 12 : 0), time, STEP * 0.9, 0.34, 420);
    const tone = MUSIC.arpeggio[s] ?? -1;
    if (tone >= 0) {
      const interval = [0, third, 7, 12][tone] ?? 0;
      this.note('square', root + 24 + interval, time, STEP * 0.7, 0.07, 2200);
    }
    for (const [b, at, midi, length] of MUSIC.melody) {
      if (b === bar && at === s) this.note('triangle', midi, time, STEP * length * 0.95, 0.3, 5000);
    }
  }

  private note(type: OscillatorType, midi: number, time: number, length: number, level: number, cutoff: number): void {
    const osc = new OscillatorNode(this.context, { type, frequency: frequency(midi) });
    const filter = new BiquadFilterNode(this.context, { type: 'lowpass', frequency: cutoff });
    const gain = new GainNode(this.context, { gain: 0 });
    gain.gain.setValueAtTime(0, time);
    gain.gain.linearRampToValueAtTime(level, time + 0.008);
    gain.gain.setTargetAtTime(level * 0.6, time + 0.02, 0.08);
    gain.gain.setTargetAtTime(0, time + length, 0.03);
    osc.connect(filter).connect(gain).connect(this.output);
    osc.start(time);
    osc.stop(time + length + 0.2);
  }

  private kick(time: number): void {
    const osc = new OscillatorNode(this.context, { frequency: 140 });
    const gain = new GainNode(this.context, { gain: 0.75 });
    osc.frequency.setValueAtTime(140, time);
    osc.frequency.exponentialRampToValueAtTime(42, time + 0.12);
    gain.gain.setValueAtTime(0.75, time);
    gain.gain.exponentialRampToValueAtTime(0.001, time + 0.22);
    osc.connect(gain).connect(this.output);
    osc.start(time);
    osc.stop(time + 0.25);
  }

  private hit(time: number, cutoff: number, length: number, level: number): void {
    const source = new AudioBufferSourceNode(this.context, { buffer: this.noise });
    const filter = new BiquadFilterNode(this.context, { type: 'highpass', frequency: cutoff });
    const gain = new GainNode(this.context, { gain: level });
    gain.gain.setValueAtTime(level, time);
    gain.gain.exponentialRampToValueAtTime(0.001, time + length);
    source.connect(filter).connect(gain).connect(this.output);
    source.start(time, Math.random() * 0.5, length + 0.02);
  }
}

/**
 * Audio Engine — Web Audio API synthesis.
 * Keeps all AudioContext usage here; driven by React component via public methods.
 *
 * KIT PRESETS:
 * - CLASSIC: punchy kick, crisp snare, tight hat
 * - LO-FI:   sub kick, filtered/vinyl snare, dusty hat
 * - 808:     long sub kick, punchy snare, open hat
 * - CLEAN:   clean sine kick, tight clap, bright hat
 *
 * KNOBS (all normalized 0–1):
 * - TONE (0–1): lowpass filter cutoff for melody + drum brightness
 * - LENGTH (0–1): melody note sustain / drum decay multiplier
 * - SPACE (0–1): master reverb wet mix
 */

import { SCALE_ROWS_TOP_TO_BOTTOM } from './scale';

export type KitName = 'CLASSIC' | 'LO-FI' | '808' | 'CLEAN';
export const KIT_NAMES: KitName[] = ['CLASSIC', 'LO-FI', '808', 'CLEAN'];

export interface KitParams {
  kickFreq: number;      // start freq for pitch envelope
  kickFreqEnd: number;   // end freq
  kickDecay: number;     // amplitude decay time (s)
  snareDecay: number;
  hatDecay: number;
  clapDecay: number;
  melodyWaveform: OscillatorType;
  melodyFilter: number;  // base cutoff Hz
  drumHighpass: number;  // snare/hat high-pass Hz
}

const KITS: Record<KitName, KitParams> = {
  'CLASSIC': {
    kickFreq: 150, kickFreqEnd: 50, kickDecay: 0.4,
    snareDecay: 0.18, hatDecay: 0.06, clapDecay: 0.12,
    melodyWaveform: 'triangle', melodyFilter: 2000,
    drumHighpass: 200,
  },
  'LO-FI': {
    kickFreq: 80, kickFreqEnd: 30, kickDecay: 0.55,
    snareDecay: 0.25, hatDecay: 0.05, clapDecay: 0.15,
    melodyWaveform: 'sine', melodyFilter: 800,
    drumHighpass: 120,
  },
  '808': {
    kickFreq: 60, kickFreqEnd: 30, kickDecay: 0.8,
    snareDecay: 0.2, hatDecay: 0.12, clapDecay: 0.1,
    melodyWaveform: 'sawtooth', melodyFilter: 1200,
    drumHighpass: 150,
  },
  'CLEAN': {
    kickFreq: 200, kickFreqEnd: 60, kickDecay: 0.3,
    snareDecay: 0.12, hatDecay: 0.04, clapDecay: 0.1,
    melodyWaveform: 'square', melodyFilter: 3000,
    drumHighpass: 300,
  },
};

export class AudioEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private reverbNode: ConvolverNode | null = null;
  private reverbGain: GainNode | null = null;
  private dryGain: GainNode | null = null;
  private kit: KitName = 'CLASSIC';
  private tone: number = 0.6;   // 0-1
  private length: number = 0.5; // 0-1
  private space: number = 0.2;  // 0-1

  /** Must be called on a user gesture (e.g. PLAY button click). */
  async ensureContext(): Promise<AudioContext> {
    if (!this.ctx) {
      this.ctx = new AudioContext();
      await this.setupGraph();
    }
    if (this.ctx.state === 'suspended') {
      await this.ctx.resume();
    }
    return this.ctx;
  }

  private async setupGraph() {
    if (!this.ctx) return;
    this.masterGain = this.ctx.createGain();
    this.masterGain.gain.value = 0.8;

    // Reverb chain
    this.reverbNode = await this.buildReverb(this.ctx);
    this.reverbGain = this.ctx.createGain();
    this.reverbGain.gain.value = this.space;
    this.dryGain = this.ctx.createGain();
    this.dryGain.gain.value = 1 - this.space;

    // masterGain -> dryGain + reverbGain -> destination
    this.masterGain.connect(this.dryGain);
    this.masterGain.connect(this.reverbGain);
    this.reverbGain.connect(this.reverbNode);
    this.dryGain.connect(this.ctx.destination);
    this.reverbNode.connect(this.ctx.destination);
  }

  private async buildReverb(ctx: AudioContext): Promise<ConvolverNode> {
    const conv = ctx.createConvolver();
    // Synthesize a simple impulse response (exponential decay)
    const sampleRate = ctx.sampleRate;
    const duration = 1.5; // seconds
    const decay = 3.0;
    const length = Math.floor(sampleRate * duration);
    const ir = ctx.createBuffer(2, length, sampleRate);
    for (let c = 0; c < 2; c++) {
      const data = ir.getChannelData(c);
      for (let i = 0; i < length; i++) {
        data[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / length, decay);
      }
    }
    conv.buffer = ir;
    return conv;
  }

  get currentTime(): number {
    return this.ctx?.currentTime ?? 0;
  }

  setVolume(vol: number) {
    // vol: 0-1
    if (this.masterGain) {
      this.masterGain.gain.setTargetAtTime(vol * 0.9, this.ctx!.currentTime, 0.01);
    }
  }

  setKit(kit: KitName) {
    this.kit = kit;
  }

  setTone(t: number) { this.tone = Math.max(0, Math.min(1, t)); }
  setLength(l: number) { this.length = Math.max(0, Math.min(1, l)); }

  setSpace(s: number) {
    this.space = Math.max(0, Math.min(1, s));
    if (this.reverbGain && this.dryGain && this.ctx) {
      const now = this.ctx.currentTime;
      this.reverbGain.gain.setTargetAtTime(this.space * 0.8, now, 0.05);
      this.dryGain.gain.setTargetAtTime(1 - this.space * 0.4, now, 0.05);
    }
  }

  private connect(node: AudioNode) {
    if (this.masterGain) node.connect(this.masterGain);
    else if (this.ctx) node.connect(this.ctx.destination);
  }

  /** Schedule a KICK at time `t`. */
  scheduleKick(t: number) {
    if (!this.ctx) return;
    const params = KITS[this.kit];
    const decay = params.kickDecay * (0.5 + this.length);

    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(params.kickFreq, t);
    osc.frequency.exponentialRampToValueAtTime(params.kickFreqEnd, t + decay * 0.8);
    gain.gain.setValueAtTime(1.0, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + decay);
    osc.connect(gain);
    this.connect(gain);
    osc.start(t);
    osc.stop(t + decay + 0.05);

    // Sub layer for fatness
    const sub = this.ctx.createOscillator();
    const subGain = this.ctx.createGain();
    sub.type = 'sine';
    sub.frequency.setValueAtTime(params.kickFreq * 0.5, t);
    sub.frequency.exponentialRampToValueAtTime(params.kickFreqEnd * 0.5, t + decay * 0.5);
    subGain.gain.setValueAtTime(0.5, t);
    subGain.gain.exponentialRampToValueAtTime(0.001, t + decay * 0.6);
    sub.connect(subGain);
    this.connect(subGain);
    sub.start(t);
    sub.stop(t + decay * 0.7);
  }

  /** Schedule a SNARE at time `t`. */
  scheduleSnare(t: number) {
    if (!this.ctx) return;
    const params = KITS[this.kit];
    const decay = params.snareDecay * (0.5 + this.length * 0.5);

    // Noise burst
    const bufferSize = Math.floor(this.ctx.sampleRate * decay);
    const noiseBuffer = this.ctx.createBuffer(1, bufferSize, this.ctx.sampleRate);
    const data = noiseBuffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) data[i] = Math.random() * 2 - 1;

    const noise = this.ctx.createBufferSource();
    noise.buffer = noiseBuffer;

    const hp = this.ctx.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.value = params.drumHighpass;

    // Tone shaping with TONE knob
    const filterFreq = 500 + this.tone * 3000;
    const bp = this.ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = filterFreq;
    bp.Q.value = 1.5;

    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.7, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + decay);

    noise.connect(hp);
    hp.connect(bp);
    bp.connect(gain);
    this.connect(gain);

    // Tonal body (short sine for snap)
    const body = this.ctx.createOscillator();
    const bodyGain = this.ctx.createGain();
    body.type = 'triangle';
    body.frequency.value = 200 + this.tone * 100;
    bodyGain.gain.setValueAtTime(0.4, t);
    bodyGain.gain.exponentialRampToValueAtTime(0.001, t + decay * 0.4);
    body.connect(bodyGain);
    this.connect(bodyGain);

    noise.start(t);
    noise.stop(t + decay + 0.02);
    body.start(t);
    body.stop(t + decay * 0.5);
  }

  /** Schedule a HAT (hi-hat) at time `t`. */
  scheduleHat(t: number) {
    if (!this.ctx) return;
    const params = KITS[this.kit];
    const decay = params.hatDecay * (0.5 + this.length * 0.3);

    const bufferSize = Math.floor(this.ctx.sampleRate * 0.1);
    const noiseBuffer = this.ctx.createBuffer(1, bufferSize, this.ctx.sampleRate);
    const data = noiseBuffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) data[i] = Math.random() * 2 - 1;

    const noise = this.ctx.createBufferSource();
    noise.buffer = noiseBuffer;

    const hp = this.ctx.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.value = 8000 - this.tone * 4000; // TONE: darker = lower cutoff

    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.4, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + decay);

    noise.connect(hp);
    hp.connect(gain);
    this.connect(gain);
    noise.start(t);
    noise.stop(t + decay + 0.01);
  }

  /** Schedule a CLAP at time `t`. */
  scheduleClap(t: number) {
    if (!this.ctx) return;
    const params = KITS[this.kit];
    const decay = params.clapDecay * (0.5 + this.length * 0.5);

    // Multiple noise bursts staggered 8-12ms for a clap transient
    const offsets = [0, 0.008, 0.016, 0.024];
    for (const offset of offsets) {
      const bufferSize = Math.floor(this.ctx.sampleRate * 0.04);
      const noiseBuffer = this.ctx.createBuffer(1, bufferSize, this.ctx.sampleRate);
      const data = noiseBuffer.getChannelData(0);
      for (let i = 0; i < bufferSize; i++) data[i] = Math.random() * 2 - 1;

      const noise = this.ctx.createBufferSource();
      noise.buffer = noiseBuffer;

      const bp = this.ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.value = 1000 + this.tone * 2000;
      bp.Q.value = 0.5;

      const gain = this.ctx.createGain();
      const startT = t + offset;
      gain.gain.setValueAtTime(0.0, startT);
      gain.gain.linearRampToValueAtTime(0.5, startT + 0.002);
      gain.gain.exponentialRampToValueAtTime(0.001, startT + decay);

      noise.connect(bp);
      bp.connect(gain);
      this.connect(gain);
      noise.start(startT);
      noise.stop(startT + decay + 0.01);
    }
  }

  /** Schedule a MELODY note at time `t`. rowIndex: 0=lowest, 5=highest (visual top). */
  scheduleMelody(t: number, rowIndex: number) {
    if (!this.ctx) return;
    const params = KITS[this.kit];

    // SCALE_ROWS_TOP_TO_BOTTOM[0] = highest note visually, index 0 in melody = lowest
    // rowIndex 0 = lowest frequency = DEFAULT_SCALE[0]
    const scaleNote = SCALE_ROWS_TOP_TO_BOTTOM[SCALE_ROWS_TOP_TO_BOTTOM.length - 1 - rowIndex];
    const freq = scaleNote.freq;

    const noteDuration = 0.05 + this.length * 0.5; // 50ms to 550ms
    const filterCutoff = 200 + this.tone * (params.melodyFilter - 200);

    const osc = this.ctx.createOscillator();
    osc.type = params.melodyWaveform;
    osc.frequency.value = freq;

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = filterCutoff;
    filter.Q.value = 1.0;

    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.0, t);
    gain.gain.linearRampToValueAtTime(0.4, t + 0.005); // fast attack
    gain.gain.setValueAtTime(0.4, t + noteDuration * 0.7);
    gain.gain.exponentialRampToValueAtTime(0.001, t + noteDuration + 0.01);

    osc.connect(filter);
    filter.connect(gain);
    this.connect(gain);
    osc.start(t);
    osc.stop(t + noteDuration + 0.05);
  }

  close() {
    this.ctx?.close();
    this.ctx = null;
    this.masterGain = null;
    this.reverbNode = null;
    this.reverbGain = null;
    this.dryGain = null;
  }
}

// Singleton for the app
let engineInstance: AudioEngine | null = null;
export function getEngine(): AudioEngine {
  if (!engineInstance) engineInstance = new AudioEngine();
  return engineInstance;
}

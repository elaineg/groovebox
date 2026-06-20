/**
 * Lookahead scheduler — "A Tale of Two Clocks" pattern.
 *
 * A setInterval tick fires every ~25ms and looks ahead ~100ms to schedule
 * upcoming audio events via AudioContext.currentTime (precise).
 * Sound is NEVER triggered directly inside the interval callback — it schedules
 * osc.start(time) with a future AudioContext time.
 *
 * The playhead reads currentTime from the AudioContext and computes which step
 * is currently sounding via requestAnimationFrame (not a separate timer), so
 * audio + visual stay locked.
 */

import { stepTime, barDuration, swingFraction, STEPS } from './timing';
import { getEngine } from './audioEngine';
import type { Pattern } from './patterns';
import type { KitName } from './audioEngine';

const LOOKAHEAD_MS = 100;  // how far ahead to schedule (ms)
const INTERVAL_MS  = 25;   // scheduler poll interval (ms)

type StepCallback = (step: number) => void;

/** External ref-based store so React can subscribe without closure staleness. */
export interface SchedulerState {
  isPlaying: boolean;
  currentStep: number;
}

let _state: SchedulerState = { isPlaying: false, currentStep: -1 };
const _listeners: Set<() => void> = new Set();

function notify() {
  _listeners.forEach(fn => fn());
}

function setState(patch: Partial<SchedulerState>) {
  _state = { ..._state, ...patch };
  notify();
}

export function getSchedulerState(): SchedulerState {
  return _state;
}

export function subscribeScheduler(fn: () => void): () => void {
  _listeners.add(fn);
  return () => _listeners.delete(fn);
}

// ---- Scheduler internals ----

let intervalId: ReturnType<typeof setInterval> | null = null;
let barStartTime: number = 0;
let nextStep: number = 0;
let _bpm: number = 100;
let _swing: number = 0;  // 0–60 (percentage)
let _pattern: Pattern | null = null;
let _kit: KitName = 'CLASSIC';
let _tone: number = 0.6;
let _length: number = 0.5;
let _space: number = 0.2;

// rAF loop for playhead sync
let rafId: number | null = null;

/** Queue of scheduled steps: { step, audioTime }[] — used by rAF to read current step */
interface ScheduledNote {
  step: number;
  audioTime: number; // when this step starts playing
}
let noteQueue: ScheduledNote[] = [];

function scheduleStep(step: number, audioTime: number) {
  if (!_pattern) return;
  const engine = getEngine();

  if (_pattern.drums.KICK[step])  engine.scheduleKick(audioTime);
  if (_pattern.drums.SNARE[step]) engine.scheduleSnare(audioTime);
  if (_pattern.drums.HAT[step])   engine.scheduleHat(audioTime);
  if (_pattern.drums.CLAP[step])  engine.scheduleClap(audioTime);
  if (_pattern.melody[step] !== null) {
    engine.scheduleMelody(audioTime, _pattern.melody[step]!);
  }

  noteQueue.push({ step, audioTime });
}

function schedulerTick() {
  const engine = getEngine();
  const now = engine.currentTime;
  const lookaheadSeconds = LOOKAHEAD_MS / 1000;
  const sd = (60 / _bpm) / 4;
  const swing = swingFraction(_swing);

  while (true) {
    const noteTime = stepTime(barStartTime, nextStep, _bpm, swing);
    if (noteTime > now + lookaheadSeconds) break;

    scheduleStep(nextStep, noteTime);
    nextStep++;

    if (nextStep >= STEPS) {
      // Advance bar start — always integer multiple of barDuration for tight loops
      barStartTime += barDuration(_bpm);
      nextStep = 0;
    }
  }
}

function startRaf() {
  if (rafId !== null) return;

  function frame() {
    if (!_state.isPlaying) {
      rafId = null;
      return;
    }
    const engine = getEngine();
    const now = engine.currentTime;

    // Purge past notes
    noteQueue = noteQueue.filter(n => n.audioTime + (60 / _bpm) / 4 > now);

    // Find the most recently started step
    let currentStep = -1;
    for (const n of noteQueue) {
      if (n.audioTime <= now + 0.01) { // small tolerance
        if (currentStep === -1 || n.step > currentStep || (currentStep > 8 && n.step < 4)) {
          // Handle wrapping: if currentStep is near end and n.step is near 0 (new bar)
          currentStep = n.step;
        }
      }
    }

    if (currentStep !== _state.currentStep) {
      setState({ currentStep });
    }

    rafId = requestAnimationFrame(frame);
  }

  rafId = requestAnimationFrame(frame);
}

export async function startPlayback(
  pattern: Pattern,
  bpm: number,
  swing: number,
  kit: KitName,
  tone: number,
  length: number,
  space: number,
) {
  if (_state.isPlaying) return;

  _pattern = pattern;
  _bpm = bpm;
  _swing = swing;
  _kit = kit;
  _tone = tone;
  _length = length;
  _space = space;

  const engine = getEngine();
  const ctx = await engine.ensureContext();
  engine.setKit(kit);
  engine.setTone(tone);
  engine.setLength(length);
  engine.setSpace(space);

  barStartTime = ctx.currentTime + 0.1; // small pre-roll so first note has time to schedule
  nextStep = 0;
  noteQueue = [];

  setState({ isPlaying: true, currentStep: 0 });

  intervalId = setInterval(schedulerTick, INTERVAL_MS);
  startRaf();
}

export function stopPlayback() {
  if (intervalId !== null) {
    clearInterval(intervalId);
    intervalId = null;
  }
  if (rafId !== null) {
    cancelAnimationFrame(rafId);
    rafId = null;
  }
  noteQueue = [];
  setState({ isPlaying: false, currentStep: -1 });
}

/** Update pattern live (takes effect next bar start). */
export function updatePattern(pattern: Pattern) {
  _pattern = pattern;
}

/** Update BPM live. The scheduler recalculates on the next tick. */
export function updateBpm(bpm: number) {
  _bpm = bpm;
}

export function updateSwing(swing: number) {
  _swing = swing;
}

export function updateVolume(vol: number) {
  getEngine().setVolume(vol);
}

export function updateTone(t: number) {
  _tone = t;
  getEngine().setTone(t);
}

export function updateLength(l: number) {
  _length = l;
  getEngine().setLength(l);
}

export function updateSpace(s: number) {
  _space = s;
  getEngine().setSpace(s);
}

export function updateKit(kit: KitName) {
  _kit = kit;
  getEngine().setKit(kit);
}

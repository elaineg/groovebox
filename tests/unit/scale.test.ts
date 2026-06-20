/**
 * Unit tests for lib/scale.ts
 */
import { describe, it, expect } from 'vitest';
import {
  midiToFreq, buildScale, DEFAULT_SCALE, SCALE_ROWS_TOP_TO_BOTTOM
} from '../../lib/scale';

describe('midiToFreq', () => {
  it('A4 (midi 69) = 440 Hz', () => {
    expect(midiToFreq(69)).toBeCloseTo(440, 4);
  });
  it('A3 (midi 57) = 220 Hz', () => {
    expect(midiToFreq(57)).toBeCloseTo(220, 4);
  });
  it('C4 (midi 60) ≈ 261.63 Hz', () => {
    expect(midiToFreq(60)).toBeCloseTo(261.63, 0);
  });
  it('frequency increases with MIDI number', () => {
    for (let m = 48; m < 84; m++) {
      expect(midiToFreq(m + 1)).toBeGreaterThan(midiToFreq(m));
    }
  });
});

describe('DEFAULT_SCALE (C4 minor pentatonic, 6 notes)', () => {
  it('has exactly 6 notes', () => {
    expect(DEFAULT_SCALE).toHaveLength(6);
  });
  it('is ordered ascending by frequency', () => {
    for (let i = 1; i < DEFAULT_SCALE.length; i++) {
      expect(DEFAULT_SCALE[i].freq).toBeGreaterThan(DEFAULT_SCALE[i - 1].freq);
    }
  });
  it('first note is C4 (midi 60)', () => {
    expect(DEFAULT_SCALE[0].midi).toBe(60);
    expect(DEFAULT_SCALE[0].label).toBe('C');
  });
  it('contains only minor pentatonic intervals from C (0,3,5,7,10)', () => {
    const intervals = [0, 3, 5, 7, 10];
    for (let i = 0; i < DEFAULT_SCALE.length; i++) {
      const semitones = DEFAULT_SCALE[i].midi - 60;
      // Allow octave wrap: check semitones % 12 is in intervals
      expect(intervals).toContain(semitones % 12);
    }
  });
  it('all notes have positive frequencies', () => {
    DEFAULT_SCALE.forEach(n => expect(n.freq).toBeGreaterThan(0));
  });
  it('labels match expected C minor pentatonic notes', () => {
    const expectedLabels = ['C', 'Eb', 'F', 'G', 'Bb', 'C'];
    expect(DEFAULT_SCALE.map(n => n.label)).toEqual(expectedLabels);
  });
});

describe('SCALE_ROWS_TOP_TO_BOTTOM', () => {
  it('is the reverse of DEFAULT_SCALE (highest pitch at index 0)', () => {
    expect(SCALE_ROWS_TOP_TO_BOTTOM).toHaveLength(DEFAULT_SCALE.length);
    expect(SCALE_ROWS_TOP_TO_BOTTOM[0].midi).toBe(
      DEFAULT_SCALE[DEFAULT_SCALE.length - 1].midi
    );
    expect(SCALE_ROWS_TOP_TO_BOTTOM[SCALE_ROWS_TOP_TO_BOTTOM.length - 1].midi).toBe(
      DEFAULT_SCALE[0].midi
    );
  });
  it('is ordered descending by frequency (top visual row = highest pitch)', () => {
    for (let i = 1; i < SCALE_ROWS_TOP_TO_BOTTOM.length; i++) {
      expect(SCALE_ROWS_TOP_TO_BOTTOM[i].freq).toBeLessThan(
        SCALE_ROWS_TOP_TO_BOTTOM[i - 1].freq
      );
    }
  });
});

describe('buildScale', () => {
  it('returns numNotes notes', () => {
    expect(buildScale(60, 5)).toHaveLength(5);
    expect(buildScale(60, 6)).toHaveLength(6);
  });
  it('all notes are in scale (minor pentatonic intervals)', () => {
    const scale = buildScale(60, 6);
    const intervals = [0, 3, 5, 7, 10];
    scale.forEach(n => {
      expect(intervals).toContain((n.midi - 60) % 12);
    });
  });
});

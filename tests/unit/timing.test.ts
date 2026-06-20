/**
 * Unit tests for lib/timing.ts
 * Pure math, no browser APIs.
 */
import { describe, it, expect } from 'vitest';
import { stepDuration, stepTime, barDuration, swingFraction, STEPS } from '../../lib/timing';

const TOLERANCE_MS = 1; // <= 1ms tolerance per spec
const tol = TOLERANCE_MS / 1000; // in seconds

describe('stepDuration(bpm)', () => {
  it('returns correct duration at BPM 60', () => {
    // (60/60)/4 = 0.25s
    expect(stepDuration(60)).toBeCloseTo(0.25, 6);
  });
  it('returns correct duration at BPM 120', () => {
    // (60/120)/4 = 0.125s
    expect(stepDuration(120)).toBeCloseTo(0.125, 6);
  });
  it('returns correct duration at BPM 180', () => {
    // (60/180)/4 = 0.0833...s
    expect(stepDuration(180)).toBeCloseTo(60 / 180 / 4, 9);
  });
  it('returns correct duration at BPM 100', () => {
    expect(stepDuration(100)).toBeCloseTo(60 / 100 / 4, 9);
  });
});

describe('stepTime(barStart, stepIndex, bpm, swing)', () => {
  const BPM_VALUES = [60, 80, 100, 120, 150, 180];

  for (const bpm of BPM_VALUES) {
    describe(`BPM ${bpm}`, () => {
      const sd = (60 / bpm) / 4;
      const barStart = 1.0; // arbitrary bar start time

      it('step 0 has no offset at any swing', () => {
        // Even step: step 0 is never delayed
        expect(stepTime(barStart, 0, bpm, 0)).toBeCloseTo(barStart, 9);
        expect(stepTime(barStart, 0, bpm, 0.5)).toBeCloseTo(barStart, 9);
        expect(stepTime(barStart, 0, bpm, 0.6)).toBeCloseTo(barStart, 9);
      });

      it('even steps (0,2,4,...) have exactly N*stepDuration offset at swing=0', () => {
        for (let n = 0; n < STEPS; n += 2) {
          const expected = barStart + n * sd;
          const actual = stepTime(barStart, n, bpm, 0);
          expect(Math.abs(actual - expected)).toBeLessThanOrEqual(tol);
        }
      });

      it('odd steps (1,3,5,...) have exactly N*stepDuration offset at swing=0', () => {
        // At swing=0 all steps should be on grid
        for (let n = 1; n < STEPS; n += 2) {
          const expected = barStart + n * sd;
          const actual = stepTime(barStart, n, bpm, 0);
          expect(Math.abs(actual - expected)).toBeLessThanOrEqual(tol);
        }
      });

      it('only odd steps are delayed at swing>0; even steps stay on grid', () => {
        const swing = 0.3;
        // Even steps: no offset
        for (let n = 0; n < STEPS; n += 2) {
          const expected = barStart + n * sd;
          const actual = stepTime(barStart, n, bpm, swing);
          expect(Math.abs(actual - expected)).toBeLessThanOrEqual(tol);
        }
        // Odd steps: delayed by swing * sd
        for (let n = 1; n < STEPS; n += 2) {
          const expected = barStart + n * sd + swing * sd;
          const actual = stepTime(barStart, n, bpm, swing);
          expect(Math.abs(actual - expected)).toBeLessThanOrEqual(tol);
        }
      });

      it('step N nominal time = barStart + N * stepDuration (no swing, within 1ms)', () => {
        for (let n = 0; n < STEPS; n++) {
          const expected = barStart + n * sd;
          const actual = stepTime(barStart, n, bpm, 0);
          expect(Math.abs(actual - expected)).toBeLessThanOrEqual(tol);
        }
      });

      it('swing delay on odd step exactly equals swing * stepDuration', () => {
        const swingValues = [0.1, 0.2, 0.3, 0.5, 0.6];
        for (const sw of swingValues) {
          const n = 3; // any odd step
          const base = barStart + n * sd;
          const expected = base + sw * sd;
          const actual = stepTime(barStart, n, bpm, sw);
          expect(Math.abs(actual - expected)).toBeLessThanOrEqual(tol);
        }
      });
    });
  }

  it('at swing=0 all 16 steps are perfectly on-grid', () => {
    const bpm = 120;
    const sd = (60 / bpm) / 4;
    const barStart = 5.0;
    for (let n = 0; n < STEPS; n++) {
      const expected = barStart + n * sd;
      const actual = stepTime(barStart, n, bpm, 0);
      expect(Math.abs(actual - expected)).toBeLessThanOrEqual(tol);
    }
  });

  it('swing offset accumulates correctly for all odd steps', () => {
    const bpm = 120;
    const swing = 0.33;
    const sd = stepDuration(bpm);
    const barStart = 0;
    for (let n = 0; n < STEPS; n++) {
      const isOdd = n % 2 === 1;
      const expected = barStart + n * sd + (isOdd ? swing * sd : 0);
      const actual = stepTime(barStart, n, bpm, swing);
      expect(Math.abs(actual - expected)).toBeLessThanOrEqual(tol);
    }
  });
});

describe('barDuration(bpm)', () => {
  it('is exactly STEPS * stepDuration', () => {
    for (const bpm of [60, 100, 120, 180]) {
      expect(barDuration(bpm)).toBeCloseTo(STEPS * stepDuration(bpm), 9);
    }
  });
});

describe('swingFraction(pct)', () => {
  it('converts 0 to 0.0', () => expect(swingFraction(0)).toBe(0));
  it('converts 60 to 0.6', () => expect(swingFraction(60)).toBeCloseTo(0.6));
  it('converts 30 to 0.3', () => expect(swingFraction(30)).toBeCloseTo(0.3));
  it('clamps above 60 to 0.6', () => expect(swingFraction(100)).toBeCloseTo(0.6));
  it('clamps below 0 to 0', () => expect(swingFraction(-5)).toBe(0));
});

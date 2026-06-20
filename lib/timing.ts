/**
 * Pure timing math — no React, no AudioContext, fully unit-testable.
 *
 * Scheduler contract:
 *   - stepDuration: duration of one 16th-note step in seconds
 *   - stepTime: absolute AudioContext time for step N given bar start
 *   - Swing: ONLY odd steps (1,3,5,...) are delayed by swingAmount * stepDuration
 *     Even steps (0,2,4,...) stay on the grid. At swing=0, all steps on-grid.
 *
 * Swing amount is 0..1 (fraction of stepDuration). A value of 0.5 = max swing
 * (a "shuffle" delay of 50% of the step duration on each odd step).
 * The UI exposes 0–60% which maps 1:1 to 0.0–0.6 swing amount.
 */

export const STEPS = 16;

/**
 * Duration of one 16th-note step at the given BPM.
 * A quarter note = 60/BPM seconds. A 16th note = quarter/4.
 */
export function stepDuration(bpm: number): number {
  return (60 / bpm) / 4;
}

/**
 * Returns the scheduled AudioContext time for step `stepIndex` (0-based, 0..15)
 * given the bar's start time, BPM, and swing amount.
 *
 * swing: 0..1 — fraction of stepDuration to delay ODD steps.
 * Even steps (0,2,4,...) are never delayed.
 * Odd steps (1,3,5,...) are delayed by swing * stepDuration.
 */
export function stepTime(
  barStart: number,
  stepIndex: number,
  bpm: number,
  swing: number,
): number {
  const sd = stepDuration(bpm);
  const base = barStart + stepIndex * sd;
  const swingDelay = (stepIndex % 2 === 1) ? swing * sd : 0;
  return base + swingDelay;
}

/**
 * Bar duration: all 16 steps, accounting for swing.
 * When swing > 0, the last odd step (step 15) has a delay but that doesn't
 * extend the bar — the bar cycles at barStart + STEPS * stepDuration.
 * The bar is always exactly STEPS * stepDuration long so scheduling stays locked.
 */
export function barDuration(bpm: number): number {
  return stepDuration(bpm) * STEPS;
}

/**
 * Swing percentage (0–60) → swing fraction (0.0–0.6).
 */
export function swingFraction(swingPct: number): number {
  return Math.min(60, Math.max(0, swingPct)) / 100;
}

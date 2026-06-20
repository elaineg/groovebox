/**
 * Unit tests for lib/patterns.ts
 */
import { describe, it, expect } from 'vitest';
import {
  DEMO_PATTERN, emptyPattern, randomPattern,
  NUM_STEPS, NUM_MELODY_ROWS, TRACK_NAMES, PRESETS,
} from '../../lib/patterns';

describe('DEMO_PATTERN', () => {
  it('is not empty (has at least one drum hit)', () => {
    const hasHit = TRACK_NAMES.some(track =>
      DEMO_PATTERN.drums[track].some(Boolean)
    );
    expect(hasHit).toBe(true);
  });
  it('has exactly NUM_STEPS steps per drum track', () => {
    for (const track of TRACK_NAMES) {
      expect(DEMO_PATTERN.drums[track]).toHaveLength(NUM_STEPS);
    }
  });
  it('has exactly NUM_STEPS melody steps', () => {
    expect(DEMO_PATTERN.melody).toHaveLength(NUM_STEPS);
  });
  it('melody values are null or 0..NUM_MELODY_ROWS-1', () => {
    DEMO_PATTERN.melody.forEach(v => {
      if (v !== null) {
        expect(v).toBeGreaterThanOrEqual(0);
        expect(v).toBeLessThan(NUM_MELODY_ROWS);
      }
    });
  });
  it('has at least one melody note', () => {
    expect(DEMO_PATTERN.melody.some(v => v !== null)).toBe(true);
  });
  it('all drum cells are booleans', () => {
    for (const track of TRACK_NAMES) {
      DEMO_PATTERN.drums[track].forEach(v => {
        expect(typeof v).toBe('boolean');
      });
    }
  });
});

describe('emptyPattern', () => {
  it('has all drum cells false', () => {
    const p = emptyPattern();
    for (const track of TRACK_NAMES) {
      expect(p.drums[track].every(v => v === false)).toBe(true);
    }
  });
  it('has all melody cells null', () => {
    const p = emptyPattern();
    expect(p.melody.every(v => v === null)).toBe(true);
  });
  it('returns independent objects each call', () => {
    const a = emptyPattern();
    const b = emptyPattern();
    a.drums.KICK[0] = true;
    expect(b.drums.KICK[0]).toBe(false);
  });
});

describe('randomPattern', () => {
  it('is non-empty (has at least one drum hit)', () => {
    for (let i = 0; i < 20; i++) {
      const p = randomPattern();
      const hasHit = TRACK_NAMES.some(track => p.drums[track].some(Boolean));
      expect(hasHit).toBe(true);
    }
  });
  it('melody values are null or 0..NUM_MELODY_ROWS-1', () => {
    for (let i = 0; i < 20; i++) {
      const p = randomPattern();
      p.melody.forEach(v => {
        if (v !== null) {
          expect(v).toBeGreaterThanOrEqual(0);
          expect(v).toBeLessThan(NUM_MELODY_ROWS);
        }
      });
    }
  });
  it('all arrays have correct length', () => {
    const p = randomPattern();
    for (const track of TRACK_NAMES) {
      expect(p.drums[track]).toHaveLength(NUM_STEPS);
    }
    expect(p.melody).toHaveLength(NUM_STEPS);
  });
  it('KICK step 0 is always true (grounded feel)', () => {
    for (let i = 0; i < 20; i++) {
      const p = randomPattern();
      expect(p.drums.KICK[0]).toBe(true);
    }
  });
});

describe('PRESETS', () => {
  it('has at least 2 presets', () => {
    expect(PRESETS.length).toBeGreaterThanOrEqual(2);
  });
  it('each preset has a name and a valid pattern', () => {
    for (const preset of PRESETS) {
      expect(typeof preset.name).toBe('string');
      expect(preset.name.length).toBeGreaterThan(0);
      expect(preset.pattern.drums).toBeDefined();
      expect(preset.pattern.melody).toHaveLength(NUM_STEPS);
    }
  });
  it('CLASSIC preset is non-empty', () => {
    const classic = PRESETS.find(p => p.name === 'CLASSIC');
    expect(classic).toBeDefined();
    const hasHit = TRACK_NAMES.some(t => classic!.pattern.drums[t].some(Boolean));
    expect(hasHit).toBe(true);
  });
});

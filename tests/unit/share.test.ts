/**
 * Unit tests for lib/share.ts — round-trip fidelity for beat URL encoding.
 */
import { describe, it, expect } from 'vitest';
import { encodeState, decodeState, extractHashBeat, buildShareUrl } from '../../lib/share';
import { DEMO_PATTERN, emptyPattern, randomPattern } from '../../lib/patterns';
import type { SavedState } from '../../lib/storage';

/** Helper: build a complete SavedState with given pattern + defaults. */
function makeState(overrides: Partial<SavedState> = {}): SavedState {
  return {
    pattern: DEMO_PATTERN,
    bpm: 100,
    swing: 20,
    volume: 0.8,
    kit: 'CLASSIC',
    tone: 0.6,
    length: 0.5,
    space: 0.2,
    ...overrides,
  };
}

/** Deep equality check for SavedState, tolerating ±1 rounding in 0-1 floats. */
function statesEqual(a: SavedState, b: SavedState): boolean {
  // BPM, swing must be exact integer
  if (a.bpm !== b.bpm) return false;
  if (a.swing !== b.swing) return false;
  if (a.kit !== b.kit) return false;
  // Floats stored as 0-100 integer → allow ±0.01 tolerance
  if (Math.abs(a.volume - b.volume) > 0.01) return false;
  if (Math.abs(a.tone - b.tone) > 0.01) return false;
  if (Math.abs(a.length - b.length) > 0.01) return false;
  if (Math.abs(a.space - b.space) > 0.01) return false;
  // Drums
  for (const track of ['KICK', 'SNARE', 'HAT', 'CLAP'] as const) {
    if (!a.pattern.drums[track].every((v, i) => v === b.pattern.drums[track][i])) return false;
  }
  // Melody
  if (!a.pattern.melody.every((v, i) => v === b.pattern.melody[i])) return false;
  return true;
}

// ============================================================
// Round-trip: demo pattern
// ============================================================

describe('encodeState / decodeState round-trip', () => {
  it('demo pattern round-trips exactly', () => {
    const state = makeState();
    const encoded = encodeState(state);
    const decoded = decodeState(encoded);
    expect(decoded).not.toBeNull();
    expect(statesEqual(state, decoded!)).toBe(true);
  });

  it('empty pattern round-trips exactly', () => {
    const state = makeState({ pattern: emptyPattern() });
    const encoded = encodeState(state);
    const decoded = decodeState(encoded);
    expect(decoded).not.toBeNull();
    expect(statesEqual(state, decoded!)).toBe(true);
  });

  it('random patterns round-trip (10 random samples)', () => {
    for (let i = 0; i < 10; i++) {
      const state = makeState({ pattern: randomPattern() });
      const encoded = encodeState(state);
      const decoded = decodeState(encoded);
      expect(decoded).not.toBeNull();
      expect(statesEqual(state, decoded!)).toBe(true);
    }
  });

  it('min BPM (60) round-trips', () => {
    const state = makeState({ bpm: 60 });
    const decoded = decodeState(encodeState(state));
    expect(decoded?.bpm).toBe(60);
  });

  it('max BPM (180) round-trips', () => {
    const state = makeState({ bpm: 180 });
    const decoded = decodeState(encodeState(state));
    expect(decoded?.bpm).toBe(180);
  });

  it('swing=0 round-trips', () => {
    const state = makeState({ swing: 0 });
    const decoded = decodeState(encodeState(state));
    expect(decoded?.swing).toBe(0);
  });

  it('swing=60 (max) round-trips', () => {
    const state = makeState({ swing: 60 });
    const decoded = decodeState(encodeState(state));
    expect(decoded?.swing).toBe(60);
  });

  it('every kit name round-trips', () => {
    for (const kit of ['CLASSIC', 'LO-FI', '808', 'CLEAN'] as const) {
      const state = makeState({ kit });
      const decoded = decodeState(encodeState(state));
      expect(decoded?.kit).toBe(kit);
    }
  });

  it('volume=0 and volume=1 round-trip', () => {
    const s0 = makeState({ volume: 0 });
    expect(decodeState(encodeState(s0))?.volume).toBeCloseTo(0, 2);
    const s1 = makeState({ volume: 1 });
    expect(decodeState(encodeState(s1))?.volume).toBeCloseTo(1, 2);
  });

  it('tone/length/space at min/max round-trip', () => {
    const state = makeState({ tone: 0, length: 1, space: 0 });
    const decoded = decodeState(encodeState(state));
    expect(decoded?.tone).toBeCloseTo(0, 2);
    expect(decoded?.length).toBeCloseTo(1, 2);
    expect(decoded?.space).toBeCloseTo(0, 2);
  });

  it('null melody steps round-trip as null', () => {
    const state = makeState({ pattern: emptyPattern() });
    const decoded = decodeState(encodeState(state));
    expect(decoded?.pattern.melody.every(v => v === null)).toBe(true);
  });

  it('all melody rows (0-5) round-trip correctly', () => {
    const melody = [0, 1, 2, 3, 4, 5, null, null, null, null, null, null, null, null, null, null];
    const state = makeState({ pattern: { drums: DEMO_PATTERN.drums, melody } });
    const decoded = decodeState(encodeState(state));
    expect(decoded?.pattern.melody.slice(0, 6)).toEqual([0, 1, 2, 3, 4, 5]);
    expect(decoded?.pattern.melody.slice(6).every(v => v === null)).toBe(true);
  });
});

// ============================================================
// Graceful failure on garbage input
// ============================================================

describe('decodeState error handling', () => {
  it('returns null for empty string', () => {
    expect(decodeState('')).toBeNull();
  });

  it('returns null for garbage string', () => {
    expect(decodeState('not-valid-base64!@#$')).toBeNull();
  });

  it('returns null for valid base64 but wrong length', () => {
    // 10 bytes encoded → should fail version/length check
    const short = btoa('\x01\x00\x00\x00\x00\x00\x00\x00\x00\x00')
      .replace(/\+/g, '-').replace(/\//g, '_').replace(/=/g, '');
    expect(decodeState(short)).toBeNull();
  });

  it('returns null for wrong version byte', () => {
    // Build a 34-byte buffer with version=0x02 (wrong)
    const buf = new Uint8Array(34);
    buf[0] = 0x02; // wrong version
    const binary = Array.from(buf).map(b => String.fromCharCode(b)).join('');
    const encoded = btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=/g, '');
    expect(decodeState(encoded)).toBeNull();
  });
});

// ============================================================
// extractHashBeat
// ============================================================

describe('extractHashBeat', () => {
  it('extracts the beat from a #b=... hash', () => {
    expect(extractHashBeat('#b=ABCdef123')).toBe('ABCdef123');
  });

  it('returns null if no beat in hash', () => {
    expect(extractHashBeat('#other=stuff')).toBeNull();
    expect(extractHashBeat('')).toBeNull();
    expect(extractHashBeat('#')).toBeNull();
  });

  it('handles hash-less string starting with b=', () => {
    expect(extractHashBeat('b=ABCdef')).toBe('ABCdef');
  });

  it('accepts URL-safe base64 chars (- and _)', () => {
    expect(extractHashBeat('#b=Ab-Cd_Ef')).toBe('Ab-Cd_Ef');
  });
});

// ============================================================
// buildShareUrl
// ============================================================

describe('buildShareUrl', () => {
  it('appends hash to a plain URL', () => {
    expect(buildShareUrl('https://groovebox.vercel.app/', 'abc123')).toBe(
      'https://groovebox.vercel.app/#b=abc123'
    );
  });

  it('replaces an existing hash', () => {
    expect(buildShareUrl('https://groovebox.vercel.app/#old=stuff', 'newcode')).toBe(
      'https://groovebox.vercel.app/#b=newcode'
    );
  });
});

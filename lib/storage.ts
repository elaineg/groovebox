/**
 * localStorage persistence for Groovebox.
 * SSR-safe: all reads are guarded by typeof window !== 'undefined'.
 * Never reads during render — call from useEffect only.
 */

import type { Pattern } from './patterns';
import type { KitName } from './audioEngine';
import { DEMO_PATTERN } from './patterns';

const KEY = 'groovebox_v1';

export interface SavedState {
  pattern: Pattern;
  bpm: number;
  swing: number;
  volume: number;
  kit: KitName;
  tone: number;
  length: number;
  space: number;
}

export const DEFAULT_SAVED_STATE: SavedState = {
  pattern: DEMO_PATTERN,
  bpm: 100,
  swing: 20,
  volume: 0.8,
  kit: 'CLASSIC',
  tone: 0.6,
  length: 0.5,
  space: 0.2,
};

export function loadState(): SavedState {
  if (typeof window === 'undefined') return { ...DEFAULT_SAVED_STATE };
  try {
    const raw = window.localStorage.getItem(KEY);
    if (!raw) return { ...DEFAULT_SAVED_STATE };
    const parsed = JSON.parse(raw) as Partial<SavedState>;
    return {
      ...DEFAULT_SAVED_STATE,
      ...parsed,
      // Ensure pattern sub-objects are complete
      pattern: {
        drums: {
          KICK:  parsed.pattern?.drums?.KICK  ?? DEMO_PATTERN.drums.KICK,
          SNARE: parsed.pattern?.drums?.SNARE ?? DEMO_PATTERN.drums.SNARE,
          HAT:   parsed.pattern?.drums?.HAT   ?? DEMO_PATTERN.drums.HAT,
          CLAP:  parsed.pattern?.drums?.CLAP  ?? DEMO_PATTERN.drums.CLAP,
        },
        melody: parsed.pattern?.melody ?? DEMO_PATTERN.melody,
      },
    };
  } catch {
    return { ...DEFAULT_SAVED_STATE };
  }
}

export function saveState(state: SavedState): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(KEY, JSON.stringify(state));
  } catch {
    // Ignore quota errors
  }
}

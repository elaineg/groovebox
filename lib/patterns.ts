/**
 * Demo patterns and presets.
 * Pure data — no React, no audio, no browser APIs.
 */

export const TRACK_NAMES = ['KICK', 'SNARE', 'HAT', 'CLAP'] as const;
export type TrackName = typeof TRACK_NAMES[number];

export const NUM_STEPS = 16;
export const NUM_MELODY_ROWS = 6; // rows of the pentatonic scale

/**
 * A pattern stores:
 * - drums: Record<TrackName, boolean[]> — 16 booleans per drum track
 * - melody: (number | null)[] — length 16, each entry is a scale row index (0=lowest)
 *   or null for silence
 */
export interface Pattern {
  drums: Record<TrackName, boolean[]>;
  melody: (number | null)[];
}

function emptyDrums(): Record<TrackName, boolean[]> {
  return {
    KICK:  Array(NUM_STEPS).fill(false),
    SNARE: Array(NUM_STEPS).fill(false),
    HAT:   Array(NUM_STEPS).fill(false),
    CLAP:  Array(NUM_STEPS).fill(false),
  };
}

function emptyMelody(): (number | null)[] {
  return Array(NUM_STEPS).fill(null);
}

export function emptyPattern(): Pattern {
  return { drums: emptyDrums(), melody: emptyMelody() };
}

/**
 * The curated DEMO pattern — a good-sounding classic groove.
 * KICK: steps 0,4,8,12 (four on the floor)
 * SNARE: steps 4,12 (back-beat on 2 and 4)
 * HAT: steps 0,2,4,6,8,10,12,14 (eighth notes)
 * CLAP: steps 4,12 (with the snare, offset by 1 step for feel)
 * MELODY: a simple ascending motif in C minor pentatonic
 *   Scale row indices: 0=C4, 1=Eb4, 2=F4, 3=G4, 4=Bb4, 5=C5
 */
export const DEMO_PATTERN: Pattern = {
  drums: {
    KICK:  [1,0,0,0, 1,0,0,0, 1,0,0,0, 1,0,0,0].map(Boolean),
    SNARE: [0,0,0,0, 1,0,0,0, 0,0,0,0, 1,0,0,0].map(Boolean),
    HAT:   [1,0,1,0, 1,0,1,0, 1,0,1,0, 1,0,1,0].map(Boolean),
    CLAP:  [0,0,0,0, 1,0,0,0, 0,0,0,0, 1,0,0,0].map(Boolean),
  },
  melody: [
    2,    // step 0: F4
    null, // step 1
    3,    // step 2: G4
    null, // step 3
    4,    // step 4: Bb4
    null, // step 5
    3,    // step 6: G4
    null, // step 7
    2,    // step 8: F4
    null, // step 9
    1,    // step 10: Eb4
    null, // step 11
    0,    // step 12: C4
    null, // step 13
    1,    // step 14: Eb4
    null, // step 15
  ],
};

/**
 * Preset patterns the user can load.
 */
export interface Preset {
  name: string;
  pattern: Pattern;
}

export const PRESETS: Preset[] = [
  {
    name: 'CLASSIC',
    pattern: DEMO_PATTERN,
  },
  {
    name: 'CHILL',
    pattern: {
      drums: {
        KICK:  [1,0,0,0, 0,0,0,0, 1,0,0,0, 0,0,0,0].map(Boolean),
        SNARE: [0,0,0,0, 1,0,0,0, 0,0,0,0, 1,0,0,0].map(Boolean),
        HAT:   [0,0,1,0, 0,0,1,0, 0,0,1,0, 0,0,1,0].map(Boolean),
        CLAP:  [0,0,0,0, 0,0,0,0, 0,0,0,0, 1,0,0,0].map(Boolean),
      },
      melody: [
        5,    // C5
        null,
        null,
        null,
        4,    // Bb4
        null,
        null,
        null,
        3,    // G4
        null,
        null,
        null,
        2,    // F4
        null,
        null,
        null,
      ],
    },
  },
  {
    name: 'HYPE',
    pattern: {
      drums: {
        KICK:  [1,0,0,1, 0,0,1,0, 1,0,0,0, 1,0,0,0].map(Boolean),
        SNARE: [0,0,1,0, 1,0,0,0, 0,0,1,0, 1,0,0,0].map(Boolean),
        HAT:   [1,1,1,1, 1,1,1,1, 1,1,1,1, 1,1,1,1].map(Boolean),
        CLAP:  [0,0,0,0, 1,0,0,0, 0,0,0,0, 1,0,1,0].map(Boolean),
      },
      melody: [
        3,    // G4
        null,
        5,    // C5
        null,
        4,    // Bb4
        null,
        3,    // G4
        4,    // Bb4
        2,    // F4
        null,
        3,    // G4
        null,
        5,    // C5
        null,
        4,    // Bb4
        null,
      ],
    },
  },
  {
    name: 'SPARSE',
    pattern: {
      drums: {
        KICK:  [1,0,0,0, 0,0,0,0, 0,0,0,0, 1,0,0,0].map(Boolean),
        SNARE: [0,0,0,0, 0,0,0,0, 1,0,0,0, 0,0,0,0].map(Boolean),
        HAT:   [0,0,0,0, 1,0,0,0, 0,0,0,0, 0,0,0,0].map(Boolean),
        CLAP:  [0,0,0,0, 0,0,0,0, 0,0,0,0, 0,0,0,1].map(Boolean),
      },
      melody: [
        0,    // C4
        null,
        null,
        null,
        null,
        null,
        2,    // F4
        null,
        null,
        null,
        3,    // G4
        null,
        null,
        null,
        1,    // Eb4
        null,
      ],
    },
  },
];

/**
 * Generate a random musical pattern.
 * Constrained:
 * - Kick always on step 0
 * - At least 2 hits per drum track, at most 8
 * - Melody: musical note probabilities, melody on 4-8 steps
 */
export function randomPattern(): Pattern {
  const drums = emptyDrums();
  const melody = emptyMelody();

  // KICK: step 0 always + 2-4 more on even steps for a grounded feel
  drums.KICK[0] = true;
  const kickCandidates = [4, 8, 12, 2, 6, 10, 14];
  const kickCount = 2 + Math.floor(Math.random() * 3); // 2-4 extra
  for (let i = 0; i < kickCount; i++) {
    const idx = Math.floor(Math.random() * kickCandidates.length);
    drums.KICK[kickCandidates[idx]] = true;
  }

  // SNARE: usually on 4, 12, maybe a few extras
  drums.SNARE[4] = true;
  drums.SNARE[12] = true;
  if (Math.random() > 0.5) drums.SNARE[Math.floor(Math.random() * 16)] = true;

  // HAT: 4-10 random steps with eighth-note tendencies
  for (let s = 0; s < 16; s++) {
    if (s % 2 === 0 ? Math.random() > 0.4 : Math.random() > 0.7) {
      drums.HAT[s] = true;
    }
  }

  // CLAP: sparse, 1-3 hits
  const clapBase = [Math.random() > 0.5 ? 4 : 5, 12, 13];
  for (const s of clapBase.slice(0, 1 + Math.floor(Math.random() * 2))) {
    if (s < 16) drums.CLAP[s] = true;
  }

  // MELODY: 4-8 notes, musical intervals
  const melodyCount = 4 + Math.floor(Math.random() * 5);
  const stepChoices = Array.from({ length: 16 }, (_, i) => i);
  // Prefer even steps (on-beat) with 70% probability
  const chosen = stepChoices.filter(() => Math.random() > (Math.random() > 0.7 ? 0 : 0.5));
  const melodySteps = chosen.slice(0, melodyCount);

  // Simple ascending/descending motif tendency
  let lastNote = Math.floor(Math.random() * 6);
  for (const step of melodySteps) {
    melody[step] = lastNote;
    // Move by step or leap, prefer scale-adjacent
    const delta = Math.random() > 0.6 ? (Math.random() > 0.5 ? 2 : -2) : (Math.random() > 0.5 ? 1 : -1);
    lastNote = Math.max(0, Math.min(NUM_MELODY_ROWS - 1, lastNote + delta));
  }

  return { drums, melody };
}

/**
 * Scale / pentatonic note → frequency mapping.
 * Pure, no browser APIs, unit-testable.
 *
 * We use C minor pentatonic as the default scale (C Eb F G Bb).
 * 6 notes total (one octave + root above), giving a nice full row set.
 *
 * Equal temperament, A4 = 440 Hz.
 * MIDI note numbers: C4 = 60.
 */

export type NoteName = string; // e.g. "C4", "Eb4"

export interface ScaleNote {
  name: string;      // e.g. "C4"
  midi: number;      // MIDI note number
  freq: number;      // Hz
  label: string;     // display label, e.g. "C" or "Eb"
}

/**
 * Convert MIDI note number to frequency in Hz.
 * Standard formula: 440 * 2^((midi - 69) / 12)
 */
export function midiToFreq(midi: number): number {
  return 440 * Math.pow(2, (midi - 69) / 12);
}

/**
 * C minor pentatonic scale degrees (semitone offsets from root).
 * C – Eb – F – G – Bb = 0, 3, 5, 7, 10
 */
const MINOR_PENT_INTERVALS = [0, 3, 5, 7, 10];

const NOTE_NAMES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
// Enharmonic display names (prefer flats for readability)
const NOTE_DISPLAY = ['C', 'Db', 'D', 'Eb', 'E', 'F', 'Gb', 'G', 'Ab', 'A', 'Bb', 'B'];

function noteName(midi: number): string {
  const octave = Math.floor(midi / 12) - 1;
  const pc = midi % 12;
  return `${NOTE_DISPLAY[pc]}${octave}`;
}

/**
 * Build the melody rows for a given root MIDI note and scale (minor pentatonic).
 * Returns notes in ASCENDING order (index 0 = lowest pitch = bottom row visually).
 *
 * Default: root = C4 (midi 60), 6 notes (one octave span + extra note at top).
 */
export function buildScale(rootMidi: number = 60, numNotes: number = 6): ScaleNote[] {
  const notes: ScaleNote[] = [];

  // Build two octaves of intervals and take the first numNotes
  const intervals: number[] = [];
  for (let oct = 0; oct < 3; oct++) {
    for (const interval of MINOR_PENT_INTERVALS) {
      intervals.push(oct * 12 + interval);
    }
  }

  for (let i = 0; i < numNotes && i < intervals.length; i++) {
    const midi = rootMidi + intervals[i];
    notes.push({
      name: noteName(midi),
      midi,
      freq: midiToFreq(midi),
      label: NOTE_DISPLAY[midi % 12],
    });
  }

  return notes;
}

/**
 * Default scale used by the groovebox: C4 minor pentatonic, 6 notes.
 * Order: lowest to highest (row 0 = lowest = bottom of grid visually).
 */
export const DEFAULT_SCALE: ScaleNote[] = buildScale(60, 6);

// C4=60: C4(60), Eb4(63), F4(65), G4(67), Bb4(70), C5(72)
// Displayed rows from TOP to BOTTOM = highest to lowest (reversed for grid display)
export const SCALE_ROWS_TOP_TO_BOTTOM: ScaleNote[] = [...DEFAULT_SCALE].reverse();

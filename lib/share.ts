/**
 * share.ts — Stateless beat URL encoding/decoding for Groovebox.
 *
 * Encoding scheme (version 1):
 * - All values packed into a URL-safe base64 string stored in the URL hash as #b=<encoded>
 * - Binary layout (fixed offsets):
 *   Byte 0: version (0x01)
 *   Bytes 1-4:  KICK   16 bits as 2 bytes (big-endian bitmask)
 *   Bytes 5-6:  SNARE  16 bits as 2 bytes
 *   Bytes 7-8:  HAT    16 bits as 2 bytes
 *   Bytes 9-10: CLAP   16 bits as 2 bytes
 *   Bytes 11-26: MELODY 16 entries × 1 byte each (0xFF = null, 0-5 = scale row)
 *   Byte 27: BPM − 60  (0-120 => BPM 60-180)
 *   Byte 28: swing     (0-60)
 *   Byte 29: volume×100  (0-100)
 *   Byte 30: kit index  (0-3 for CLASSIC/LO-FI/808/CLEAN)
 *   Byte 31: tone×100   (0-100)
 *   Byte 32: length×100 (0-100)
 *   Byte 33: space×100  (0-100)
 * Total: 34 bytes → ~46 base64url chars (compact for a URL hash)
 *
 * Pure module: no React, no AudioContext, no browser APIs.
 * Safe to call from any environment (node/browser/test).
 */

import type { SavedState } from './storage';
import type { KitName } from './audioEngine';
import { DEMO_PATTERN } from './patterns';
import { DEFAULT_SAVED_STATE } from './storage';

const VERSION = 0x01;
const KIT_ORDER: KitName[] = ['CLASSIC', 'LO-FI', '808', 'CLEAN'];
const NULL_MELODY = 0xff;

/** Encode a SavedState to a URL-safe base64 string (no padding). */
export function encodeState(state: SavedState): string {
  const buf = new Uint8Array(34);
  let i = 0;

  buf[i++] = VERSION;

  // Drums: each track = 16-bit bitmask (2 bytes, big-endian)
  for (const track of ['KICK', 'SNARE', 'HAT', 'CLAP'] as const) {
    let mask = 0;
    for (let step = 0; step < 16; step++) {
      if (state.pattern.drums[track][step]) mask |= 1 << step;
    }
    buf[i++] = (mask >> 8) & 0xff;
    buf[i++] = mask & 0xff;
  }

  // Melody: 16 bytes (0xFF = null, 0-5 = note value)
  for (let step = 0; step < 16; step++) {
    const v = state.pattern.melody[step];
    buf[i++] = v === null ? NULL_MELODY : (v & 0x07);
  }

  // BPM (60-180 → 0-120)
  buf[i++] = Math.max(0, Math.min(120, Math.round(state.bpm) - 60));
  // Swing (0-60)
  buf[i++] = Math.max(0, Math.min(60, Math.round(state.swing)));
  // Volume (0-1 → 0-100)
  buf[i++] = Math.max(0, Math.min(100, Math.round(state.volume * 100)));
  // Kit index (0-3)
  const kitIdx = KIT_ORDER.indexOf(state.kit);
  buf[i++] = kitIdx >= 0 ? kitIdx : 0;
  // Tone/Length/Space (0-1 → 0-100)
  buf[i++] = Math.max(0, Math.min(100, Math.round(state.tone * 100)));
  buf[i++] = Math.max(0, Math.min(100, Math.round(state.length * 100)));
  buf[i++] = Math.max(0, Math.min(100, Math.round(state.space * 100)));

  // Base64url (no padding)
  const binary = Array.from(buf).map(b => String.fromCharCode(b)).join('');
  const b64 = btoa(binary);
  return b64.replace(/\+/g, '-').replace(/\//g, '_').replace(/=/g, '');
}

/** Decode a URL-safe base64 string back to a SavedState.
 *  Returns null on any parse/validation error — caller falls back to saved/default. */
export function decodeState(encoded: string): SavedState | null {
  try {
    // Restore standard base64 padding
    const b64 = encoded.replace(/-/g, '+').replace(/_/g, '/');
    const padded = b64 + '='.repeat((4 - (b64.length % 4)) % 4);
    const binary = atob(padded);
    if (binary.length !== 34) return null;

    const buf = new Uint8Array(binary.length);
    for (let j = 0; j < binary.length; j++) buf[j] = binary.charCodeAt(j);

    let i = 0;
    const version = buf[i++];
    if (version !== VERSION) return null;

    // Drums
    const drums: Record<string, boolean[]> = {};
    for (const track of ['KICK', 'SNARE', 'HAT', 'CLAP'] as const) {
      const mask = (buf[i] << 8) | buf[i + 1];
      i += 2;
      drums[track] = Array.from({ length: 16 }, (_, step) => !!(mask & (1 << step)));
    }

    // Melody
    const melody: (number | null)[] = [];
    for (let step = 0; step < 16; step++) {
      const v = buf[i++];
      melody.push(v === NULL_MELODY ? null : (v <= 5 ? v : null));
    }

    // BPM
    const bpm = Math.max(60, Math.min(180, buf[i++] + 60));
    // Swing
    const swing = Math.max(0, Math.min(60, buf[i++]));
    // Volume
    const volume = Math.max(0, Math.min(1, buf[i++] / 100));
    // Kit
    const kitIdx = Math.max(0, Math.min(3, buf[i++]));
    const kit = KIT_ORDER[kitIdx];
    // Tone/Length/Space
    const tone = Math.max(0, Math.min(1, buf[i++] / 100));
    const length = Math.max(0, Math.min(1, buf[i++] / 100));
    const space = Math.max(0, Math.min(1, buf[i++] / 100));

    return {
      pattern: {
        drums: {
          KICK:  drums['KICK'],
          SNARE: drums['SNARE'],
          HAT:   drums['HAT'],
          CLAP:  drums['CLAP'],
        },
        melody,
      },
      bpm,
      swing,
      volume,
      kit,
      tone,
      length,
      space,
    };
  } catch {
    return null;
  }
}

/** Extract the encoded beat from a URL hash string (e.g. '#b=ABCdef').
 *  Returns null if absent or malformed. */
export function extractHashBeat(hash: string): string | null {
  const match = hash.match(/[#&]?b=([A-Za-z0-9_-]+)/);
  return match ? match[1] : null;
}

/** Build a full share URL given the current page URL and an encoded beat. */
export function buildShareUrl(baseUrl: string, encoded: string): string {
  // Strip any existing hash, add our beat hash
  const url = baseUrl.split('#')[0];
  return `${url}#b=${encoded}`;
}

export { DEFAULT_SAVED_STATE, DEMO_PATTERN };

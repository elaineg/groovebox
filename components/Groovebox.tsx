'use client';

import { useState, useEffect, useRef, useSyncExternalStore } from 'react';
import {
  startPlayback, stopPlayback, updatePattern, updateBpm, updateSwing,
  updateVolume, updateTone, updateLength, updateSpace, updateKit,
  getSchedulerState, subscribeScheduler,
} from '../lib/scheduler';
import {
  DEMO_PATTERN, emptyPattern, randomPattern, PRESETS,
  TRACK_NAMES, NUM_STEPS,
} from '../lib/patterns';
import type { Pattern } from '../lib/patterns';
import { SCALE_ROWS_TOP_TO_BOTTOM } from '../lib/scale';
import { KIT_NAMES } from '../lib/audioEngine';
import type { KitName } from '../lib/audioEngine';
import { loadState, saveState, DEFAULT_SAVED_STATE } from '../lib/storage';
import { encodeState, decodeState, extractHashBeat, buildShareUrl } from '../lib/share';

const NUM_MELODY_VISUAL_ROWS = SCALE_ROWS_TOP_TO_BOTTOM.length; // 6

type CopyStatus = 'idle' | 'copied' | 'blocked';

export default function Groovebox() {
  // SSR-safe initial state = DEMO_PATTERN so server+first client render match.
  // localStorage and URL hash are hydrated in a useEffect below.
  const [pattern, setPattern] = useState<Pattern>(DEMO_PATTERN);
  const [bpm, setBpm] = useState(DEFAULT_SAVED_STATE.bpm);
  const [swing, setSwing] = useState(DEFAULT_SAVED_STATE.swing);
  const [volume, setVolume] = useState(DEFAULT_SAVED_STATE.volume);
  const [kit, setKit] = useState<KitName>(DEFAULT_SAVED_STATE.kit);
  const [tone, setTone] = useState(DEFAULT_SAVED_STATE.tone);
  const [length, setLength] = useState(DEFAULT_SAVED_STATE.length);
  const [space, setSpace] = useState(DEFAULT_SAVED_STATE.space);
  const [hydrated, setHydrated] = useState(false);
  const [showPresets, setShowPresets] = useState(false);
  const [clearConfirm, setClearConfirm] = useState(false);
  const [copyStatus, setCopyStatus] = useState<CopyStatus>('idle');
  // Store timer id in a ref so it survives re-renders without being cleared by effects.
  // IMPORTANT: never clearTimeout this ref inside any effect cleanup — only clear it
  // at the TOP of handleCopyLink (on a new copy action) so the running timer is never
  // accidentally cancelled mid-confirmation window.
  const copyTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  // Mirror copy status in a ref so the timeout callback always sees the live value
  // and can safely call setCopyStatus('idle') without a stale closure.
  const copyStatusRef = useRef<CopyStatus>('idle');

  // Scheduler state via useSyncExternalStore — stable, no stale closure
  const schedulerState = useSyncExternalStore(
    subscribeScheduler,
    getSchedulerState,
    () => ({ isPlaying: false, currentStep: -1 }), // SSR snapshot
  );
  const isPlaying = schedulerState.isPlaying;
  const currentStep = schedulerState.currentStep;

  // Refs for use in callbacks/effects without closure staleness
  const patternRef = useRef(pattern);
  const bpmRef = useRef(bpm);
  const swingRef = useRef(swing);
  const volumeRef = useRef(volume);
  const kitRef = useRef(kit);
  const toneRef = useRef(tone);
  const lengthRef = useRef(length);
  const spaceRef = useRef(space);

  patternRef.current = pattern;
  bpmRef.current = bpm;
  swingRef.current = swing;
  volumeRef.current = volume;
  kitRef.current = kit;
  toneRef.current = tone;
  lengthRef.current = length;
  spaceRef.current = space;

  // ---- Hydrate from URL hash (if present) or localStorage on mount ----
  // URL hash takes PRECEDENCE over localStorage saved state.
  // The hydration sets `hydrated=true` only AFTER state is applied,
  // so the autosave effect (guarded by `hydrated`) cannot run before
  // the shared/saved state is loaded — preventing the self-destruct-autosave class.
  useEffect(() => {
    let stateToLoad = loadState(); // default: from localStorage (or defaults)

    // Check for a shared beat in the URL hash — takes precedence
    const hash = typeof window !== 'undefined' ? window.location.hash : '';
    const beatCode = extractHashBeat(hash);
    if (beatCode) {
      const sharedState = decodeState(beatCode);
      if (sharedState) {
        stateToLoad = sharedState;
        // Remove the hash from the URL so sharing the current URL again
        // doesn't lock in an outdated encoded beat (optional UX polish)
        // We don't push to history to avoid back-button surprise.
        if (typeof window !== 'undefined' && window.history?.replaceState) {
          window.history.replaceState(null, '', window.location.pathname + window.location.search);
        }
      }
    }

    setPattern(stateToLoad.pattern);
    setBpm(stateToLoad.bpm);
    setSwing(stateToLoad.swing);
    setVolume(stateToLoad.volume);
    setKit(stateToLoad.kit);
    setTone(stateToLoad.tone);
    setLength(stateToLoad.length);
    setSpace(stateToLoad.space);
    setHydrated(true);
  }, []);

  // ---- Autosave ----
  useEffect(() => {
    if (!hydrated) return;
    saveState({
      pattern: patternRef.current,
      bpm: bpmRef.current,
      swing: swingRef.current,
      volume: volumeRef.current,
      kit: kitRef.current,
      tone: toneRef.current,
      length: lengthRef.current,
      space: spaceRef.current,
    });
  }, [hydrated, pattern, bpm, swing, volume, kit, tone, length, space]);

  // ---- Update scheduler live when pattern changes ----
  useEffect(() => {
    if (isPlaying) updatePattern(pattern);
  }, [pattern, isPlaying]);

  // ---- Spacebar play/stop ----
  // Use a ref to handlePlayStop so the keydown handler always calls the current version
  const handlePlayStopRef = useRef<() => void>(() => {});

  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement)?.tagName?.toLowerCase();
      if (tag === 'input' || tag === 'textarea' || tag === 'select') return;
      if (e.code === 'Space') {
        e.preventDefault();
        handlePlayStopRef.current();
      }
    };
    document.addEventListener('keydown', handler);
    return () => document.removeEventListener('keydown', handler);
  }, []);

  // ---- Handlers ----

  function handlePlayStop() {
    if (isPlaying) {
      stopPlayback();
    } else {
      startPlayback(
        patternRef.current,
        bpmRef.current,
        swingRef.current,
        kitRef.current,
        toneRef.current,
        lengthRef.current,
        spaceRef.current,
      );
    }
  }
  handlePlayStopRef.current = handlePlayStop;

  function handleBpmChange(newBpm: number) {
    const clamped = Math.max(60, Math.min(180, newBpm));
    setBpm(clamped);
    updateBpm(clamped);
  }

  function handleSwingChange(newSwing: number) {
    const clamped = Math.max(0, Math.min(60, newSwing));
    setSwing(clamped);
    updateSwing(clamped);
  }

  function handleVolumeChange(newVol: number) {
    setVolume(newVol);
    updateVolume(newVol);
  }

  function handleKitChange(newKit: KitName) {
    setKit(newKit);
    updateKit(newKit);
  }

  function handleToneChange(t: number) {
    setTone(t);
    updateTone(t);
  }

  function handleLengthChange(l: number) {
    setLength(l);
    updateLength(l);
  }

  function handleSpaceChange(s: number) {
    setSpace(s);
    updateSpace(s);
  }

  function toggleDrumStep(track: typeof TRACK_NAMES[number], step: number) {
    setPattern(prev => ({
      ...prev,
      drums: {
        ...prev.drums,
        [track]: prev.drums[track].map((v, i) => i === step ? !v : v),
      },
    }));
  }

  function toggleMelodyStep(melodyRowValue: number, step: number) {
    // Mono melody: tapping the current note turns it off; tapping a different row moves it
    setPattern(prev => {
      const newMelody = [...prev.melody];
      if (newMelody[step] === melodyRowValue) {
        newMelody[step] = null; // toggle off
      } else {
        newMelody[step] = melodyRowValue; // place/move (overwrites any other row = mono)
      }
      return { ...prev, melody: newMelody };
    });
  }

  function handleRandom() {
    const rp = randomPattern();
    setPattern(rp);
  }

  function handleClear() {
    if (!clearConfirm) {
      setClearConfirm(true);
      return;
    }
    setPattern(emptyPattern());
    setClearConfirm(false);
  }

  function handleLoadPreset(presetPattern: Pattern) {
    setPattern(presetPattern);
    setShowPresets(false);
  }

  function dismissClear() {
    if (clearConfirm) setClearConfirm(false);
  }

  // ---- Copy link handler ----
  // ROOT-CAUSE FIX (panel R3 regression): the previous implementation stored the timer id
  // in copyTimerRef but called clearTimeout at the TOP of the handler. If any autosave or
  // scheduler re-render caused the component function to rebuild handleCopyLink while a
  // confirmation was still showing and then somehow invoked it again (e.g. event re-fire),
  // the top-of-function clearTimeout would cancel the running 1800ms timer immediately,
  // reverting the label in ~230ms. The fix:
  //  1. Guard with a debounce: if we're already showing 'copied', skip the whole handler
  //     so a spurious second call cannot clear the active timer.
  //  2. Keep timer id in copyTimerRef (a stable ref across renders — never put it in state).
  //  3. Call clearTimeout ONLY to cancel a prior 'blocked' or 'copied' timer when a NEW
  //     copy action genuinely starts (not on every render).
  //  4. Mirror status in copyStatusRef so the setTimeout callback closes over the ref, not
  //     a potentially-stale state value, preventing double-reset on re-renders.
  function handleCopyLink() {
    // If already in 'copied' state, ignore the call — the timer is still running and
    // we must NOT call clearTimeout on it (that would cut the 1800ms window short).
    if (copyStatusRef.current === 'copied') return;

    // Build the share URL from the CURRENT ref values (avoids stale state closure)
    const currentState = {
      pattern: patternRef.current,
      bpm: bpmRef.current,
      swing: swingRef.current,
      volume: volumeRef.current,
      kit: kitRef.current,
      tone: toneRef.current,
      length: lengthRef.current,
      space: spaceRef.current,
    };
    const encoded = encodeState(currentState);
    const shareUrl = buildShareUrl(window.location.href, encoded);

    // Clear any existing 'blocked' timer before starting a new copy action.
    // We only reach here when copyStatusRef is NOT 'copied', so this is safe.
    if (copyTimerRef.current) {
      clearTimeout(copyTimerRef.current);
      copyTimerRef.current = null;
    }

    function showCopied() {
      copyStatusRef.current = 'copied';
      setCopyStatus('copied');
      // Store the timer id BEFORE it fires so clearTimeout can find it if needed.
      copyTimerRef.current = setTimeout(() => {
        copyStatusRef.current = 'idle';
        setCopyStatus('idle');
        copyTimerRef.current = null;
      }, 1800);
    }

    function showBlocked() {
      copyStatusRef.current = 'blocked';
      setCopyStatus('blocked');
      copyTimerRef.current = setTimeout(() => {
        copyStatusRef.current = 'idle';
        setCopyStatus('idle');
        copyTimerRef.current = null;
      }, 3000);
    }

    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(shareUrl).then(showCopied, showBlocked);
    } else {
      showBlocked();
    }
  }

  // ---- Copy link label (stable aria-label for e2e — never changes) ----
  const copyLinkAriaLabel = 'Copy link to this beat';

  // ---- Render ----

  // SCALE_ROWS_TOP_TO_BOTTOM[0] = highest visual row = highest pitch
  // melody value 0 = lowest pitch = visual bottom row
  // visual rowIdx → melody value = NUM_MELODY_VISUAL_ROWS - 1 - rowIdx
  // e.g. rowIdx=0 (top, highest) → melodyValue=5; rowIdx=5 (bottom, lowest) → melodyValue=0

  return (
    <div className="groovebox-root" onClick={dismissClear}>

      {/* ====== TRANSPORT BAR ====== */}
      <header className="transport-bar">
        <div className="transport-identity">
          <span className="wordmark">GROOVEBOX</span>
          <span className="transport-hint">Tap the squares, then press play.</span>
        </div>

        <div className="transport-controls">
          {/* PLAY/STOP */}
          <button
            className={`play-btn${isPlaying ? ' is-playing' : ''}`}
            onClick={e => { e.stopPropagation(); handlePlayStop(); }}
            aria-label={isPlaying ? 'STOP' : 'PLAY'}
            data-testid="play-stop-btn"
          >
            <span className="play-btn-icon" aria-hidden="true">
              {isPlaying ? '■' : '▶'}
            </span>
            <span className="play-btn-label">{isPlaying ? 'STOP' : 'PLAY'}</span>
          </button>

          {/* TEMPO */}
          <div className="transport-knob">
            <label className="transport-knob-label" htmlFor="bpm-input">TEMPO (SPEED)</label>
            <div className="bpm-stepper">
              <button
                className="stepper-btn"
                onClick={e => { e.stopPropagation(); handleBpmChange(bpm - 1); }}
                aria-label="Decrease tempo"
                type="button"
              >−</button>
              <input
                id="bpm-input"
                className="bpm-display"
                type="number"
                min={60}
                max={180}
                value={bpm}
                onChange={e => {
                  const v = parseInt(e.target.value, 10);
                  if (!isNaN(v)) handleBpmChange(v);
                }}
                onClick={e => e.stopPropagation()}
                aria-label="Tempo in BPM"
                data-testid="bpm-input"
              />
              <button
                className="stepper-btn"
                onClick={e => { e.stopPropagation(); handleBpmChange(bpm + 1); }}
                aria-label="Increase tempo"
                type="button"
              >+</button>
            </div>
          </div>

          {/* SWING */}
          <div className="transport-knob">
            <label className="transport-knob-label" htmlFor="swing-slider">SWING (GROOVE)</label>
            <div className="slider-row">
              <input
                id="swing-slider"
                type="range"
                min={0}
                max={60}
                step={1}
                value={swing}
                onChange={e => handleSwingChange(parseInt(e.target.value, 10))}
                onClick={e => e.stopPropagation()}
                className="ds-slider"
                aria-label="Swing amount"
                data-testid="swing-slider"
              />
              <span className="slider-readout" aria-live="polite">{swing}%</span>
            </div>
          </div>

          {/* VOLUME */}
          <div className="transport-knob">
            <label className="transport-knob-label" htmlFor="volume-slider">VOLUME</label>
            <div className="slider-row">
              <input
                id="volume-slider"
                type="range"
                min={0}
                max={1}
                step={0.01}
                value={volume}
                onChange={e => handleVolumeChange(parseFloat(e.target.value))}
                onClick={e => e.stopPropagation()}
                className="ds-slider"
                aria-label="Master volume"
                data-testid="volume-slider"
              />
              <span className="slider-readout" aria-live="polite">{Math.round(volume * 100)}%</span>
            </div>
          </div>
        </div>

        <div className="transport-actions">
          {/* COPY LINK — share beat by URL */}
          <div className="copy-link-wrapper">
            {/* The button always shows COPY LINK text; on copied/blocked it also inverts
                and an unmistakable confirmation badge appears BELOW (separate DOM node)
                so any autosave re-render cannot clear the badge — it's driven purely by
                copyStatus state, which is only reset by the 1800ms timer. */}
            <button
              className={`action-btn copy-link-btn${copyStatus === 'copied' ? ' copy-link-btn--copied' : copyStatus === 'blocked' ? ' copy-link-btn--active' : ''}`}
              onClick={e => { e.stopPropagation(); handleCopyLink(); }}
              aria-label={copyLinkAriaLabel}
              data-testid="copy-link-btn"
              type="button"
            >
              COPY LINK
            </button>
            {/* Separate confirmation node — persists for the full 1800ms regardless of
                how many autosave/scheduler re-renders happen during that window.
                role="status" announces to screen readers without interrupting. */}
            {copyStatus === 'copied' && (
              <div className="copy-link-confirm" data-testid="copy-link-confirm" role="status">
                LINK COPIED ✓
              </div>
            )}
            {copyStatus === 'blocked' && (
              <div className="copy-link-blocked-hint" role="alert">
                <span data-testid="copy-link-blocked">COPY BLOCKED</span>
                {' '}— copy from address bar
              </div>
            )}
          </div>

          <button
            className="action-btn"
            onClick={e => { e.stopPropagation(); handleRandom(); }}
            aria-label="Random pattern"
            data-testid="random-btn"
            type="button"
          >
            RANDOM
          </button>

          <div className="presets-wrapper">
            <button
              className={`action-btn${showPresets ? ' is-active' : ''}`}
              onClick={e => { e.stopPropagation(); setShowPresets(p => !p); }}
              aria-label="Open presets"
              aria-expanded={showPresets}
              data-testid="presets-btn"
              type="button"
            >
              PRESETS
            </button>
            {showPresets && (
              <div className="presets-dropdown" role="menu" onClick={e => e.stopPropagation()}>
                {PRESETS.map(p => (
                  <button
                    key={p.name}
                    className="preset-item"
                    role="menuitem"
                    onClick={() => handleLoadPreset(p.pattern)}
                    data-testid={`preset-${p.name}`}
                    type="button"
                  >
                    {p.name}
                  </button>
                ))}
              </div>
            )}
          </div>

          <button
            className={`action-btn${clearConfirm ? ' is-destructive' : ''}`}
            onClick={e => { e.stopPropagation(); handleClear(); }}
            aria-label={clearConfirm ? 'Confirm clear everything' : 'Clear pattern'}
            data-testid="clear-btn"
            type="button"
          >
            {clearConfirm
              ? <span className="clear-confirm-text">CLEAR EVERYTHING?</span>
              : 'CLEAR'}
          </button>
        </div>
      </header>

      {/* ====== SEQUENCER GRID ====== */}
      <main className="sequencer-area" aria-label="Step sequencer">
        {/* Mobile swipe nudge — visible only at <=640px */}
        <div className="mobile-swipe-nudge" aria-hidden="true">SWIPE →</div>

        <div className="grid-scroll-outer">
        <div className="grid-scroll-wrapper">
          <div className="step-grid" role="grid" aria-label="Step sequencer grid">

            {/* Beat number header */}
            <div className="grid-row header-row" role="row" aria-hidden="true">
              <div className="track-label-cell" />
              {Array.from({ length: NUM_STEPS }, (_, i) => (
                <div
                  key={i}
                  className={`step-header-cell${i % 4 === 0 ? ' beat-start-header' : ''}`}
                >
                  {i % 4 === 0 ? (i / 4 + 1).toString() : '·'}
                </div>
              ))}
            </div>

            {/* DRUM ROWS */}
            {TRACK_NAMES.map(track => (
              <div key={track} className="grid-row drum-row" role="row">
                <div className="track-label-cell" aria-hidden="true">
                  <span className="track-label">{track}</span>
                </div>
                {Array.from({ length: NUM_STEPS }, (_, step) => {
                  const isOn = pattern.drums[track][step];
                  const isActiveCol = currentStep === step && isPlaying;
                  return (
                    <button
                      key={step}
                      role="button"
                      aria-pressed={isOn}
                      aria-label={`${track} step ${step + 1}`}
                      data-testid={`${track.toLowerCase()}-step-${step}`}
                      className={[
                        'step-cell',
                        isOn ? 'step-on' : 'step-off',
                        isActiveCol ? 'col-active' : '',
                        step % 4 === 0 && step > 0 ? 'beat-start-cell' : '',
                      ].filter(Boolean).join(' ')}
                      onClick={e => { e.stopPropagation(); toggleDrumStep(track, step); }}
                      type="button"
                    />
                  );
                })}
              </div>
            ))}

            {/* Melody separator hairline + beginner reassurance */}
            <div className="grid-section-gap" aria-hidden="true">
              <div className="track-label-cell">
                <span className="melody-reassurance">EVERY<br/>NOTE<br/>FITS</span>
              </div>
              <div className="melody-separator-line" style={{ gridColumn: `2 / span ${NUM_STEPS}` }} />
            </div>

            {/* MELODY ROWS: visual top = highest pitch = SCALE_ROWS_TOP_TO_BOTTOM[0] */}
            {SCALE_ROWS_TOP_TO_BOTTOM.map((scaleNote, rowIdx) => {
              // rowIdx 0 = highest pitch (top row visual)
              // melody value: 0=lowest, 5=highest => melodyValue = NUM_MELODY_VISUAL_ROWS-1-rowIdx
              const melodyRowValue = NUM_MELODY_VISUAL_ROWS - 1 - rowIdx;
              return (
                <div
                  key={scaleNote.name}
                  className="grid-row melody-row"
                  role="row"
                >
                  <div className="track-label-cell" aria-hidden="true">
                    <span className="track-label melody-note-label">{scaleNote.label}</span>
                  </div>
                  {Array.from({ length: NUM_STEPS }, (_, step) => {
                    const isOn = pattern.melody[step] === melodyRowValue;
                    const isActiveCol = currentStep === step && isPlaying;
                    const otherNoteHere = pattern.melody[step] !== null && !isOn;
                    return (
                      <button
                        key={step}
                        role="button"
                        aria-pressed={isOn}
                        aria-label={`${scaleNote.label} step ${step + 1}`}
                        data-testid={`melody-r${rowIdx}-step-${step}`}
                        className={[
                          'step-cell melody-step-cell',
                          isOn ? 'step-on' : otherNoteHere ? 'step-occupied' : 'step-off',
                          isActiveCol ? 'col-active' : '',
                          step % 4 === 0 && step > 0 ? 'beat-start-cell' : '',
                        ].filter(Boolean).join(' ')}
                        onClick={e => { e.stopPropagation(); toggleMelodyStep(melodyRowValue, step); }}
                        type="button"
                      />
                    );
                  })}
                </div>
              );
            })}
          </div>
        </div>
        </div>
      </main>

      {/* ====== SOUND CLUSTER ====== */}
      <section className="sound-cluster" aria-label="Sound controls">
        {/* KIT selector */}
        <div className="sound-section kit-section">
          <div className="sound-section-label">KIT / VOICE</div>
          <div className="kit-buttons" role="group" aria-label="Kit selection">
            {KIT_NAMES.map(k => (
              <button
                key={k}
                className={`kit-btn${kit === k ? ' kit-btn--active' : ''}`}
                onClick={e => { e.stopPropagation(); handleKitChange(k); }}
                aria-pressed={kit === k}
                aria-label={`${k} kit`}
                data-testid={`kit-${k.toLowerCase().replace('-', '')}`}
                type="button"
              >
                {k}
              </button>
            ))}
          </div>
        </div>

        {/* TONE / LENGTH / SPACE */}
        <div className="sound-section knobs-section">
          <div className="knobs-row">
            {[
              { id: 'tone-slider', label: 'TONE', value: tone, handler: handleToneChange, testid: 'tone-slider', ariaLabel: 'Tone brightness' },
              { id: 'length-slider', label: 'LENGTH', value: length, handler: handleLengthChange, testid: 'length-slider', ariaLabel: 'Note length' },
              { id: 'space-slider', label: 'SPACE', value: space, handler: handleSpaceChange, testid: 'space-slider', ariaLabel: 'Reverb space' },
            ].map(knob => (
              <div key={knob.id} className="knob-item">
                <label className="knob-label" htmlFor={knob.id}>{knob.label}</label>
                <input
                  id={knob.id}
                  type="range"
                  min={0}
                  max={1}
                  step={0.01}
                  value={knob.value}
                  onChange={e => knob.handler(parseFloat(e.target.value))}
                  onClick={e => e.stopPropagation()}
                  className="ds-slider"
                  aria-label={knob.ariaLabel}
                  data-testid={knob.testid}
                />
                <span className="knob-readout" aria-live="polite">{Math.round(knob.value * 100)}</span>
              </div>
            ))}
          </div>
        </div>
      </section>
    </div>
  );
}

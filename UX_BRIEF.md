# UX_BRIEF — Groovebox

## 1. Problem statement
Make a beat in your browser — no experience needed: press play and you're already making music.
*(Hero headline; the aunt test passes — "this makes music, press PLAY".)*

## 2. Primary user action
**Press PLAY (or Space) and hear the pre-loaded demo pattern groove.** The grid lands NON-EMPTY
with a curated good-sounding kick/snare/hat/clap + scale-locked melody pattern already filled in,
so the user sees (and on first PLAY hears) the outcome before touching anything. PLAY is the one
unmissable primary control, top-left of the transport. The empty state is NEVER a blank grid.

## 3. Emotional tone
Calm, confident, tactile — "an OP-XY reimagined by an austere editorial studio." Font feel:
neutral grotesque (Helvetica Neue → Archivo), tabular-nums for BPM. Color temperature: pure
monochrome ink/paper/grey, cool and quiet. Spacing: generous editorial whitespace framing a
dense, deliberate grid — the instrument feels composed, not busy or toy-like.

## 4. Design decisions
- **First PLAY grooves, no setup.** Demo pattern pre-loaded; one-line hint under the wordmark
  ("Tap the squares, then press play"). AudioContext resumes on that first gesture — no scary
  prompt, it just plays. RANDOM always yields a constrained-musical pattern; PRESETS load 2–4
  starter beats. Checkable: cold load shows a non-empty grid; PLAY produces audio within 5s.
- **State by inversion stays legible.** ON step = solid ink fill; OFF step = paper + 1px
  `--grey-200` hairline. Every 4th column boundary uses a stronger ink hairline so beginners
  *feel* the bar of 4. Hover = grey-50 wash. Meaning is never carried by color alone — fill vs.
  empty + hairline grouping keep on/off readable at a glance. Checkable: toggling flips fill.
- **CLEAR is reversible & confirmed.** CLEAR opens an inline confirm with the ONE color
  exception — `--red #B00020` text only ("Clear everything?") — never a fill. Autosave to
  localStorage means a refresh restores the exact pattern. Checkable: confirm gate + restore.

## 5. Cold-load layout (single screen, no desktop scroll)
**Top transport bar** (full-bleed paper, single 1px ink-light rule beneath): left wordmark
`GROOVEBOX` (uppercase tracked) + the one-line hint; then **PLAY/STOP** (primary SSENSE button,
inverts when playing), **TEMPO** (BPM tabular-nums, ~60–180, default ~100), **SWING** (0–60%),
**VOLUME**; right: `RANDOM`, `PRESETS`, `CLEAR`. **Sequencer grid (the hero)**: rows = tracks,
columns = 16 steps; left of each row a thin uppercase tracked label `KICK / SNARE / HAT / CLAP`,
then below a hairline gap the **melody rows = the 5–6 notes of one pentatonic scale** (every row
is in-scale, so no tap can place a wrong note; mono — tapping a new cell in a column moves the
note). Bar-of-4 grouping via a stronger 4th-column hairline. **Playhead** = the one earned
monochrome motion: a 2px ink top-rule / ink column highlight sweeping left→right in lockstep with
the scheduled audio (reduces to a discrete per-step indicator under `prefers-reduced-motion`).
**Sound cluster** (below grid, hairline-separated): KIT/VOICE presets (`CLASSIC / LO-FI / 808 /
CLEAN`, one tap swaps character) + 2–3 bounded knobs `TONE / LENGTH / SPACE` as SSENSE hairline-
arc rotaries (thin ink arc on grey ring, square-capped) or linear faders with tabular-nums
readouts — NOT skeuomorphic; every value across every range sounds OK.

## Knobs / controls
Faders or hairline-arc rotaries only. Labels uppercase 11px tracked above; readouts tabular-nums.
No chrome, no skeuomorphism, no shadows, square caps.

## Beginner-first affordances
No jargon anywhere ("tempo (speed)", "swing (groove)", "tone", "length" — never ADSR/MIDI/DAW/
channel). Scale-locked melody rows; bounded knobs that can't sound broken; mono melody column;
one obvious primary PLAY; discovery by direct manipulation, no tutorial wall or modal.

## Mobile / 375px reflow
Grid is the priority: transport collapses to a **sticky top bar** (PLAY + BPM + a compact
overflow for SWING/VOLUME/RANDOM/PRESETS/CLEAR) that must NOT overlap or cover grid controls; the
16-step grid **scrolls horizontally** inside its own region (track labels can stay pinned left);
sound cluster stacks below. Cells ≥ 32px tap target; transport buttons ≥ 44px. **Any auto-open /
auto-expand panel (e.g. PRESETS) is viewport-gated to desktop** — never auto-open over controls
on mobile. Page gutters 16px mobile, 32–48px desktop.

## Accessibility
Each step cell is a `toggle` (button role) with an accessible name (`"KICK step 3"` / note+step)
and `aria-pressed` reflecting on/off. PLAY is a labeled control (`PLAY` / `STOP`, accessible
name). **Spacebar toggles play/stop** (the verifier will drive the real key chord). Visible focus
= ink border per SSENSE, no colored glow. Grid navigable by keyboard; state announced.

## 5-second check (above the fold)
- **Headline:** "Make a beat in your browser — no experience needed."
- **Subtitle:** "Tap the squares, then press play."
- **Primary action:** the PLAY button (top-left transport, unmissable).
- **Pre-filled example:** a curated non-empty demo pattern already in the kick/snare/hat/clap +
  melody grid — the user sees a real beat before typing/tapping anything.

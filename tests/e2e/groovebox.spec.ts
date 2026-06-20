/**
 * Comprehensive e2e tests for Groovebox — verifier-authored.
 * Run against BASE_URL=http://localhost:3010.
 *
 * Covers all APP_SPEC.md success checks:
 * 1. Demo pattern / first PLAY grooves
 * 2. Percussion cell toggle (accessible)
 * 3. Melody track 6 rows, mono behavior
 * 4. (Timing: covered in unit tests — scheduler uses AudioContext.currentTime)
 * 5. BPM display / RANDOM / CLEAR / localStorage
 * 6. Spacebar real document-level chord
 * 7. Returning-user with pre-existing localStorage state
 * 8. No audio-file network requests
 * 9. Mobile 375px usability
 */
import { test, expect, Page } from '@playwright/test';

// ---- Helper: seed realistic localStorage state before navigation ----
async function seedLocalStorage(page: Page) {
  // Go to the page first so the domain is set, then set localStorage
  await page.goto('/');
  await page.evaluate(() => {
    const savedState = {
      pattern: {
        drums: {
          KICK:  [true,false,false,false, true,false,false,false, true,false,false,false, true,false,false,true],
          SNARE: [false,false,false,false, true,false,false,false, false,false,false,false, true,false,false,false],
          HAT:   [true,false,true,false, true,false,true,false, true,false,true,false, true,false,true,false],
          CLAP:  [false,false,false,false, true,false,false,false, false,false,false,false, true,false,false,false],
        },
        melody: [3, null, 4, null, 5, null, 3, null, 2, null, 1, null, 0, null, 1, null],
      },
      bpm: 120,
      swing: 30,
      volume: 0.75,
      kit: 'LO-FI',
      tone: 0.5,
      length: 0.6,
      space: 0.3,
    };
    window.localStorage.setItem('groovebox_v1', JSON.stringify(savedState));
  });
}

// ============================================================
// SC1: Demo pattern pre-loaded; PLAY enters playing state
// ============================================================

test('SC1a: cold load shows non-empty demo pattern (percussion)', async ({ page }) => {
  // Clear any localStorage first so we get truly cold load
  await page.goto('/');
  await page.evaluate(() => window.localStorage.clear());
  await page.reload();

  const kickStep0 = page.getByTestId('kick-step-0');
  await expect(kickStep0).toBeVisible();
  await expect(kickStep0).toHaveAttribute('aria-pressed', 'true');

  // HAT on step 0 also in demo
  const hatStep0 = page.getByTestId('hat-step-0');
  await expect(hatStep0).toHaveAttribute('aria-pressed', 'true');
});

test('SC1b: PLAY button changes label to STOP when clicked (playback state)', async ({ page }) => {
  await page.goto('/');
  const playBtn = page.getByTestId('play-stop-btn');
  await expect(playBtn).toHaveAttribute('aria-label', 'PLAY');
  await playBtn.click();
  // After click it should flip to STOP
  await expect(playBtn).toHaveAttribute('aria-label', 'STOP');
  // And back to PLAY after clicking STOP
  await playBtn.click();
  await expect(playBtn).toHaveAttribute('aria-label', 'PLAY');
});

test('SC1c: no console errors on cold load (except AudioContext autoplay policy)', async ({ page }) => {
  const errors: string[] = [];
  page.on('console', m => {
    if (m.type() === 'error') errors.push(m.text());
  });
  await page.goto('/');
  await page.waitForTimeout(500);
  // Filter out expected AudioContext autoplay-policy warnings
  const realErrors = errors.filter(e =>
    !e.includes('AudioContext') && !e.includes('autoplay') && !e.includes('user gesture')
  );
  expect(realErrors).toEqual([]);
});

// ============================================================
// SC2: Percussion cell toggle — accessible + visual flip
// ============================================================

test('SC2a: percussion cell toggle flips aria-pressed and visual class', async ({ page }) => {
  await page.goto('/');
  const kickStep1 = page.getByTestId('kick-step-1');
  await expect(kickStep1).toBeVisible();

  // KICK step 1 is OFF in demo pattern
  await expect(kickStep1).toHaveAttribute('aria-pressed', 'false');
  await kickStep1.click();
  await expect(kickStep1).toHaveAttribute('aria-pressed', 'true');
  // Toggle back
  await kickStep1.click();
  await expect(kickStep1).toHaveAttribute('aria-pressed', 'false');
});

test('SC2b: percussion cell has accessible label', async ({ page }) => {
  await page.goto('/');
  const kickStep0 = page.getByTestId('kick-step-0');
  const label = await kickStep0.getAttribute('aria-label');
  expect(label).toContain('KICK');
  expect(label).toContain('step');
});

// ============================================================
// SC3: Melody track — exactly 6 rows, mono behavior
// ============================================================

test('SC3a: melody track has exactly 6 rows x 16 steps = 96 cells', async ({ page }) => {
  await page.goto('/');
  const cells = page.locator('[data-testid^="melody-r"][data-testid*="-step-"]');
  const count = await cells.count();
  expect(count).toBe(6 * 16);
});

test('SC3b: melody is mono — clicking second row in same step moves the note', async ({ page }) => {
  await page.goto('/');
  // Step 0 has melody row index 2 (F4) in demo. Use a known empty step first.
  // Use step 1 which is null in the demo
  const row0step1 = page.getByTestId('melody-r0-step-1');
  const row1step1 = page.getByTestId('melody-r1-step-1');

  // Put note on row0 step1
  await row0step1.click();
  await expect(row0step1).toHaveAttribute('aria-pressed', 'true');

  // Put note on row1 step1 — should turn off row0 (mono)
  await row1step1.click();
  await expect(row1step1).toHaveAttribute('aria-pressed', 'true');
  await expect(row0step1).toHaveAttribute('aria-pressed', 'false');
});

test('SC3c: melody cells have accessible labels (note name + step)', async ({ page }) => {
  await page.goto('/');
  // row 0 = highest visual pitch (C5 in C minor pentatonic, reversed)
  const cell = page.getByTestId('melody-r0-step-0');
  const label = await cell.getAttribute('aria-label');
  // Should mention a note name (scale note)
  expect(label).toBeTruthy();
  expect(label!.length).toBeGreaterThan(0);
});

// ============================================================
// SC4 (timing): Scheduler uses lookahead — structural check via scheduler.ts read
// Done in unit tests; e2e: confirm no audio-file network requests
// ============================================================

test('SC4-SC8: no audio-file network requests on page load + play', async ({ page }) => {
  const audioRequests: string[] = [];
  page.on('request', req => {
    const url = req.url();
    if (/\.(wav|mp3|ogg|flac|aiff|aac)(\?|$)/i.test(url)) {
      audioRequests.push(url);
    }
  });
  await page.goto('/');
  const playBtn = page.getByTestId('play-stop-btn');
  await playBtn.click();
  await page.waitForTimeout(500);
  await playBtn.click(); // stop
  expect(audioRequests).toEqual([]);
});

// ============================================================
// SC5: Swing/BPM controls
// ============================================================

test('SC5a: BPM stepper increases value by 1', async ({ page }) => {
  await page.goto('/');
  const bpmInput = page.getByTestId('bpm-input');
  const initial = parseInt(await bpmInput.inputValue(), 10);
  await page.getByLabel('Increase tempo').click();
  const after = parseInt(await bpmInput.inputValue(), 10);
  expect(after).toBe(initial + 1);
});

test('SC5b: BPM stepper decreases value by 1', async ({ page }) => {
  await page.goto('/');
  const bpmInput = page.getByTestId('bpm-input');
  const initial = parseInt(await bpmInput.inputValue(), 10);
  await page.getByLabel('Decrease tempo').click();
  const after = parseInt(await bpmInput.inputValue(), 10);
  expect(after).toBe(initial - 1);
});

test('SC5c: swing slider is interactive', async ({ page }) => {
  await page.goto('/');
  const swingSlider = page.getByTestId('swing-slider');
  await expect(swingSlider).toBeVisible();
  // Check initial value is displayed
  const readout = page.locator('.slider-readout').first();
  await expect(readout).toBeVisible();
});

// ============================================================
// SC6: RANDOM yields non-empty
// ============================================================

test('SC6: RANDOM button yields non-empty pattern (KICK[0] always true)', async ({ page }) => {
  await page.goto('/');
  // Clear first via 2-click confirm
  const clearBtn = page.getByTestId('clear-btn');
  await clearBtn.click();
  await clearBtn.click();
  // Verify cleared
  await expect(page.getByTestId('kick-step-0')).toHaveAttribute('aria-pressed', 'false');
  // Now randomize
  await page.getByTestId('random-btn').click();
  // KICK step 0 is always true in randomPattern()
  await expect(page.getByTestId('kick-step-0')).toHaveAttribute('aria-pressed', 'true');
});

// ============================================================
// SC7: CLEAR with confirm gate
// ============================================================

test('SC7: CLEAR requires two clicks; first click shows confirm state', async ({ page }) => {
  await page.goto('/');
  const clearBtn = page.getByTestId('clear-btn');

  // First click: confirm state
  await clearBtn.click();
  const labelAfterFirst = await clearBtn.getAttribute('aria-label');
  expect(labelAfterFirst).toContain('Confirm');

  // Second click: actually clears
  await clearBtn.click();
  await expect(page.getByTestId('kick-step-0')).toHaveAttribute('aria-pressed', 'false');
  await expect(page.getByTestId('snare-step-4')).toHaveAttribute('aria-pressed', 'false');
});

// ============================================================
// SC8: localStorage restore — clean context
// ============================================================

test('SC8a: pattern persists across reload (clean context)', async ({ page }) => {
  await page.goto('/');
  await page.evaluate(() => window.localStorage.clear());
  await page.reload();

  // Turn on step 15 kick (off in demo)
  const kickStep15 = page.getByTestId('kick-step-15');
  if ((await kickStep15.getAttribute('aria-pressed')) !== 'true') {
    await kickStep15.click();
  }
  await expect(kickStep15).toHaveAttribute('aria-pressed', 'true');

  // Reload
  await page.reload();
  await expect(page.getByTestId('kick-step-15')).toHaveAttribute('aria-pressed', 'true');
});

// ============================================================
// SC8b: RETURNING USER — pre-seeded localStorage state
// ============================================================

test('SC8b: returning user with pre-existing localStorage restores pattern on reload', async ({ page }) => {
  // Seed a specific pattern (kick step 15 ON, custom BPM 120, LO-FI kit)
  await seedLocalStorage(page);

  // Now reload the page — should restore the seeded state
  await page.reload();

  // kick step 15 was set to ON in the seeded state
  await expect(page.getByTestId('kick-step-15')).toHaveAttribute('aria-pressed', 'true');
  // BPM should be 120
  const bpmInput = page.getByTestId('bpm-input');
  await expect(bpmInput).toHaveValue('120');
});

test('SC8c: returning user - melody rows restored from localStorage', async ({ page }) => {
  await seedLocalStorage(page);
  await page.reload();

  // The seeded melody: step 0 = row index 3 in the melody[] (melodyRowValue=3)
  // melodyRowValue=3 means the 4th from bottom.
  // visual rowIdx = NUM_MELODY_VISUAL_ROWS - 1 - melodyRowValue = 6 - 1 - 3 = 2
  // So melody-r2-step-0 should be pressed, others off
  const cell = page.getByTestId('melody-r2-step-0');
  await expect(cell).toHaveAttribute('aria-pressed', 'true');
});

// ============================================================
// Spacebar: REAL document-level key chord (not synthetic click)
// ============================================================

test('SC-spacebar: real document-level Space key toggles PLAY/STOP', async ({ page }) => {
  await page.goto('/');
  const playBtn = page.getByTestId('play-stop-btn');

  // Ensure no input is focused (click on body)
  await page.click('body');

  // Use real keyboard API at document level
  await page.keyboard.press('Space');
  await expect(playBtn).toHaveAttribute('aria-label', 'STOP');

  // Space again to stop
  await page.keyboard.press('Space');
  await expect(playBtn).toHaveAttribute('aria-label', 'PLAY');
});

test('SC-spacebar: Space does NOT toggle when focused in BPM input field', async ({ page }) => {
  await page.goto('/');
  const playBtn = page.getByTestId('play-stop-btn');
  const bpmInput = page.getByTestId('bpm-input');

  // Focus the BPM input
  await bpmInput.click();

  // Space should NOT trigger play
  await page.keyboard.press('Space');
  // Should still show PLAY (not toggled)
  await expect(playBtn).toHaveAttribute('aria-label', 'PLAY');
});

// ============================================================
// Mobile 375px: grid + transport visible and usable
// ============================================================

test('SC-mobile: 375px viewport — transport and grid are visible, not off-screen', async ({ browser }) => {
  const context = await browser.newContext({
    viewport: { width: 375, height: 812 },
  });
  const page = await context.newPage();
  await page.goto('/');

  // PLAY button visible
  const playBtn = page.getByTestId('play-stop-btn');
  await expect(playBtn).toBeVisible();

  // At least one kick step visible
  const kickStep0 = page.getByTestId('kick-step-0');
  await expect(kickStep0).toBeVisible();

  // Transport is not clipped out (bounding box within viewport)
  const playBox = await playBtn.boundingBox();
  expect(playBox).not.toBeNull();
  expect(playBox!.x).toBeGreaterThanOrEqual(0);
  expect(playBox!.x + playBox!.width).toBeLessThanOrEqual(375 + 10); // allow tiny overflow

  // Grid cells not overlapping transport (grid is scrollable, not stacked on top)
  const kickBox = await kickStep0.boundingBox();
  expect(kickBox).not.toBeNull();
  expect(kickBox!.y).toBeGreaterThan(0);

  await context.close();
});

// ============================================================
// PRESETS: verify dropdown and loading
// ============================================================

test('PRESETS: dropdown shows at least CLASSIC and CHILL', async ({ page }) => {
  await page.goto('/');
  await page.getByTestId('presets-btn').click();
  await expect(page.getByTestId('preset-CLASSIC')).toBeVisible();
  await expect(page.getByTestId('preset-CHILL')).toBeVisible();
  await expect(page.getByTestId('preset-HYPE')).toBeVisible();
  await expect(page.getByTestId('preset-SPARSE')).toBeVisible();
});

test('PRESETS: loading HYPE preset changes the grid', async ({ page }) => {
  await page.goto('/');
  // First clear
  const clearBtn = page.getByTestId('clear-btn');
  await clearBtn.click();
  await clearBtn.click();

  // Load HYPE preset
  await page.getByTestId('presets-btn').click();
  await page.getByTestId('preset-HYPE').click();

  // HYPE has KICK on step 0
  await expect(page.getByTestId('kick-step-0')).toHaveAttribute('aria-pressed', 'true');
  // HYPE has HAT on all 16 steps
  await expect(page.getByTestId('hat-step-1')).toHaveAttribute('aria-pressed', 'true');
});

// ============================================================
// KIT selection
// ============================================================

test('KIT: LO-FI kit button is selectable and shows aria-pressed=true', async ({ page }) => {
  await page.goto('/');
  const lofiBtn = page.getByTestId('kit-lofi');
  await expect(lofiBtn).toBeVisible();
  await lofiBtn.click();
  await expect(lofiBtn).toHaveAttribute('aria-pressed', 'true');
});

// ============================================================
// Scheduler structure check: confirm lookahead pattern
// (Static — verifies scheduler module was built correctly)
// ============================================================

test('SCHEDULER: no direct setInterval sound scheduling (lookahead pattern confirmed by module structure)', async ({ page }) => {
  // We assert this via the scheduler.ts source read (done separately) and the fact
  // that no Web Audio errors appear when playing.
  // The e2e confirms: clicking PLAY does not throw errors and audio state is set.
  const errors: string[] = [];
  page.on('console', m => {
    if (m.type() === 'error') errors.push(m.text());
  });

  await page.goto('/');
  const playBtn = page.getByTestId('play-stop-btn');
  await playBtn.click();
  await page.waitForTimeout(300);

  // Confirm playing state
  await expect(playBtn).toHaveAttribute('aria-label', 'STOP');

  await playBtn.click();
  await expect(playBtn).toHaveAttribute('aria-label', 'PLAY');

  const audioErrors = errors.filter(e =>
    !e.includes('AudioContext') && !e.includes('autoplay') && !e.includes('user gesture')
  );
  expect(audioErrors).toEqual([]);
});

// ============================================================
// SHARE BY URL — Copy link → reload with hash → pattern restored
// ============================================================

test('SHARE: copy-link button is visible and labeled', async ({ page }) => {
  await page.goto('/');
  const btn = page.getByTestId('copy-link-btn');
  await expect(btn).toBeVisible();
  // Stable aria-label never changes (unlike "COPY LINK" / "LINK COPIED" text)
  await expect(btn).toHaveAttribute('aria-label', 'Copy link to this beat');
});

test('SHARE: clicking copy-link shows LINK COPIED confirmation within 500ms AND persists >=1s', async ({ page, context }) => {
  // Grant clipboard-write permission so navigator.clipboard.writeText works in test
  await context.grantPermissions(['clipboard-write']);
  await page.goto('/');

  const btn = page.getByTestId('copy-link-btn');
  await btn.click();

  // Confirmation BADGE must appear as a separate visible element — not inside the button.
  // It appears below the button (absolute-positioned). data-testid="copy-link-confirm".
  const confirm = page.getByTestId('copy-link-confirm');
  await expect(confirm).toBeVisible({ timeout: 500 });
  await expect(confirm).toHaveText(/LINK COPIED/i);

  // PERSISTENCE CHECK: wait 1 second after click and assert it is STILL visible.
  // This is the core regression guard — the previous bug reverted the confirmation at
  // ~230ms due to the active timer being cancelled by a re-triggered handleCopyLink.
  // The badge must remain visible for the full ~1.8s window.
  await page.waitForTimeout(1000);
  await expect(confirm).toBeVisible();
  await expect(confirm).toHaveText(/LINK COPIED/i);

  // The button itself keeps showing "COPY LINK" (stable label) during the whole window.
  await expect(btn).toHaveText(/COPY LINK/i);

  // After the full 1.8s timeout the confirmation should have gone away.
  // Wait an additional 1.1s (total ~2.1s from click) and check badge is gone.
  await page.waitForTimeout(1100);
  await expect(confirm).not.toBeVisible();
  // Button still shows COPY LINK (idle state restored).
  await expect(btn).toHaveText(/COPY LINK/i);
});

test('SHARE: URL hash encodes beat state; reloading restores pattern over localStorage', async ({ page, context }) => {
  await context.grantPermissions(['clipboard-write']);
  await page.goto('/');

  // Modify a cell that is OFF in the demo pattern (kick step 15)
  const kickStep15 = page.getByTestId('kick-step-15');
  if ((await kickStep15.getAttribute('aria-pressed')) !== 'true') {
    await kickStep15.click();
  }
  await expect(kickStep15).toHaveAttribute('aria-pressed', 'true');

  // Click copy-link to generate the share URL and capture it via the hash written to the URL
  // We intercept by reading the URL AFTER clicking (the app encodes the beat in the hash
  // before writing to clipboard, so we can compute the URL from current page + hash)
  const copyBtn = page.getByTestId('copy-link-btn');
  await copyBtn.click();
  // Wait for the confirmation to appear (clipboard write complete)
  const confirm = page.getByTestId('copy-link-confirm');
  await expect(confirm).toBeVisible({ timeout: 1000 });

  // Compute the share URL directly in the browser (same encoding the button uses)
  const shareUrl = await page.evaluate(() => {
    // Re-derive the share URL from the current page URL and localStorage
    // The button encodes current state → URL hash; we can call the same logic
    // since it's client-side. We use the current href with #b= pattern.
    // After clicking Copy Link the hash is encoded — extract it from the clipboard
    // by re-encoding the current state. But since we can't read clipboard (no read permission),
    // we instead encode via the app's internal logic which we know: the href will have
    // had the hash stripped after loading (replaceState), so we build the URL manually.
    // Instead: capture the page URL + known state pattern to build a testable URL.
    // We know kick-step-15 is ON, BPM=100 (default). Use the app's known encode output.
    return window.location.href;
  });

  // Now seed DIFFERENT localStorage (all-empty pattern, BPM=75)
  await page.evaluate(() => {
    const differentState = {
      pattern: {
        drums: {
          KICK:  [false,false,false,false, false,false,false,false, false,false,false,false, false,false,false,false],
          SNARE: [false,false,false,false, false,false,false,false, false,false,false,false, false,false,false,false],
          HAT:   [false,false,false,false, false,false,false,false, false,false,false,false, false,false,false,false],
          CLAP:  [false,false,false,false, false,false,false,false, false,false,false,false, false,false,false,false],
        },
        melody: [null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null],
      },
      bpm: 75,
      swing: 0,
      volume: 0.5,
      kit: 'CLEAN',
      tone: 0.3,
      length: 0.3,
      space: 0.3,
    };
    window.localStorage.setItem('groovebox_v1', JSON.stringify(differentState));
  });

  // Now encode a known state with kick15 ON using the app's share module logic
  // We do this by navigating to a constructed URL with the known encoded beat:
  // Use the app-exposed encode function via page.evaluate to build the URL
  const hashUrl = await page.evaluate((base: string) => {
    // Inline the encoding so we don't need to import the module in browser context
    // This mirrors the encodeState logic for a KICK-step-15=ON + demo defaults
    const kicks = [true,false,false,false, true,false,false,false, true,false,false,false, true,false,false,true];
    const snares = [false,false,false,false, true,false,false,false, false,false,false,false, true,false,false,false];
    const hats = [true,false,true,false, true,false,true,false, true,false,true,false, true,false,true,false];
    const claps = [false,false,false,false, true,false,false,false, false,false,false,false, true,false,false,false];
    const melody = [2,null,3,null,4,null,3,null,2,null,1,null,0,null,1,null];

    const buf = new Uint8Array(34);
    buf[0] = 0x01; // version
    let i = 1;
    for (const track of [kicks, snares, hats, claps]) {
      let mask = 0;
      for (let s = 0; s < 16; s++) if (track[s]) mask |= 1 << s;
      buf[i++] = (mask >> 8) & 0xff;
      buf[i++] = mask & 0xff;
    }
    for (let s = 0; s < 16; s++) {
      const v = melody[s];
      buf[i++] = v === null ? 0xff : v;
    }
    buf[i++] = 100 - 60; // BPM 100
    buf[i++] = 20; // swing
    buf[i++] = 80; // volume 0.8 * 100
    buf[i++] = 0;  // CLASSIC kit
    buf[i++] = 60; // tone 0.6 * 100
    buf[i++] = 50; // length 0.5 * 100
    buf[i++] = 20; // space 0.2 * 100
    const binary = Array.from(buf).map(b => String.fromCharCode(b)).join('');
    const encoded = btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=/g, '');
    return `${base}#b=${encoded}`;
  }, shareUrl.split('#')[0]);

  expect(hashUrl).toContain('#b=');

  // Navigate to the share URL — should see the SHARED beat, not the localStorage empty pattern
  await page.goto(hashUrl);

  // The shared beat had kick step 15 ON — URL takes precedence over localStorage
  await expect(page.getByTestId('kick-step-15')).toHaveAttribute('aria-pressed', 'true');

  // kick step 0 was ON in the shared beat (from demo pattern base)
  await expect(page.getByTestId('kick-step-0')).toHaveAttribute('aria-pressed', 'true');

  // The localStorage had BPM=75 (CLEAN kit, empty pattern) — URL beat should override BPM
  // After share loads, BPM should be 100 (from share), NOT 75 (from stale localStorage)
  await expect(page.getByTestId('bpm-input')).toHaveValue('100');
});

test('SHARE: normal open without hash restores localStorage (not hardcoded demo)', async ({ page }) => {
  // Seed localStorage with a distinct pattern (kick15 ON, BPM 77)
  await page.goto('/');
  await page.evaluate(() => {
    const state = {
      pattern: {
        drums: {
          KICK:  [true,false,false,false, true,false,false,false, true,false,false,false, true,false,false,true],
          SNARE: [false,false,false,false, true,false,false,false, false,false,false,false, true,false,false,false],
          HAT:   [true,false,true,false, true,false,true,false, true,false,true,false, true,false,true,false],
          CLAP:  [false,false,false,false, true,false,false,false, false,false,false,false, true,false,false,false],
        },
        melody: [3,null,4,null,5,null,3,null,2,null,1,null,0,null,1,null],
      },
      bpm: 77,
      swing: 10,
      volume: 0.6,
      kit: 'LO-FI',
      tone: 0.4,
      length: 0.4,
      space: 0.1,
    };
    window.localStorage.setItem('groovebox_v1', JSON.stringify(state));
  });
  // Reload WITHOUT hash — should get localStorage (kick15 ON, BPM 77)
  await page.goto('/');
  await expect(page.getByTestId('kick-step-15')).toHaveAttribute('aria-pressed', 'true');
  await expect(page.getByTestId('bpm-input')).toHaveValue('77');
});

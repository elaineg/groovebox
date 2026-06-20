import { test, expect } from '@playwright/test';

// Baseline: page loads, shows the wordmark, no console errors.
test('landing page loads and shows GROOVEBOX wordmark', async ({ page }) => {
  const errors: string[] = [];
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  const resp = await page.goto('/');
  expect(resp?.status()).toBe(200);
  // The wordmark is present
  await expect(page.locator('.wordmark')).toBeVisible();
  expect(errors.filter(e => !e.includes('AudioContext'))).toEqual([]);
});

// Demo pattern: non-empty grid on cold load
test('demo pattern is pre-loaded (non-empty grid)', async ({ page }) => {
  await page.goto('/');
  // At least one kick step should be on (DEMO_PATTERN has step 0 on)
  const kickStep0 = page.getByTestId('kick-step-0');
  await expect(kickStep0).toBeVisible();
  const pressed = await kickStep0.getAttribute('aria-pressed');
  expect(pressed).toBe('true');
});

// PLAY button is visible and labeled
test('PLAY button is visible and accessible', async ({ page }) => {
  await page.goto('/');
  const playBtn = page.getByTestId('play-stop-btn');
  await expect(playBtn).toBeVisible();
  const label = await playBtn.getAttribute('aria-label');
  expect(label).toBe('PLAY');
});

// Drum cell toggling
test('toggling a drum cell flips aria-pressed', async ({ page }) => {
  await page.goto('/');
  // Find a cell that starts OFF (step 1 of kick is off in demo)
  const kickStep1 = page.getByTestId('kick-step-1');
  await expect(kickStep1).toBeVisible();
  const before = await kickStep1.getAttribute('aria-pressed');
  await kickStep1.click();
  const after = await kickStep1.getAttribute('aria-pressed');
  expect(before).not.toBe(after);
});

// Melody track: 6 rows visible, each accessible
test('melody track has 6 rows (pentatonic scale)', async ({ page }) => {
  await page.goto('/');
  // 6 melody rows => 6 * 16 = 96 melody cells with data-testid melody-r*
  const cells = page.locator('[data-testid^="melody-r"][data-testid*="-step-"]');
  // Minimum: at least 6 rows * 1 step visible = some cells
  const count = await cells.count();
  expect(count).toBe(6 * 16); // 6 rows × 16 steps
});

// Mono melody: tapping a second row in same column moves the note
test('melody is mono: tapping second row in same step moves note', async ({ page }) => {
  await page.goto('/');
  // Clear step 0 of melody first by clicking whichever row is on
  // Then put note on row 0 step 0
  const step0row0 = page.getByTestId('melody-r0-step-0');
  const step0row1 = page.getByTestId('melody-r1-step-0');

  // Set row 0 step 0 to ON
  const r0pressed = await step0row0.getAttribute('aria-pressed');
  if (r0pressed !== 'true') await step0row0.click();
  await expect(step0row0).toHaveAttribute('aria-pressed', 'true');

  // Now click row 1 step 0 => should turn ON row1 and turn OFF row0 (mono)
  await step0row1.click();
  await expect(step0row1).toHaveAttribute('aria-pressed', 'true');
  await expect(step0row0).toHaveAttribute('aria-pressed', 'false');
});

// BPM stepper
test('BPM stepper changes value', async ({ page }) => {
  await page.goto('/');
  const bpmInput = page.getByTestId('bpm-input');
  await expect(bpmInput).toBeVisible();
  const initial = await bpmInput.inputValue();
  // Click increase button
  await page.getByLabel('Increase tempo').click();
  const after = await bpmInput.inputValue();
  expect(parseInt(after)).toBe(parseInt(initial) + 1);
});

// RANDOM yields non-empty pattern
test('RANDOM button produces a non-empty pattern', async ({ page }) => {
  await page.goto('/');
  // Clear first
  const clearBtn = page.getByTestId('clear-btn');
  await clearBtn.click(); // first click = confirm prompt
  await clearBtn.click(); // second click = confirm
  // Click RANDOM
  await page.getByTestId('random-btn').click();
  // At least one kick step should now be on (KICK[0] is always true in randomPattern)
  const kickStep0 = page.getByTestId('kick-step-0');
  const pressed = await kickStep0.getAttribute('aria-pressed');
  expect(pressed).toBe('true');
});

// CLEAR requires confirm
test('CLEAR button requires two clicks (confirm gate)', async ({ page }) => {
  await page.goto('/');
  // First click shows confirm text
  const clearBtn = page.getByTestId('clear-btn');
  await clearBtn.click();
  const label = await clearBtn.getAttribute('aria-label');
  expect(label).toContain('Confirm');
  // Second click clears
  await clearBtn.click();
  // All kicks should now be off
  const kickStep0 = page.getByTestId('kick-step-0');
  const pressed = await kickStep0.getAttribute('aria-pressed');
  expect(pressed).toBe('false');
});

// PRESETS dropdown
test('PRESETS button opens dropdown with options', async ({ page }) => {
  await page.goto('/');
  await page.getByTestId('presets-btn').click();
  await expect(page.getByTestId('preset-CLASSIC')).toBeVisible();
  await expect(page.getByTestId('preset-CHILL')).toBeVisible();
});

// Kit buttons
test('KIT buttons are accessible and selectable', async ({ page }) => {
  await page.goto('/');
  const lofiBtn = page.getByTestId('kit-lofi');
  await expect(lofiBtn).toBeVisible();
  await lofiBtn.click();
  await expect(lofiBtn).toHaveAttribute('aria-pressed', 'true');
});

// localStorage restore
test('pattern persists across page reload via localStorage', async ({ page }) => {
  await page.goto('/');
  // Turn on kick step 15 (should be off in demo)
  const kickStep15 = page.getByTestId('kick-step-15');
  const before = await kickStep15.getAttribute('aria-pressed');
  if (before !== 'true') await kickStep15.click();
  await expect(kickStep15).toHaveAttribute('aria-pressed', 'true');

  // Reload
  await page.reload();
  const after = page.getByTestId('kick-step-15');
  await expect(after).toHaveAttribute('aria-pressed', 'true');
});

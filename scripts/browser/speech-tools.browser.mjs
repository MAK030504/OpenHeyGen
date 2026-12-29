import { readFile } from 'node:fs/promises';
import { button, expect, test } from './fixtures.mjs';

for (const width of [1440, 390]) {
  test('voice tools open editable scripts and explain setup before collecting a recording at ' + width, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    await page.goto('./#/tool/ai-voice-generator');
    await button(page, 'Quick lesson').click();
    const field = page.locator('.ht-narration textarea');
    await expect(field).toHaveValue(/pencil/);
    await field.fill('Today we take the train.');
    await page.getByRole('link', { name: 'Use your own voice', exact: true }).click();
    await expect(page.getByRole('heading', { name: 'Clone your voice' })).toBeVisible();
    await expect(page.getByRole('link', { name: 'Set up voice cloning' })).toHaveAttribute('href', '#/settings?stage=voice');
    await page.getByRole('link', { name: 'Use a ready-made voice instead' }).click();
    await expect(field).toHaveValue('Today we take the train.');
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(width);
  });

  test('translation intake opens timed captions and restores a per-language recording at ' + width, async ({ page }) => {
    test.setTimeout(60_000);
    await page.setViewportSize({ width, height: 900 });
    await page.goto('./#/video-translate');
    await page.getByLabel('Translate to', { exact: true }).selectOption('French');
    await button(page, 'Try an example video').click();
    await expect(page).toHaveURL(/#\/translate$/);
    await expect(button(page, 'Translate to: French')).toBeVisible();
    const line = page.getByLabel('Cue 1 text');
    await expect(line).toHaveValue(/Take a quiet moment/);
    await page.getByLabel('Create a manual translation').selectOption('French');
    await line.fill('Un moment de calme.');
    await button(page, 'Save draft').click();
    await expect(page.getByRole('group', { name: 'Edit history' })).toContainText('Saved in this browser');
    await page.goto('./#/translate/ai-dubbing');
    await page.reload();
    await expect(line).toHaveValue('Un moment de calme.');
    const event = page.waitForEvent('download');
    await button(page, 'Download SRT').click();
    expect(await readFile(await (await event).path(), 'utf8')).toContain('Un moment de calme.');
    await button(page, 'Original').click();
    await expect(line).toHaveValue(/Take a quiet moment/);
    page.once('dialog', dialog => dialog.accept());
    await page.getByLabel('Recording for cue 1').setInputFiles('apps/web/public/showcase/speech.wav');
    await button(page, 'Save draft').click();
    await expect(page.getByRole('group', { name: 'Edit history' })).toContainText('Saved in this browser');
    await page.reload();
    await expect(button(page, 'Remove recording')).toBeVisible();
    await button(page, 'Preview dub').click();
    await expect(page.getByLabel('Dub preview')).toHaveAttribute('src', /^blob:/);
    await button(page, 'Dub and export WebM').click();
    const video = page.locator('.mg-result video');
    await expect(video).toHaveJSProperty('videoWidth', 1280, { timeout: 35_000 });
    const download = page.waitForEvent('download');
    await page.locator('.mg-result a[download]').click();
    const bytes = await readFile(await (await download).path());
    expect(bytes.subarray(0, 4).toString('hex')).toBe('1a45dfa3');
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(width);
  });
}

import { readFile } from 'node:fs/promises';
import { button, expect, test } from './fixtures.mjs';
import { redSquare } from './studio-media.mjs';

test('the editable Studio example can go straight to export with the changed words', async ({ page }) => {
  await page.goto('./#/platform/ai-studio');
  const example = page.locator('.hp-split');
  await button(example, 'Edit scene 2').click();
  await example.getByLabel('Scene script').fill('The orchard opens at noon.');
  await button(example, 'Open in Studio').click();
  await expect(page.locator('.ed-scene.on')).toHaveAttribute('aria-label', 'Scene 2');
  await expect(page.getByLabel('Script for scene 2', { exact: true })).toHaveValue('The orchard opens at noon.');
  await button(page, 'Generate').click();
  const dialog = page.getByRole('dialog');
  await expect(button(dialog, 'Export video')).toBeEnabled();
  await expect(dialog.locator('.ed-plan li')).toHaveCount(3);
});

async function movieSamples(page, file) {
  const base64 = (await readFile(await file.path())).toString('base64');
  return page.evaluate(async source => {
    const movie = document.createElement('video');
    movie.muted = true;
    const url = URL.createObjectURL(new Blob([Uint8Array.from(atob(source), c => c.charCodeAt(0))], {type:'video/webm'}));
    const wait = event => new Promise((resolve, reject) => {
      movie.addEventListener(event, resolve, {once:true});
      movie.onerror = () => reject(Error(movie.error?.message ?? 'Video decode failed'));
    });
    try {
      const ready = wait('loadeddata');
      movie.src = url;
      await ready;
      const canvas = document.createElement('canvas');
      canvas.width = 320;
      canvas.height = 180;
      const ctx = canvas.getContext('2d', {willReadFrequently:true});
      const frame = async time => {
        const seek = wait('seeked');
        movie.currentTime = time;
        await seek;
        ctx.drawImage(movie, 0, 0, canvas.width, canvas.height);
        // A red marker must turn up on the right after the cut, clear of its original location.
        return [.4, .7].map(x => {
          const [r, g, b] = ctx.getImageData(canvas.width*x, canvas.height/2, 1, 1).data;
          return r > 210 && g < 50 && b < 50;
        });
      };
      return { duration: movie.duration, first: await frame(.6), second: await frame(2.25) };
    } finally {
      movie.removeAttribute('src');
      movie.load();
      URL.revokeObjectURL(url);
    }
  }, base64);
}

for (const width of [1440, 390]) test('import, edit, reopen and decode a silent Studio video at ' + width, async ({ page }) => {
  test.setTimeout(60_000);
  const phone = width === 390;
  await page.setViewportSize({width, height:900});
  await page.addInitScript(() => {
    const supported = MediaRecorder.isTypeSupported.bind(MediaRecorder);
    MediaRecorder.isTypeSupported = type => !type.startsWith('video/mp4') && supported(type);
  });
  await page.goto('./#/ai-studio');
  await button(page.locator('.hp-split'), 'Start blank').click();
  await page.getByLabel('Video title', {exact:true}).fill('Orchard sign');
  await button(page, 'Use without narration').click();
  const cut = async (number, seconds) => {
    const field = page.getByLabel('Scene ' + number + ' length in seconds');
    await field.fill(seconds);
    await field.press('Enter');
  };
  await cut(1, '1.5');
  await button(page, 'Add scene').click();
  await cut(2, '2');
  if (phone) await button(page, 'Tools').click();
  await button(page, 'Media').click();
  await page.getByLabel('Upload pictures').setInputFiles(await redSquare(page));
  await button(page, 'marker.png').click();
  await button(page, 'Add to scene').click();
  if (phone) await button(page, 'Canvas').click();
  const layer = page.locator('.ed-box[aria-label="marker.png"]');
  const left = () => layer.evaluate(node => parseFloat(node.style.left));
  await expect(layer).toHaveAttribute('aria-pressed', 'true');
  const original = await left();
  for (let i = 0; i < 4; i++) await layer.press('Shift+ArrowRight');
  await expect.poll(left).toBeCloseTo(original + 20);
  await button(page, 'Undo').click();
  await expect.poll(left).toBeCloseTo(original);
  await button(page, 'Redo').click();
  await expect.poll(left).toBeCloseTo(original + 20);
  const seek = page.getByRole('slider', {name:'Preview position in seconds'});
  await seek.fill('0.6');
  await expect(button(page, /^Scene 1, 1\.5 seconds/)).toHaveAttribute('aria-current', 'true');
  await expect(layer).toHaveCount(0);
  await seek.fill('2.25');
  await layer.focus();
  await button(page, 'Preview speed, 1x').click();
  await page.getByRole('menuitemradio', {name:'1.5x', exact:true}).click();
  await button(page, 'Zoom in').click();
  const zoom = await page.locator('.ed-zoom-now').getAttribute('aria-label');
  await page.keyboard.press('Control+s');
  await expect(button(page, 'Saved in this browser. Save now')).toBeVisible();
  await button(page, 'Back to projects').click();
  await page.getByRole('link', {name:'Open Orchard sign'}).click();
  if (phone) await expect(button(page, 'Canvas')).toHaveAttribute('aria-pressed', 'true');
  await expect(button(page, /^Scene 2, 2\.0 seconds/)).toHaveAttribute('aria-current', 'true');
  await expect(layer).toHaveAttribute('aria-pressed', 'true');
  await expect.poll(left).toBeCloseTo(original + 20);
  await expect(page.locator('.ed-zoom-now')).toHaveAttribute('aria-label', zoom);
  await expect(seek).toHaveValue('2.25');
  await expect(button(page, 'Preview speed, 1.5x')).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
  await button(page, 'Generate').click();
  const dialog = page.getByRole('dialog');
  await button(dialog, 'Export video').click();
  await expect(button(dialog, 'Download')).toBeVisible({timeout:30_000});
  const download = page.waitForEvent('download');
  await button(dialog, 'Download').click();
  const movie = await download;
  expect(movie.suggestedFilename()).toMatch(/\.webm$/);
  expect(await movie.failure()).toBeNull();
  const samples = await movieSamples(page, movie);
  expect(samples.duration).toBeCloseTo(3.5, 1);
  expect(samples.first).toEqual([false, false]);
  expect(samples.second).toEqual([false, true]);
});

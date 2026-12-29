import { readFile } from 'node:fs/promises';
import { button, expect, test } from './fixtures.mjs';
import { read } from './recorded-project.mjs';

const path = './#/tool/ai-captions';
const clip = await read('postcard.mp4');
const input = '1\n00:00:00,500 --> 00:00:03,000\nOriginal caption';
const field = (page, name) => page.getByLabel(name, {exact:true});
async function download(page, target) {
  const waiting = page.waitForEvent('download');
  await target.click();
  const file = await waiting;
  return { name: file.suggestedFilename(), bytes: await readFile(await file.path()) };
}

for (const width of [1440, 390]) {
  test('caption edits, crop, style, playhead and audio survive closing at ' + width, async ({page}) => {
    test.setTimeout(120_000);
    await page.setViewportSize({width, height: 860});
    await page.goto(path);
    await page.locator('input[type=file]').first().setInputFiles({name:'Trip.mp4', mimeType:'video/mp4', buffer:clip});
    await page.getByLabel('Import SRT, VTT or text').setInputFiles({
      name: 'Trip.srt', mimeType: 'application/x-subrip', buffer: Buffer.from(input),
    });
    const cue = field(page, 'Caption 1');
    await expect(cue).toHaveValue('Original caption');
    await cue.fill('Postcard from home');
    await button(page, 'Undo').click();
    await expect(cue).toHaveValue('Original caption');
    await button(page, 'Redo').click();
    await expect(cue).toHaveValue('Postcard from home');
    await field(page, 'start 1').fill('1.25');
    await page.getByLabel('Spoken language for Whisper').selectOption('French');
    await page.getByLabel('Video format').selectOption('1:1');
    await page.locator('.ht-caption-look summary').click();
    await page.getByRole('combobox', {name:'Font', exact:true}).selectOption('serif');
    await field(page, 'Text color').fill('#ff00ff');
    await field(page, 'Text size').press('End');
    await field(page, 'Caption position').press('Home');
    await button(page, 'Save my style').click();
    await expect(page.getByText('Style saved in this browser')).toBeVisible();
    await button(page, 'Mute preview').click();
    await button(page, 'Seek').click();
    await expect(field(page, 'Video position')).toHaveValue('1.25');
    await button(page, 'Save and close').click();
    await expect(page).toHaveURL(/#\/tool$/);
    await page.reload();
    await page.goto(path);
    await expect(cue).toHaveValue('Postcard from home');
    await expect(page.getByLabel('Video format')).toHaveValue('1:1');
    await expect(page.getByLabel('Spoken language for Whisper')).toHaveValue('French');
    await expect(field(page, 'Text size')).toHaveValue('2');
    await expect(field(page, 'Text color')).toHaveValue('#ff00ff');
    await expect(field(page, 'Caption position')).toHaveValue('12');
    await expect(field(page, 'Video position')).toHaveValue('1.25');
    await expect(button(page, 'Unmute preview')).toBeVisible();
    await expect.poll(() => page.locator('.ht-player video').evaluate(v => v.currentTime)).toBeCloseTo(1.25, 2);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(width);
    const srt = await download(page, button(page, 'Download SRT'));
    expect(srt.bytes.toString()).toContain('00:00:01,250 --> 00:00:03,000\nPostcard from home');
    const text = await download(page, button(page, 'Download TXT'));
    expect(text.bytes.toString()).toBe('Postcard from home');
    if (width === 390) return;

    await button(page, 'Export WebM').click();
    const link = page.locator('.mg-result a[download]');
    await expect(link).toBeVisible({timeout: 90_000});
    const result = await download(page, link);
    expect(result.name).toMatch(/\.webm$/i);
    const rendered = await page.evaluate(async encoded => {
      const data = Uint8Array.from(atob(encoded), ch => ch.charCodeAt(0));
      const audio = await new OfflineAudioContext(1, 1, 16000).decodeAudioData(data.buffer.slice(0));
      const video = document.createElement('video');
      const source = URL.createObjectURL(new Blob([data], { type:'video/webm' }));
      try {
        await new Promise((resolve, reject) => { video.onloadeddata = resolve; video.onerror = reject; video.src = source; });
        const canvas = document.createElement('canvas');
        canvas.width = video.videoWidth;
        canvas.height = video.videoHeight;
        const ctx = canvas.getContext('2d');
        const countText = async t => {
          await new Promise(resolve => { video.onseeked = resolve; video.currentTime = t; });
          ctx.drawImage(video, 0, 0);
          const pixels = ctx.getImageData(0, 0, canvas.width, canvas.height / 2).data;
          let count = 0;
          for (let i = 0; i < pixels.length; i += 4)
            if (pixels[i] > 190 && pixels[i+1] < 60 && pixels[i+2] > 190) count++;
          return count;
        };
        return { width:canvas.width, height:canvas.height, audio:audio.getChannelData(0).some(s => Math.abs(s) > .02),
          before:await countText(.75), active:await countText(2), after:await countText(4) };
      } finally { URL.revokeObjectURL(source); }
    }, result.bytes.toString('base64'));
    expect(rendered).toMatchObject({ width: 960, height: 960, audio: true });
    expect(rendered.active).toBeGreaterThan(Math.max(rendered.before, rendered.after) + 500);
  });
}

test('the narrated example is editable without a model download', async ({page}) => {
  await page.goto(path);
  await button(page, 'Try an example video').click();
  await expect(field(page, 'Caption 1')).toHaveValue('Take a quiet moment.');
  await button(page, 'Delete').first().click();
  await page.keyboard.press('Control+z');
  await expect(field(page, 'Caption 1')).toHaveValue('Take a quiet moment.');
  await page.keyboard.press('Control+Shift+z');
  await expect(field(page, 'Caption 1')).toHaveValue(/^Listen to the waves/);
  page.once('dialog', async dialog => { await dialog.dismiss(); });
  await button(page, 'Automatic transcription').click();
  await expect(field(page, 'Caption 1')).toHaveValue(/^Listen to the waves/);
});

// Opt in only for the final model run. The ordinary browser tests remain offline.
if (process.env.VERIFY_CAPTION_MODEL === 'yes') test('local speech recognition times a user-supplied narration', async ({page}) => {
  test.setTimeout(240_000);
  await page.context().route(/^https:\/\/(?:[a-z0-9-]+\.)*(?:huggingface\.co|hf\.co)\//i, route => {
    if (['GET', 'HEAD', 'OPTIONS'].includes(route.request().method())) return route.continue();
    return route.fallback();
  });
  await page.goto(path);
  await page.locator('input[type=file]').first().setInputFiles({name:'Input.mp4', mimeType:'video/mp4', buffer:clip});
  await expect(field(page, 'Caption 1')).toHaveCount(0);
  page.once('dialog', async dialog => {
    expect(dialog.message()).toMatch(/Whisper Tiny/);
    await dialog.accept();
  });
  await button(page, 'Automatic transcription').click();
  await expect(button(page, 'Download SRT')).toBeEnabled({timeout: 225_000});
  const result = (await download(page, button(page, 'Download SRT'))).bytes.toString();
  expect(result).toMatch(/00:00:0\d,\d{3} --> 00:00:0\d,\d{3}/);
  expect(result).toMatch(/quiet|waves|sea air/i);
  await button(page, 'Save draft').click();
  await expect(page.getByText('Saved in this browser', {exact:true})).toBeVisible();
  await page.reload();
  expect((await download(page, button(page, 'Download SRT'))).bytes.toString()).toBe(result);
});

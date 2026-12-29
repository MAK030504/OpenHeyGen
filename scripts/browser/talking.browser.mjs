import { button, expect, test } from './fixtures.mjs';

// A sustained sound surrounded by silence makes opening and closing independently testable.
function recording() {
  const rate = 16000;
  const size = rate * 2 * 2;
  const wav = Buffer.alloc(44 + size);
  wav.write('RIFF');
  wav.writeUInt32LE(36 + size, 4);
  wav.write('WAVEfmt ', 8);
  wav.writeUInt32LE(16, 16);
  wav.writeUInt16LE(1, 20);
  wav.writeUInt16LE(1, 22);
  wav.writeUInt32LE(rate, 24);
  wav.writeUInt32LE(rate * 2, 28);
  wav.writeUInt16LE(2, 32);
  wav.writeUInt16LE(16, 34);
  wav.write('data', 36);
  wav.writeUInt32LE(size, 40);
  for (let i = rate * .6; i < rate * 1.4; i++) wav.writeInt16LE(9000 * Math.sin(i * 2 * Math.PI * 220 / rate), 44 + i * 2);
  return { name: 'test.wav', mimeType: 'audio/wav', buffer: wav };
}

async function movement(video) {
  await expect.poll(() => video.evaluate(v => v.readyState)).toBeGreaterThanOrEqual(2);
  const result = await video.evaluate(async video => {
    const canvas = document.createElement('canvas');
    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;
    const g = canvas.getContext('2d', { willReadFrequently: true });
    const frames = [];
    for (const seconds of [.3, 1, 1.74]) {
      const seek = new Promise(resolve => video.addEventListener('seeked', resolve, { once: true }));
      video.currentTime = seconds;
      await seek;
      g.drawImage(video, 0, 0);
      frames.push(g.getImageData(canvas.width / 2 - 85, canvas.height / 2, 170, 130).data);
    }
    function changes(index) {
      let count = 0;
      for (let i = 0; i < frames[0].length; i += 4) if (Math.abs(frames[0][i] - frames[index][i]) > 55) count++;
      return count;
    }
    return { opening: changes(1), closing: changes(2) };
  });
  expect(result.opening).toBeGreaterThan(320);
  expect(result.closing).toBeLessThan(90);
}

async function prepare(page) {
  await page.goto('./#/tool/talking-avatar');
  await expect(page.getByRole('group', {name:'Illustrated presenters'}).getByRole('button')).toHaveCount(12);
  await button(page, 'Sky').click();
  await page.getByLabel('Voice recording').setInputFiles(recording());
  await expect(button(page, 'Export WebM')).toBeDisabled();
  await page.getByRole('radio', {name:/AI-generated/}).check();
  await page.getByRole('checkbox', { name:/I confirm/ }).check();
  await expect(button(page, 'Export WebM')).toBeEnabled();
}
test('the talking avatar exports a mouth that opens and closes with narration', async ({page}) => {
  await prepare(page);
  await button(page, 'Export WebM').click();
  await movement(page.locator('.mg-result video'));
  await button(page, 'Save to library').click();
  await expect(button(page, 'Saved')).toBeDisabled();
  await button(page, 'Remove audio').click();
  await expect(button(page, 'Export WebM')).toBeDisabled();
});
test('Studio retains the editable animation and renders it after reload', async ({page}) => {
  test.setTimeout(60000);
  await prepare(page);
  await button(page, 'Edit in Studio').click();
  await expect(page).toHaveURL(/#\/studio\//);
  await page.reload();
  await button(page.getByRole('toolbar', { name: 'Tools' }), 'Avatar').click();
  const motion = page.getByRole('combobox', { name: 'Voice animation' });
  await expect(motion).toHaveValue('lively');
  await motion.selectOption('gentle');
  await button(page, 'Generate').click();
  const dialog = page.getByRole('dialog');
  await button(dialog, 'Generate 1 scene').click();
  await button(dialog, 'Export video').click();
  await expect(button(dialog, 'Download')).toBeVisible({timeout:30000});
  await button(dialog, 'Close').click();
  await page.goto('./#/videos');
  await page.locator('a[href^="#/watch/"]').first().click();
  await movement(page.locator('.wa-player video'));
});

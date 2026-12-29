import { test, expect } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { button } from './fixtures.mjs';

async function open(page) {
  await page.goto('./#/translate');
  const file = page.waitForEvent('filechooser');
  await button(page, 'Browse local files').click();
  await (await file).setFiles('docs/local-runs/postcard.mp4');
  const source = '1\n00:00:00,250 --> 00:00:04,000\nWelcome.\n\n2\n00:00:01,000 --> 00:00:05,000\nThank you.\n';
  await page.getByLabel('Import subtitles or script').setInputFiles({
    name:'words.srt', mimeType:'text/plain', buffer:Buffer.from(source)
  });
  return source;
}

async function preview(page) {
  await button(page,'Preview dub').click();
  const audio = page.getByLabel('Dub preview');
  await expect(audio).toBeVisible({timeout:180000});
  const stats = await audio.evaluate(async el=>{
    const data = await (await fetch(el.src)).arrayBuffer();
    const ctx = new OfflineAudioContext(2,48000,48000);
    const clip = await ctx.decodeAudioData(data);
    const samples = clip.getChannelData(0);
    return {channels:clip.numberOfChannels, seconds:clip.duration,
      first:samples.findIndex(x=>Math.abs(x)>.0001)/48000};
  });
  expect(stats.channels).toBe(2);
  expect(stats.seconds).toBeCloseTo(await page.locator('video').first().evaluate(el=>el.duration),3);
  return stats;
}

test('retain simultaneous recordings, stems, overrun warnings, SRT and a real dubbed video',async({page})=>{
  test.setTimeout(120000);
  const source = await open(page);
  const input = 'docs/local-runs/speech.wav';
  for (const i of [1,2]) {
    page.once('dialog', dialog => dialog.accept());
    await page.getByLabel('Recording for cue '+i).setInputFiles(input);
  }
  await page.getByText('Background audio · 0 of 2 tracks').click();
  await page.getByLabel('Add music').setInputFiles(input);
  await page.getByLabel('Add ambience').setInputFiles(input);
  await page.getByLabel(/Music volume/).fill('10');
  await button(page,'Undo').click();
  await expect(page.getByLabel(/Music volume/)).toHaveValue('25');
  await button(page,'Redo').click();
  await expect(page.getByLabel(/Music volume/)).toHaveValue('10');
  expect((await preview(page)).first).toBeGreaterThanOrEqual(0);
  await expect(page.getByText(/ran .* over and plays at/)).toHaveCount(2);
  await button(page,'Save audio to library').click();
  await expect(button(page,'Audio saved')).toBeDisabled();
  const downloaded = page.waitForEvent('download');
  await button(page,'Download SRT').click();
  expect(await readFile(await (await downloaded).path(),'utf8')).toBe(source);
  await button(page,'Dub and export WebM').click();
  const output = page.locator('.mg-result video');
  await expect(output).toBeVisible({timeout:90000});
  await expect.poll(()=>output.evaluate(v=>v.videoWidth)).toBeGreaterThan(0);
  expect(await output.evaluate(v=>v.duration)).toBeCloseTo(await page.locator('video').first().evaluate(v=>v.duration),1);
  await button(page,'Remove music').click();
  await expect(output).toHaveCount(0);
  await expect(page.getByLabel('Dub preview')).toHaveCount(0);
});

test('two local voices dub different lines and retain leading silence',async({page})=>{
  test.skip(process.env.REAL_TRANSLATE !== '1','Opt in to the first local voice model download.');
  test.setTimeout(240000);
  await open(page);
  for (const [i,name] of ['Heart','Bella'].entries()) {
    const row = page.locator('.tr-cue').nth(i);
    await button(row,'Set cue voice').click();
    const modal = page.getByRole('dialog');
    await button(modal,new RegExp('^'+name)).click();
    await button(modal,'Next').click();
    await expect(button(row,name)).toBeVisible();
  }
  const {first} = await preview(page);
  expect(first).toBeGreaterThanOrEqual(.2499);
  expect(first).toBeLessThan(1);
});

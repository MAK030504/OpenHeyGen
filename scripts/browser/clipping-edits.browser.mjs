import {button,expect,test} from './fixtures.mjs';

test('cut and restore transcript words, follow speakers, save the queue and export captioned clips',async({page})=>{
  test.setTimeout(90000);
  await page.goto('./#/clipping');
  await page.locator('main input[type=file][accept*="video/"]').first().setInputFiles('docs/local-runs/postcard.mp4');
  await page.getByLabel(/Add timed captions/).setInputFiles({name:'postcard.vtt',mimeType:'text/vtt',buffer:Buffer.from(
    'WEBVTT\n\n00:00.000 --> 00:01.400\n<v Reader>Take a quiet moment.\n\n00:01.500 --> 00:01.900\n<v Guest>Listen\n\n00:01.900 --> 00:03.000\n<v Guest>to the waves,\n\n00:03.000 --> 00:05.200\n<v Guest>and breathe in the fresh sea air.'
  )});
  await page.getByLabel('Find moments by keyword').fill('waves');
  await expect(page.locator('.cl-picks button').first()).toContainText('waves');
  await page.getByLabel('Follow Guest').press('End');
  const listen=button(page,'Guest: Listen');
  await listen.click();
  await expect(listen).toHaveAttribute('aria-pressed','true');
  await button(page,'Undo').click();
  await expect(listen).toHaveAttribute('aria-pressed','false');
  await button(page,'Redo').click();
  await button(page,'Restore all words').click();
  await page.getByLabel('End (s)').fill('1.4');
  await button(page,'Add to batch').click();
  await page.getByLabel('End (s)').fill('3');
  await page.getByLabel('Start (s)').fill('1.5');
  await listen.click();
  await button(page,'Add to batch').click();
  await button(page,'Save draft').click();
  await expect(page.getByText('Draft saved in this browser.')).toBeVisible();
  await page.reload();
  await button(page,'Open saved draft').click();
  await expect(page.getByLabel('Follow Guest')).toHaveValue('100');
  await expect(listen).toHaveAttribute('aria-pressed','true');
  await button(page,'Export clip').click();
  const video=page.locator('.mg-result video');
  await expect(video).toHaveJSProperty('videoWidth',720,{timeout:25000});
  expect(await video.evaluate(el=>el.duration)).toBeCloseTo(1.1,1);
  const audio=await video.evaluate(async el=>new OfflineAudioContext(1,1,48000).decodeAudioData(await (await fetch(el.src)).arrayBuffer()).then(b=>b.duration));
  expect(audio).toBeCloseTo(1.1,1);
  await button(page,'Save batch to library (2)').click();
  await expect(page.getByText('2 clips saved to the library.')).toBeVisible({timeout:30000});
  await button(page,'Replace').click();
  await button(page,'Library').click();
  await expect(page.getByRole('dialog').getByRole('button',{name:/postcard\.mp4 .*\.webm/})).toHaveCount(2);
});

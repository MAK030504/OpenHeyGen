import { test, expect } from '@playwright/test';
import { button } from './fixtures.mjs';

async function open(page) {
  await page.goto('./#/translate');
  const file = page.waitForEvent('filechooser');
  await button(page, 'Browse local files').click();
  await (await file).setFiles('docs/local-runs/postcard.mp4');
  await page.getByLabel('Import subtitles or script').setInputFiles({
    name:'words.srt', mimeType:'text/plain', buffer:Buffer.from('1\n00:00:00,000 --> 00:00:05,000\nA quiet moment.\n')
  });
}

test('correct speakers, mark faces and save simultaneous recording cues', async ({page}) => {
  await open(page);
  await page.getByLabel('Speaker for cue 1').fill('Host');
  await button(page,'Mark face').click();
  const modal = page.getByRole('dialog');
  await modal.getByLabel('Horizontal').fill('25');
  await modal.getByLabel('Vertical').fill('32');
  await button(modal,'Save face mark').click();
  await button(page,'Lock cue 1').click();
  await expect(page.getByLabel('Cue 1 text')).toBeDisabled();
  await button(page,'Add overlapping line').click();
  await page.getByLabel('Cue 2 text').fill('Another speaker');
  await page.getByLabel('Speaker for cue 2').fill('Guest');
  await button(page,'Set voice for Guest').click();
  await button(modal,/^Bella/).click();
  await button(modal,'Next').click();
  await expect(button(page,'Bella')).toBeVisible();
  await button(page,'Save draft').click();
  await expect(page.getByText('Draft saved in this browser.')).toBeVisible();
  await page.reload();
  await button(page,'Open saved draft').click();
  await expect(page.getByLabel('Cue 1 text')).toBeDisabled();
  await expect(page.getByLabel('Speaker for cue 2')).toHaveValue('Guest');
  await expect(button(page,'Bella')).toBeVisible();
  await button(page,'Review face').click();
  await expect(modal.getByLabel('Horizontal')).toHaveValue('25');
  await expect(modal.getByLabel('Vertical')).toHaveValue('32');
});

test('pyannote reads an actual soundtrack and suggests the first speaker locally', async ({page})=>{
  test.skip(process.env.REAL_TRANSLATE !== '1','Opt in to downloading the free speaker model.');
  test.setTimeout(120000);
  await open(page);
  await button(page,'Find speakers').click();
  await expect(page.getByLabel('Speaker for cue 1')).toHaveValue(/^Speaker [123]$/,{timeout:90000});
});

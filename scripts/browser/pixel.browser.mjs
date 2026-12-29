import {button,expect,test} from './fixtures.mjs';

test('phone can start with local pixel art, fix long prompts and correct a variation before downloading',async({page})=>{
  await page.setViewportSize({width:390,height:844});
  await page.goto('./#/creative/image');
  await expect(button(page,'Pixel art')).toHaveAttribute('aria-pressed','true');
  await expect(page.getByText(/16 × 16 PNG.*36 MB/)).toBeVisible();
  const prompt=page.getByLabel('Describe your image');
  await prompt.fill('one two three four five six seven eight nine ten eleven twelve thirteen');
  await button(page,'Generate').click();
  await expect(page.getByRole('alert')).toHaveText(/12 words/);
  await prompt.fill('An apple');
  await page.getByLabel('Variation').fill('-2');
  await button(page,'Generate').click();
  await expect(page.getByRole('alert')).toHaveText(/Choose a variation/);
  expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
});

test('a damaged pixel model file stops inference and does not upload the prompt',async({page})=>{
  const paths=[];
  await page.route('**/__models/mini-pixel-art/**',async route=>{
    paths.push(new URL(route.request().url()).pathname);
    await route.fulfill({contentType:'application/octet-stream',body:'wrong bytes'});
  });
  await page.goto('./#/creative/image?mode=pixel');
  await page.getByLabel('Describe your image').fill('An apple');
  await button(page,'Generate').click();
  await expect(page.getByRole('alert')).toHaveText(/Could not verify/);
  expect(paths).toEqual(['/__models/mini-pixel-art/vocab.json']);
  await expect(page.locator('.cr-image figure')).toHaveCount(0);
});

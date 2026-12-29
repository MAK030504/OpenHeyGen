import { button, expect, test } from './fixtures.mjs';

for (const width of [1440,390]) test('walk from the avatar menu to twin review without sending footage at ' + width, async ({ page }) => {
  await page.setViewportSize({ width, height: 900 });
  await page.goto('./#/avatars');
  await button(page,'New avatar').click();
  await page.getByRole('link',{name:'Train a digital twin'}).click();
  await expect(page.getByRole('heading',{ name:'Digital twins' })).toBeVisible();
  await expect(page.getByText('Advanced · account and private storage')).toBeVisible();
  await expect(page.getByText(/TAVUS_API_KEY/)).toBeVisible();
  await page.getByLabel('Choose a recording').setInputFiles('docs/local-runs/postcard.mp4');
  await expect(page.getByText(/Record at least one minute/)).toBeVisible();
  await expect(button(page,'Start paid training')).toHaveCount(0);
  await button(page,'My twins').click();
  await expect(page.getByText(/Connect your account above/)).toBeVisible();
  await button(page,'Videos').click();
  await expect(page.getByText(/Connect your account above/)).toBeVisible();
  expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBe(width);
  await page.getByRole('link',{name:'Back to avatars'}).click();
  await expect(button(page,'New avatar')).toBeVisible();
});

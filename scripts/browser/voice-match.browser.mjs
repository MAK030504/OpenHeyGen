import { button, choosePresenter, expect, test } from './fixtures.mjs';

async function openLibrary(page, theme) {
  const requests = [];
  await page.route('http://127.0.0.1:7717/**', async (route) => {
    const path = new URL(route.request().url()).pathname;
    if (route.request().method() === 'OPTIONS') {
      return route.fulfill({ headers: {
        'access-control-allow-origin': '*', 'access-control-allow-headers': 'authorization',
        'access-control-allow-methods': 'GET', 'access-control-allow-private-network': 'true',
      } });
    }
    requests.push(path);
    const voices = [
      { id: 'a', name: 'Ari', description: 'Warm', language: 'fr' },
      { id: 'b', name: 'Bea', description: 'Warm, calm', language: 'en-US' },
      { id: 'c', name: 'Solo' },
    ];
    await route.fulfill({ headers: { 'access-control-allow-origin': '*' },
      json: path === '/v1/capabilities' ? { voice: { available: true } } : { voices } });
  });
  await page.addInitScript((theme) => {
    localStorage.setItem('ov.settings', JSON.stringify({ sources: { voice: 'local-runner' }, theme }));
    sessionStorage.setItem('ov.keys.local-runner', JSON.stringify({ token: 'test' }));
  }, theme);
  await page.goto('./#/');
  await choosePresenter(page);
  await page.goto('./#/voices');
  await expect(button(page, 'Match an avatar')).toBeVisible();
  return requests;
}

for (const theme of ['light', 'dark']) {
  test(`match a presenter with the keyboard and keep filters in ${theme} mode`, async ({ page }) => {
    const requests = await openLibrary(page, theme);
    const start = button(page, 'Match an avatar');
    await start.focus();
    await page.keyboard.press('Enter');
    const dialog = page.getByRole('dialog', { name: 'Match an avatar' });
    await expect(dialog.getByRole('combobox')).toBeFocused();
    await expect(button(dialog, 'Find voices')).toBeDisabled();
    await page.keyboard.press('Tab');
    await page.keyboard.type('warm calm');
    for (const width of [320, 390, 1440]) {
      await page.setViewportSize({ width, height: 720 });
      await expect(dialog).toBeInViewport();
      expect(await dialog.evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(true);
    }
    await page.keyboard.press('Tab');
    await page.keyboard.press('Tab');
    await page.keyboard.press('Enter');
    await expect(dialog).toHaveCount(0);
    await expect(page.getByRole('heading', { name: 'Matches for Mina' })).toBeVisible();
    await expect(page.locator('.vo-name b')).toHaveText(['Bea', 'Ari']);
    await expect(page.locator('.vo-match-terms')).toHaveText(['Matched warm, calm', 'Matched warm']);
    for (const width of [320, 390, 1440]) {
      await page.setViewportSize({ width, height: 720 });
      expect(await page.locator('.vo').evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(true);
      await expect(button(page, 'Use Bea in a new video')).toBeVisible();
    }
    await button(page, 'Edit match').click();
    await expect(dialog.getByRole('textbox')).toHaveValue('warm calm');
    await dialog.getByRole('textbox').fill('French');
    await page.keyboard.press('Escape');
    await expect(page.locator('.vo-name b')).toHaveText(['Bea', 'Ari']);
    const search = page.getByRole('searchbox', { name: 'Search voices' });
    await search.fill('Solo');
    await expect(page.getByText('No voices match')).toBeVisible();
    await button(page, 'Clear match').first().click();
    await expect(search).toHaveValue('Solo');
    await expect(page.locator('.vo-name b')).toHaveText(['Solo']);
    expect(requests).toEqual(['/v1/capabilities', '/v1/voices']);
  });
}

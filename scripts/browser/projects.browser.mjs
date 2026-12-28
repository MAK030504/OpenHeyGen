import { button, expect, test } from './fixtures.mjs';

async function expectCenteredIcon(control) {
  const box = await control.boundingBox();
  const icon = await control.locator('svg').boundingBox();
  expect(icon.x + icon.width / 2).toBeCloseTo(box.x + box.width / 2, 0);
  expect(icon.y + icon.height / 2).toBeCloseTo(box.y + box.height / 2, 0);
}

test('folder actions keep their icons centered and return focus after renaming', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 });
  await page.goto('./#/projects');
  await button(page, 'New folder').click();
  const name = page.getByRole('textbox', { name: 'Folder name' });
  await name.fill('Drafts');
  await name.press('Enter');

  const more = button(page, 'More for Drafts');
  await more.focus();
  await expect(more).toHaveCSS('opacity', '1');
  await expectCenteredIcon(more);
  await more.press('Enter');
  await page.getByRole('menuitem', { name: 'Rename' }).click();
  await expect(name).toBeFocused();
  await expectCenteredIcon(button(page, 'Save name'));
  await expectCenteredIcon(button(page, 'Cancel'));
  await name.fill('Lessons');
  await button(page, 'Save name').click();
  await expect(button(page, 'More for Lessons')).toBeFocused();
});

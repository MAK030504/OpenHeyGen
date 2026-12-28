import { button, expect, test } from './fixtures.mjs';

const term = { id: 't', text: 'Vee', keep: false, say: [{ id: 's', language: '', text: 'vee' }], translate: [], createdAt: 1 };

for (const width of [320, 390, 1440]) for (const terms of [[], [term]]) {
  test(`the glossary tour fits and returns focus at ${width}px with ${terms.length} terms`, async ({ page }) => {
    const height = width === 320 ? 640 : 840;
    await page.setViewportSize({ width, height });
    await page.addInitScript((saved) => localStorage.setItem('ov.glossary', saved), JSON.stringify(terms));
    await page.goto('./#/glossary/terms');
    const start = button(page, 'Take a tour');
    await start.click();
    const tour = page.getByRole('dialog');
    const count = terms.length ? 5 : 4;
    for (let i = 1; i <= count; i++) {
      await expect(tour).toContainText(`Step ${i} of ${count}`);
      const next = button(tour, i === count ? 'Done' : 'Next');
      await expect(next).toBeFocused();
      const card = await tour.locator('.gt-tour-card').boundingBox();
      const ring = await tour.locator('.gt-tour-ring').boundingBox();
      expect(card.x).toBeGreaterThanOrEqual(0);
      expect(card.y).toBeGreaterThanOrEqual(0);
      expect(card.x + card.width).toBeLessThanOrEqual(width);
      expect(card.y + card.height).toBeLessThanOrEqual(height);
      expect(ring.y + ring.height <= card.y || card.y + card.height <= ring.y, `step ${i}: the card does not cover the control`).toBe(true);
      await page.keyboard.press('Enter');
    }
    await expect(tour).toHaveCount(0);
    await expect(start).toBeFocused();
    await start.click();
    await page.keyboard.press('Escape');
    await expect(tour).toHaveCount(0);
    await expect(start).toBeFocused();
  });
}

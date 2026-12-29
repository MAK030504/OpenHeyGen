import {button,expect,test} from './fixtures.mjs';
import {open} from './recorded-project.mjs';

test('a missing local subject model is recoverable without a paid request',async({page})=>{
  let requests=0;
  await page.route('**/__models/u2net/u2netp.onnx',route=>{
    requests++;
    return route.fulfill({status:503,body:'Local file unavailable'});
  });
  await open(page,1440);
  await button(page,'AI Tools').click();
  await page.locator('button.ed-toolcard').filter({hasText:'Remove background'}).click();
  const start=button(page,'Remove background here');
  await expect(start).toBeEnabled();
  await expect(page.getByText(/A paid media provider/).first()).toBeHidden();
  await start.click();
  await expect(page.getByText(/Could not get this tool ready/)).toBeVisible();
  await expect(start).toBeEnabled();
  expect(requests).toBe(1);
  await expect(button(page,'Apply cutout')).toHaveCount(0);
  await expect(page.getByAltText('Original picture')).toBeVisible();
});

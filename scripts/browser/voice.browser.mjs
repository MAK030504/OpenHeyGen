import {button,expect,test} from './fixtures.mjs';

test('a new browser has a free English voice, four choices and no request until Generate',async({page})=>{
  await page.goto('./#/creative/voice');
  await expect(page.getByRole('link',{name:'Kokoro English'})).toBeVisible();
  await expect(page.getByText(/first use may download 91 MB/)).toBeVisible();
  await button(page,'Heart').click();
  const dialog=page.getByRole('dialog');
  for (const name of ['Heart','Bella','Michael','Adam']) await expect(button(dialog,'Play '+name)).toBeVisible();
  await dialog.getByRole('button',{name:/^Michael/}).click();
  await button(dialog,'Next').click();
  await expect(button(page,'Michael')).toBeVisible();
  await page.getByLabel('Script',{exact:true}).fill('...');
  await button(page,'Generate').click();
  await expect(page.getByRole('alert')).toHaveText(/Enter English words/);
  await expect(page.locator('.cr-voice audio')).toHaveCount(0);
});

test('a bad speech file cannot reach inference or trigger another service',async({page})=>{
  const requests=[];
  await page.route('https://cdn.jsdelivr.net/**',async route=>{
    const request=route.request();
    requests.push([request.method(),new URL(request.url()).pathname]);
    await route.fulfill({status:200,headers:{'access-control-allow-origin':'*'},body:'corrupted'});
  });
  await page.goto('./#/creative/voice');
  await page.getByLabel('Script',{exact:true}).fill('My lines stay on my computer.');
  await button(page,'Generate').click();
  await expect(page.getByRole('alert')).toHaveText(/Could not verify/);
  expect(requests).toEqual([['GET',expect.stringMatching(/cmudict\.dict$/)]]);
  await expect(page.locator('.cr-voice audio')).toHaveCount(0);
  await expect(page.getByLabel('Script',{exact:true})).toHaveValue('My lines stay on my computer.');
});

test('voice selection can be restored after choosing no source',async({page})=>{
  await page.addInitScript(()=>localStorage.setItem('ov.settings',JSON.stringify({sources:{}})));
  await page.goto('./#/settings?stage=voice');
  await button(page,'Pick the best available model').click();
  await expect(page.getByText(/Kokoro English selected/)).toBeVisible();
  await page.getByRole('link',{name:'Create a voiceover'}).click();
  await expect(button(page,'Heart')).toBeVisible();
});

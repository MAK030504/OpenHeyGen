import { zipSync, strToU8 } from 'fflate';
import { button, expect, test } from './fixtures.mjs';

const field=(page,name)=>page.getByRole('textbox',{name,exact:true});
const set=(page,name,text)=>field(page,name).fill(text);
const go=async(page)=>{
  await button(page,'Open 2 slides in Studio').click();
  await expect(page.locator('.ed-text')).toHaveCount(2);
};
test('notes stay local, review supports edits and ordering and Studio retains each text layer',async ({page})=>{
  await page.goto('./#/slides');
  await button(page,/Generate a Presentation/).click();
  await set(page,'Presentation notes','Solar power');
  await button(page,'Summarize notes').click();
  await expect(page.getByText(/Add at least two/)).toBeVisible();
  await page.getByLabel('Import notes').setInputFiles({name:'notes.md',mimeType:'text/markdown',buffer:Buffer.from('# Strong winds\nWinds turn turbines. Wind farms supply electricity.\n\n# Solar panels\nPanels capture sunlight. Batteries store power for later.')});
  await button(page,'Summarize notes').click();
  await expect(field(page,'Heading')).toHaveValue('Strong winds');
  await button(page,'Review slide 2').click();
  await expect(field(page,'Narration')).toHaveValue('Panels capture sunlight. Batteries store power for later.');
  await set(page,'Heading','Solar roofs');
  await set(page,'On-screen text','Storing daylight');
  await set(page,'Narration','We save the power from the sun.');
  await button(page,'Move slide earlier').click();
  await go(page);
  await expect(page.locator('.ed-text').first()).toHaveValue('We save the power from the sun.');
  await expect(button(page,'Text: Solar roofs')).toBeAttached();
  await expect(button(page,'Text: Storing daylight')).toBeAttached();
  await page.reload();
  await expect(page.locator('.ed-text').nth(1)).toHaveValue('Winds turn turbines. Wind farms supply electricity.');
});
test('phone manual review can duplicate, remove and add a slide with its own narration',async({page})=>{
  await page.setViewportSize({width:390,height:844});
  await page.goto('./#/slides?write=1');
  await button(page,'Write myself').click();
  await set(page,'Slide text','First\nIntroduction');
  await button(page,'Review slides').click();
  await button(page,'Duplicate slide').click();
  page.once('dialog',dialog=>dialog.accept());
  await button(page,'Remove slide').click();
  await button(page,'Add slide').click();
  await expect(button(page,'Open 2 slides in Studio')).toBeDisabled();
  await set(page,'Heading','Conclusion');
  await set(page,'Narration','Thank you.');
  await expect.poll(()=>page.evaluate(()=>document.documentElement.scrollWidth)).toBe(390);
  await go(page);
  await expect(page.locator('.ed-text').nth(1)).toHaveValue('Thank you.');
});
test('slide writer waits for confirmation and keeps a returned multi-paragraph scene together',async({page,baseURL})=>{
  const base=new URL(baseURL).origin+'/writer';
  await page.addInitScript(url=>{
    localStorage.setItem('ov.settings',JSON.stringify({sources:{script:'openai-compatible'}}));
    sessionStorage.setItem('ov.keys.openai-compatible',JSON.stringify({baseUrl:url}));
  },base);
  const requests=[];
  await page.route(base+'/chat/completions',route=>{
    requests.push(route.request().postDataJSON());
    return route.fulfill({json:{choices:[{message:{content:JSON.stringify({scenes:['Rain\nCloud cover\nWe see clouds.\n\nRain follows.','Sun\nSunlight\nThe sky clears.']})}}]}});
  });
  await page.goto('./#/slides?write=1');
  await button(page,'Script writer').click();
  await set(page,'Topic or notes','Weather');
  await set(page,'Audience','New learners');
  page.once('dialog',dialog=>dialog.dismiss());
  await button(page,'Draft slides').click();
  await expect(button(page,'Draft slides')).toBeEnabled();
  expect(requests).toHaveLength(0);
  page.once('dialog',dialog=>dialog.accept());
  await button(page,'Draft slides').click();
  await expect(field(page,'Heading')).toHaveValue('Rain');
  expect(requests[0].messages[0].content).toContain('slide heading');
  expect(requests[0].messages[1].content).toContain('New learners');
  await expect(field(page,'On-screen text')).toHaveValue('Cloud cover');
  await go(page);
  await expect(page.locator('.ed-text').first()).toHaveValue('We see clouds.\nRain follows.');
});
test('uploaded PPTX review preserves original notes independently from visible headings',async({page})=>{
  const files=zipSync({
    'ppt/presentation.xml':strToU8('<list xmlns:r="rel"><sldId r:id="a"/><sldId r:id="b"/></list>'),
    'ppt/_rels/presentation.xml.rels':strToU8('<links><Relationship Id="a" Target="slides/a.xml"/><Relationship Id="b" Target="slides/b.xml"/></links>'),
    'ppt/slides/a.xml':strToU8('<p><t>First</t></p>'),
    'ppt/slides/b.xml':strToU8('<p><t>Second</t></p>'),
    'ppt/slides/_rels/a.xml.rels':strToU8('<links><Relationship Id="n" Target="../notesSlides/n.xml"/></links>'),
    'ppt/notesSlides/n.xml':strToU8('<p><t>Speaker notes.</t></p>'),
  });
  await page.goto('./#/slides');
  await page.getByLabel('Choose presentation').setInputFiles({name:'Test.pptx',mimeType:'application/octet-stream',buffer:Buffer.from(files)});
  await expect(field(page,'Heading')).toHaveValue('First');
  await set(page,'Heading','New heading');
  await go(page);
  await expect(page.locator('.ed-text').first()).toHaveValue('Speaker notes.');
  await expect(button(page,'Text: New heading')).toBeAttached();
});

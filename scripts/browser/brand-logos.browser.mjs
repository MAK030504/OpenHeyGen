import {button,expect,test} from './fixtures.mjs';

const drawn=(page,color)=>page.evaluate(ink=>{
  const canvas=document.createElement('canvas');canvas.width=200;canvas.height=80;
  const ctx=canvas.getContext('2d');ctx.fillStyle=ink;ctx.fillRect(20,20,120,40);
  return canvas.toDataURL('image/png').split(',')[1];
},color);

for(const theme of ['light','dark']) test('white and black logos both stand out in the '+theme+' look',async({page})=>{
  await page.goto('./#/brand/new');
  await button(page,'Start from Pine desk').click();
  await page.evaluate(value=>{document.documentElement.dataset.theme=value;},theme);
  await page.getByRole('tab',{name:'Logos'}).click();
  const files=[];
  for(const [name,color] of [['white','#ffffff'],['black','#111111']]) files.push({name:name+'.png',mimeType:'image/png',buffer:Buffer.from(await drawn(page,color),'base64')});
  await page.locator('.by-pane input[multiple]').setInputFiles(files);
  const tile=name=>page.locator('.by-tiles li',{hasText:name}).locator('.by-pic');
  await expect(tile('white.png')).toHaveCSS('background-color','rgb(25, 25, 25)');
  await expect(tile('black.png')).toHaveCSS('background-color','rgb(255, 255, 255)');
});

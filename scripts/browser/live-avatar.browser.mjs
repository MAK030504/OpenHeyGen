import { readFile } from 'node:fs/promises';
import { button, expect, test } from './fixtures.mjs';
import { useKokoro } from './kokoro.mjs';

for (const width of [1440,390]) test('edit and restore a private live room at '+width,async ({page})=>{
  await page.setViewportSize({width,height:900});
  await page.goto('./#/card');
  await page.getByRole('link',{name:'Talk to a live avatar'}).click();
  await expect(button(page, 'Start conversation')).toBeDisabled();
  await button(page, 'Use workshop example').click();
  const notes = page.getByLabel(/Notes · one topic/);
  await expect(notes).toHaveValue(/Opening hours/);
  await button(page,'Undo').click();
  await expect(notes).toHaveValue('');
  await button(page,'Redo').click();
  await page.getByLabel('Load notes or settings').setInputFiles({
    name:'room.txt',mimeType:'text/plain',buffer:Buffer.from('Pricing | Entry is free.'),
  });
  await expect(notes).toHaveValue('Pricing | Entry is free.');
  await page.getByLabel('English voice').selectOption('af_bella');
  await button(page,'Save draft').click();
  await expect(button(page,'Open saved draft')).toBeVisible();
  await page.reload();
  await button(page,'Open saved draft').click();
  await expect(page.getByLabel('English voice')).toHaveValue('af_bella');
  const download=page.waitForEvent('download');
  await page.getByRole('link',{name:'Download settings'}).click();
  const data=JSON.parse(await readFile(await (await download).path(),'utf8'));
  expect(data).toMatchObject({notes:'Pricing | Entry is free.',voice:'af_bella'});
  await page.getByRole('combobox',{name:'Presenter'}).selectOption('video');
  await expect(button(page,'Start conversation')).toBeDisabled();
  await button(page,'Check setup').click();
  await expect(page.getByRole('alert')).toContainText(/connect this computer/i);
  expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBe(width);
});

if (process.env.KOKORO_DIR) test('live speech, mic denial, interruption, sound disconnect, reconnect and hang-up',async ({page})=>{
  test.setTimeout(180000);
  await useKokoro(page);
  await page.addInitScript(()=>{
    // Keep access to the actual audio device so we can suspend a running call.
    const Context = window.AudioContext;
    window.AudioContext = class extends Context {
      constructor(...args){ super(...args); window.latestAudio = this; }
    };
    navigator.mediaDevices.getUserMedia = async () => { throw new DOMException('Permission denied','NotAllowedError'); };
  });
  await page.goto('./#/card?live=1');
  await button(page,'Use workshop example').click();
  await button(page,'Start conversation').click();
  const log=page.getByRole('log',{name:'Conversation'});
  await expect(log).toContainText(/\d+ ms/,{timeout:120000});
  await button(page,'Interrupt').click();
  await expect(log).toContainText('interrupted');
  await button(page,'Record question').click();
  await expect(page.getByText(/microphone is blocked/i)).toBeVisible();
  await page.getByLabel('Question',{exact:true}).fill('What are your hours?');
  await button(page,'Send').click();
  await expect(log).toContainText('Tuesday through Saturday');
  await expect(log.locator('li').last()).toContainText(/\d+ ms/,{timeout:30000});
  await page.evaluate(()=>window.latestAudio.suspend());
  await button(page,'Reconnect').click();
  await expect(page.getByLabel('Question',{exact:true})).toBeVisible();
  await expect(log).toContainText('Tuesday through Saturday');
  await button(page,'End session').click();
  await expect.poll(()=>page.evaluate(()=>window.latestAudio.state)).toBe('closed');
  const download=page.waitForEvent('download');
  await page.getByRole('link',{name:'Download transcript'}).click();
  const conversation=await readFile(await (await download).path(),'utf8');
  expect(conversation).toContain('Tuesday through Saturday');
  expect(conversation).toContain('[interrupted]');
  const speech=page.waitForEvent('download');
  await page.getByRole('link',{name:'Save last voice reply'}).click();
  const buffer=await readFile(await (await speech).path());
  expect(buffer.toString('ascii',0,4)).toBe('RIFF');
  expect(buffer.length).toBeGreaterThan(44000);
});

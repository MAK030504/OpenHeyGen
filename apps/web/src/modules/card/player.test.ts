// @vitest-environment jsdom
import { expect, test } from 'vitest';
import { setUpBrowser } from '../../test/browser.ts';
import { cardPage,questions } from './player.ts';

test('a standalone card answers only from prepared text and keeps user markup inert',async ()=>{
  setUpBrowser();
  const name = '</script><b>sample</b>';
  const faq = questions('Hours | Monday through Friday\nProjects | A | B');
  expect(faq[1]?.answer).toBe('A | B');
  expect(()=>questions('Missing separator')).toThrow();
  const blob = cardPage({name,role:'Maker',email:'test@example.test',intro:'Welcome',img:'',videos:[],faq});
  const html = await blob.text();
  expect(html).not.toContain(name);
  const doc = new DOMParser().parseFromString(html,'text/html');
  expect(doc.scripts).toHaveLength(1);
  // Exercise the inline player from the locally generated fixture, with its own document.
  new Function('document', doc.scripts[0]!.textContent!)(doc);
  expect(doc.getElementById('name')?.textContent).toBe(name);
  const input = doc.getElementById('question') as HTMLInputElement;
  const ask = (text:string)=>{
    input.value=text; doc.getElementById('form')!.dispatchEvent(new Event('submit',{cancelable:true}));
    return doc.getElementById('answer')!.textContent;
  };
  expect(ask('What are your HOURS?')).toBe('Monday through Friday');
  expect(ask('Salary?')).toMatch(/email me/);
});

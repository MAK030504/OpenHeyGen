// @vitest-environment jsdom
import {expect,test} from 'vitest';
import {protectTranslation} from '../glossary/apply.ts';
import {newTerm} from '../glossary/terms.ts';
import {canTranslateHere,copyForLanguage,planReview} from './text.ts';
import {translatePhrases} from './phrases.ts';

test('local translation skips protected words, preserves punctuation and restores forced names verbatim',async()=>{
  const terms = [newTerm([], 'North Bay',true),
    {...newTerm([], 'home',false),translate:[{language:'Spanish',text:'Casa',id:'a'}]}];
  const rules = protectTranslation(terms,'Spanish',['North Bay, welcome home!']);
  const calls:string[] = [];
  const translated = await translatePhrases(rules.inputs[0]!,async text=>{
    calls.push(text);
    return ', bienvenida';
  });
  expect(calls).toEqual([', welcome']);
  expect(rules.restore(translated,0)).toBe('North Bay, bienvenida Casa!');
  expect(canTranslateHere('English',['Spanish'])).toBe(true);
  expect(canTranslateHere('Spanish',['English'])).toBe(false);
  expect(canTranslateHere('English',['Spanish','French'])).toBe(false);
});

test('new language copies keep faces, speakers and times but leave voice takes and recordings in their own draft',()=>{
  const original={text:'Hello',start:.15,end:1.8,speaker:'Alex',face:{x:.2,y:.4},locked:true,recording:new File(['sample'],'clip.wav')};
  const copy=copyForLanguage(original);
  expect(copy).toMatchObject({speaker:original.speaker,face:original.face,start:.15,end:1.8});
  expect(copy.recording).toBeUndefined();
  expect(copy.locked).toBeUndefined();
});

test('locked cues survive a retry without another request or update to the recording',()=>{
  const original=[{text:'Hello',start:0,end:1.5},{text:'Goodbye',start:1.5,end:3}];
  const locked={...original[0]!,text:'Hola',locked:true,recording:new File(['approved'],'hola.wav')};
  const plan=planReview(original,[locked,original[1]!]);
  expect(plan.lines).toEqual(['Goodbye']);
  expect(plan.apply(['Adiós'])[0]).toBe(locked);
  expect(plan.apply(['Adiós'])[1]).toMatchObject({text:'Adiós',start:1.5,end:3});
  expect(()=>plan.apply([])).toThrow('Missing translated lines');
  expect(()=>planReview(original,[locked])).toThrow('locked cues');
});

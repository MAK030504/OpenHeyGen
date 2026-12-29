import { expect, test } from 'vitest';
import { extractNotes, importSlide, manualSlides, studioSlide, writtenSlides } from '../slides/outline.ts';

test('notes use verbatim key sentences and preserve narration',()=>{
  const notes='The lecture began. Corals support reef ecosystems. We took a break.';
  const card=extractNotes('# Corals\n'+notes).slides[0]!;
  expect(card).toEqual({heading:'Corals',body:'Corals support reef ecosystems.',script:notes});
});
test('a topic is never turned into invented content or a single generated slide',()=>{
  expect(()=>extractNotes('A presentation about ocean conservation')).toThrow(/two sentences/);
  expect(()=>manualSlides(Array(81).fill('Heading').join('\n\n'))).toThrow(/80/);
});
test('a one-line response preserves the entire narration when deriving a heading',()=>{
  const text='Full narration goes to the speaker without losing a single word.';
  const slide=writtenSlides([text]).slides[0]!;
  expect(slide.script).toBe(text);
  expect(slide.body).toBe(text);
});
test('PDF review retains the rendered image and permits new narration',()=>{
  const picture=new Blob(['sample']);
  const card=importSlide({text:'',script:'a',picture,page:true});
  expect(studioSlide({...card,script:'b'})).toEqual({text:'',script:'b',page:true,picture});
});

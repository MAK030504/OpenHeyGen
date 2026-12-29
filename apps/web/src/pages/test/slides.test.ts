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

test('PDF fallback preserves each source page through reordering and exclusion',async()=>{
  const {uploaded,withArtwork}=await import('../slides/outline.ts');
  const original=uploaded([{text:'First',script:'Speak first.'},{text:'Second',script:'Speak second.'}],'Slides.pptx');
  const moved={...original,slides:[original.slides[1]!,{...original.slides[0]!,excluded:true}]};
  const pictures=['first','second'].map(text=>({text:'',script:'',picture:new Blob([text]),page:true}));
  expect(()=>withArtwork(moved,pictures.slice(0,1))).toThrow(/all 2 pages/);
  const result=withArtwork(moved,pictures);
  expect(result.slides[0]?.picture).toBe(pictures[1]!.picture);
  expect(result.slides[0]?.script).toBe('Speak second.');
  expect(result.slides[1]?.excluded).toBe(true);
  expect(moved.slides[0]?.page).toBeUndefined();
});

import { expect, test } from 'vitest';
import { safePauses, speechReview } from './review.ts';

const timed = (text: string, start: number) => ({text,start,end:start+.25});
test('Fuse recognizes a restart across word boundaries and punctuation, keeping the second take', () => {
  const input = 'Here we go. Here we go again!'.split(' ').map(timed);
  const {repeats,rows} = speechReview(input,7);
  expect(repeats).toEqual([{label:'Earlier take “here we go”', start:0, end:2.25}]);
  expect(safePauses([{start:.9,end:1.4,label:'Pause'},{start:2.25,end:3,label:'Pause'}],rows))
    .toEqual([{start:2.25,end:3,label:'Pause'}]);
});
test('allow transcription typos but avoid short repetitions, overlapping dialogue and late returns', () => {
  const phrase = 'Choose the brightest colors';
  expect(speechReview([timed(phrase,0), timed('Choose the brightest colours',1)],4).repeats).toHaveLength(1);
  expect(speechReview([timed(phrase,0), timed(phrase,14)],16).repeats).toEqual([]);
  expect(speechReview('yes yes very good very good'.split(' ').map(timed),6).repeats).toEqual([]);
  const mixed = speechReview([timed(phrase,0),timed('um',.1),timed(phrase,1)],2);
  expect(mixed.repeats).toEqual([]);
  expect(mixed.fill).toEqual([]);
});

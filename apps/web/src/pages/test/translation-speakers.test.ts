import { expect, test } from 'vitest';
import { addDialogue, assignVoice, combine, divide, type DubCue } from '../translate/dubbing.ts';
import { suggestSpeakers } from '../translate/speakers.ts';

const first = { start:0, end:1, text:'Come in.' };
const second = { start:1, end:2, text:'Thank you.' };

test('speaker detection excludes silence and identifies overlapping labels without overwriting corrections', () => {
  const turns = [
    { start:0, end:.5, confidence:.98, id:0 },
    { start:.5, end:1.1, confidence:.92, id:3 },
    { start:1.1, end:2, confidence:.97, id:4 },
  ];
  const rows = suggestSpeakers([first,second,second,{...first,speaker:'Guest'}],turns);
  expect(rows.map(c => c.speaker)).toEqual(['Speaker 3','Speaker 1','Speaker 2','Guest']);
  expect(rows[1]?.overlap).toContain('Speaker 2');
  expect(addDialogue(rows, 1)[2]).toEqual({start:1,end:2,speaker:'Speaker 2',text:''});
});

test('voice overrides keep recordings and people separate through split and merge', () => {
  const voice = {name:'Fern', providerId:'local', voiceId:'fern',speed:1,volume:1};
  const rows: DubCue[] = [{ ...first, speaker:'Host', face:{x:.1,y:.2} }, {...second, speaker:'Guest'},
    {...second,speaker:'Host',recording:new File(['voice'],'clip.wav')}];
  const next = assignVoice(rows, 'Host', voice);
  expect(next[0]).toEqual({...rows[0],voice});
  expect(next.slice(1)).toEqual(rows.slice(1));
  expect(combine(next,0)).toBe(next);
  expect(combine(divide(next,0),0)).toEqual(next);
  const locked = [first,{...second,locked:true}];
  expect(divide(locked,1)).toBe(locked);
  expect(combine(locked,0)).toBe(locked);
});

import { expect, test } from 'vitest';
import { blank, insights, recordPlay, readReview } from '../watch/reviews.ts';
import { portableLink, unpack } from '../videos/share.tsx';
test('a pause updates the same play and a replay is counted separately', () => {
  let r = recordPlay(blank(), {id:'a',position:0,ended:false});
  r = recordPlay(r, {id:'a',position:10,ended:true});
  r = recordPlay(r, {id:'b',position:7,ended:false});
  expect(insights(readReview(r).plays, 10)).toEqual({started:2,finished:1,buckets:[0,0,1,0]});
});
test('portable links round trip binary video, strip credentials and reject oversized or unsupported data', async () => {
  const clip = new Blob([new Uint8Array([0, 0xff, 0xff])],{type:'video/mp4'});
  const address = 'https://user:secret@example.org/?key=secret#/watch/old';
  const href = await portableLink(clip,'clip','Video',address);
  expect(href).not.toContain('secret');
  const q = new URLSearchParams(href.split('?')[1]);
  expect(await unpack(q.get('clip')!, q.get('type')!).arrayBuffer()).toEqual(await clip.arrayBuffer());
  expect(() => unpack('AA','text/html')).toThrow();
  await expect(portableLink(new Blob([new Uint8Array(1000001)]),'clip','Too big',address)).rejects.toThrow();
});

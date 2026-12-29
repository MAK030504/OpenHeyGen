import { expect, test, vi } from 'vitest';
import { deliver, eventFor, webhookAddress } from './automation.tsx';

const video = {id:'export',projectId:'private',assetId:'secret',title:'Greetings',durationSec:6,mimeType:'video/webm',createdAt:1};
test('webhooks reject unsafe destinations and share only approved metadata',async ()=>{
  for (const value of ['http://example.test/','https://user@example.test/','https://example.test/#fragment','javascript:alert(1)'])
    expect(()=>webhookAddress(value)).toThrow();
  const post = vi.fn<typeof fetch>().mockResolvedValue(new Response('{}'));
  const url = webhookAddress('https://example.test/events');
  await deliver(url,[video],new AbortController().signal,post);
  expect(post).toHaveBeenCalledTimes(1);
  const options = post.mock.calls[0]![1]!;
  expect(options).toMatchObject({credentials:'omit',redirect:'error',referrerPolicy:'no-referrer',method:'POST'});
  expect(JSON.parse(String(options.body))).toEqual(eventFor(video));
  expect(options.body).not.toMatch(/private|secret/);
});
test('an ambiguous failure stops delivery without a retry',async ()=>{
  const post = vi.fn<typeof fetch>().mockRejectedValue(Error('network'));
  await expect(deliver(webhookAddress('https://example.test/'),[video,video],new AbortController().signal,post)).rejects.toThrow(/confirmed/);
  expect(post).toHaveBeenCalledTimes(1);
});

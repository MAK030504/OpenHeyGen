// @vitest-environment jsdom
import 'fake-indexeddb/auto';
import { generateScene, openStore, renderProject } from '@openheygen/studio-core';
import { afterEach, expect, test, vi } from 'vitest';
import type { AppServices } from '../../services.tsx';
import { draftProject } from '../common/projects.ts';
import { setUpBrowser } from '../../test/browser.ts';
import { queue, runBatch } from './queue.ts';

vi.mock('@openheygen/studio-core', async load => ({
  ...await load<typeof import('@openheygen/studio-core')>(),
  generateScene: vi.fn(), renderProject: vi.fn(),
}));
afterEach(()=>{vi.restoreAllMocks(); localStorage.clear(); vi.clearAllMocks();});

async function setup() {
  setUpBrowser();
  const store = await openStore(crypto.randomUUID());
  await store.avatars.put({id:'a',name:'Self',photoAssetId:'asset',createdAt:1,consent:{basis:'self',attestedAt:1}});
  const app = {
    store, settings:{resolution:'720p'},toast:vi.fn(),
    bound:()=>({credentials:{}, adapter:{
      manifest:{id:'demo',name:'Demo',location:'browser',dataSent:'Local only'},
      voice:{maxChars:5000,estimate:()=>({usd:0.5,note:'Mock'})},
    }}),
  } as unknown as AppServices;
  const projects = ['One','Two'].map(title=>draftProject({title,avatarId:'a',scripts:[title],voice:{providerId:'demo',name:'Demo',voiceId:'1',volume:1,speed:1}}));
  return {app,projects,signal:new AbortController().signal,progress:vi.fn()};
}
test('declining the total leaves the queue and store untouched', async ()=>{
  const job = await setup();
  const confirm = vi.spyOn(window,'confirm').mockReturnValue(false);
  await runBatch(job);
  expect(confirm.mock.calls[0]?.[0]).toContain('$1.00');
  expect(generateScene).not.toHaveBeenCalled();
  expect(queue.get()).toEqual([]);
  expect(await job.app.store.projects.list()).toEqual([]);
});
test('a failed second request resumes with only the unfinished video', async ()=>{
  const job = await setup();
  const dialog = vi.spyOn(window,'confirm').mockReturnValue(true);
  const take = { inputHash:'sample',durationSec:1,segments:[],words:[],talkingPhotoProviderId:null,createdAt:1 };
  vi.mocked(generateScene).mockResolvedValueOnce(take).mockRejectedValueOnce(Error('Interrupted')).mockResolvedValueOnce(take);
  vi.mocked(renderProject).mockResolvedValue({blob:new Blob(['demo']),mimeType:'video/webm',durationSec:1});
  await expect(runBatch(job)).rejects.toThrow('Interrupted');
  expect(queue.get()).toEqual([job.projects[1]!.id]);
  expect(await job.app.store.exports.list()).toHaveLength(1);
  await runBatch({...job,projects:undefined});
  expect(dialog).toHaveBeenCalledTimes(2);
  expect(generateScene).toHaveBeenCalledTimes(3);
  expect(await job.app.store.exports.list()).toHaveLength(2);
  expect(queue.get()).toEqual([]);
});
test('a missing avatar blocks the batch before any cost or work', async ()=>{
  const job = await setup();
  await job.app.store.avatars.remove('a');
  const dialog = vi.spyOn(window,'confirm').mockReturnValue(true);
  await expect(runBatch(job)).rejects.toThrow();
  expect(dialog).not.toHaveBeenCalled();
  expect(generateScene).not.toHaveBeenCalled();
});

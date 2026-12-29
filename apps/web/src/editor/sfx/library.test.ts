import 'fake-indexeddb/auto';
import { expect, test } from 'vitest';
import { openStore } from '@openheygen/studio-core';
import { searchSounds, soundFile, soundLibrary } from './library.ts';

test('search, render and reuse a licensed effect without exposing voice takes', async () => {
  const store = await openStore('effect-shelf');
  const effects = soundLibrary([],new Set());
  const ping = searchSounds(effects, 'effect', 'bell')[0]!;
  expect(ping.name).toBe('Glass ping');
  expect(ping.rights).toContain('Frank Force');
  expect(searchSounds(effects,'music','')).toHaveLength(0);
  for (const effect of effects) {
    const bytes = await soundFile(effect).arrayBuffer();
    expect(new DataView(bytes).getUint32(24,true)).toBe(44100);
    expect(new Int16Array(bytes,44).some(v=>Math.abs(v)>500)).toBe(true);
  }
  const saved = await store.addAsset({ kind:'audio', name:ping.name, blob:soundFile(ping), sound:{kind:'effect',rights:ping.rights} });
  await store.addAsset({ kind:'audio', name:'Score · Waves', blob:saved.blob, creative:{kind:'music'}, sound:{kind:'music',rights:'Recorded by me'} });
  await store.addAsset({ kind:'audio', name:'Score · Secret', blob:saved.blob, creative:{kind:'voice'} });
  const next = soundLibrary(await store.assets.list(),new Set());
  expect(next.filter(s=>s.name===ping.name)).toHaveLength(1);
  expect(next.find(s=>s.id===saved.id)?.rights).toBe(ping.rights);
  expect(searchSounds(next, 'music', '').map(s=>s.name)).toEqual(['Score · Waves']);
  expect(searchSounds(next, 'music', 'Waves')[0]?.rights).toBe('Recorded by me');
  expect(soundLibrary(await store.assets.list(),new Set([saved.id])).some(s=>s.id===saved.id)).toBe(false);
});

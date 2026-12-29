import type { Asset } from '@openheygen/contracts';
import { encodeWav, isGeneratedAsset } from '@openheygen/studio-core';
import Fuse from 'fuse.js';
import { ZZFX } from './zzfx.js';

// Original, deterministic effect settings. No recorded samples or external URLs.
const effects = [
  { name:'Soft tap', tags:'click button wood', parameters:[.5, 0, 460, .001, .004, .062, 1, 1.2, -10, 0, 0, 0, 0, .45] },
  { name:'Page sweep', tags:'whoosh swipe wind', parameters:[.22, 0, 1080, .17, .02, .28, 4, 1.3, -3, 0, 0, 0, 0, 1] },
  { name:'Glass ping', tags:'notification bell confirm', parameters:[.34, 0, 986, .005, .02, .6, 0, .93, .03, 0, 0, 0, 0, 0, 0, 0, .115] },
  { name:'Deep impact', tags:'thud transition hit', parameters:[.6, 0, 134, .004, .012, .32, 0, 1.5, -1, 1, 0, 0, 0, .42] },
  { name:'Camera shutter', tags:'snap camera click', parameters:[.26, 0, 2250, .002, .009, .071, 4, 1, -4.5, 0, 0, 0, 0, .9, 0, 0, .105] },
];
const rights = 'Original settings · Apache-2.0. Synthesized by ZzFX · Frank Force · MIT.';
export type Sound = { id:string; name:string; tags:string; kind:'music'|'effect'; rights:string; asset?:Asset; samples?:number[] };

export function soundLibrary(assets: Asset[], spoken: Set<string | null>, current?: string): Sound[] {
  const saved = assets.filter(a => a.kind === 'audio' && !a.consent && !a.ownerId && !isGeneratedAsset(a)
    && !spoken.has(a.id) && a.creative?.kind !== 'voice' && (a.sound || a.id === current || a.creative?.kind === 'music' || a.name.startsWith('Score · ')));
  return [
    ...saved.map(asset => ({
      id:asset.id, asset, name:asset.name,
      tags:asset.sound?.rights === rights ? effects.find(e=>e.name===asset.name)?.tags ?? '' : '',
      kind:asset.sound?.kind ?? 'music' as const,
      rights:asset.sound?.rights ?? 'Check the rights for this older track before reuse.',
    })),
    ...effects.filter(effect => !saved.some(a=>a.name===effect.name && a.sound?.rights === rights))
      .map(({name,tags,parameters})=>({ id:'effect-'+name, name, tags, kind:'effect' as const, rights, samples:parameters })),
  ];
}

export function searchSounds(sounds: Sound[], kind: string, query: string): Sound[] {
  const group = sounds.filter(s => !kind || s.kind === kind);
  if (!query.trim()) return group;
  return new Fuse(group, { keys:['name','tags','kind','rights'], threshold:.3, ignoreLocation:true })
    .search(query.trim()).map(({item})=>item);
}

export function soundFile(sound: Sound): Blob {
  if (sound.asset) return sound.asset.blob;
  if (!sound.samples) throw Error('Choose a different sound.');
  const samples = ZZFX.buildSamples(...sound.samples);
  return encodeWav({ samples, sampleRate:ZZFX.sampleRate, durationSec:samples.length / ZZFX.sampleRate });
}

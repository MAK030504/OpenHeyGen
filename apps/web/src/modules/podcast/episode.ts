import type { SceneTake, VoiceChoice } from '@openheygen/contracts';
import { hasConsent, takeResolution, type StudioStore } from '@openheygen/studio-core';
import { draftProject } from '../../pages/common/projects.ts';
import { brandRule, checkPresenters } from '../../pages/brand/policy.ts';
import { currentTeam } from '../../pages/team/client.ts';
import type { PicName } from '../common/parts.tsx';
import { turns } from './script.ts';

export interface Speaker { name:string; voice?:VoiceChoice|null; id?:string; language:string; pic:PicName; at:string }
export interface Episode {
  writer?: 'document' | 'studio';
  cast:[Speaker, Speaker]; own:boolean; topic:string; script:string; photo?:File;
  quality:'480p'|'720p'; layout:string; length:string; scene:string; shots:string;
  takes:Record<number,SceneTake>;
}

export const trial='Host: How do you find a quiet place to record?\nGuest: Listen for a room with a soft rug and heavy curtains.\nHost: What should I check before we start?\nGuest: Record ten seconds and play it back in headphones.';

export function buildEpisode(episode:Episode, picture?:string) {
  const {cast,layout,scene,shots}=episode;
  const lines=turns(episode.script);
  const project=draftProject({title:'Podcast · '+lines[0]!.text.slice(0,55),aspect:layout.startsWith('9')?'9:16':'16:9',scripts:lines.map(l=>l.text)});
  lines.forEach(({speaker},i)=>{
    const who=cast[speaker], s=project.scenes[i]!;
    s.avatarId=who.id ?? null;
    s.voice=who.voice ?? null;
    s.language=who.language;
    s.motionPrompt=scene;
    s.take=episode.takes[i] ?? null;
    if(picture) s.background={kind:'image',assetId:picture};
    if (shots==='Alternating sides') s.layout={mode:'circle',scale:.73,x:speaker===0 ? .33 : .67,y:.5,radius:0};
    else if (shots==='Close-ups') s.layout={mode:'closeup',radius:0,scale:1,x:.5,y:.5};
    else if (picture) s.layout={mode:'circle',radius:0,scale:.85,x:.5,y:.5};
  });
  return project;
}
export async function episodeProject(episode:Episode,store:StudioStore,signal:AbortSignal) {
  const portraits=new Map();
  const presenters=[];
  for(const person of episode.cast){
    if(!person.id) continue;
    const saved=await store.avatars.get(person.id);
    const asset=saved && await store.assets.get(saved.photoAssetId);
    if(!saved || !hasConsent(saved) || !asset) throw Error('A speaker is unavailable. Check guest access or choose another portrait.');
    portraits.set(saved.photoAssetId,asset);
    presenters.push(saved);
  }
  const project=buildEpisode(episode);
  await checkPresenters(project,brandRule(currentTeam(),project.id),presenters,portraits);
  for(const scene of project.scenes) {
    signal.throwIfAborted();
    if(!scene.take) continue;
    if(await takeResolution(scene)!==episode.quality) {scene.take=null; continue;}
    for(const part of scene.take.segments){
      if(!await store.assets.get(part.audioAssetId) || (part.videoAssetId && !await store.assets.get(part.videoAssetId))) {
        scene.take=null;
        break;
      }
    }
  }
  return project;
}

export function updateEpisode(episode:Episode,patch:Partial<Episode>):Episode {
  const next={...episode,...patch};
  if (!Object.keys(episode.takes).length || patch.takes) return next;
  const takes:Record<number,SceneTake>={};
  if (next.quality===episode.quality && next.scene===episode.scene) {
    try {
      const before=turns(episode.script), after=turns(next.script);
      after.forEach((line,i)=>{
        const take=episode.takes[i];
        if (take && line.text===before[i]?.text && line.speaker===before[i]?.speaker &&
          episode.cast[line.speaker]===next.cast[line.speaker]) takes[i]=take;
      });
    } catch { /* No valid turns in the current edit. Undo retains the previous take. */ }
  }
  return {...next,takes};
}

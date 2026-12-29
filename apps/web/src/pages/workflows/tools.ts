import { browserVoice, STILL_PHOTO_ID } from '@openheygen/providers';
import { createProject, decodeAudio, FRAME_FONT_FAMILY, loadFrameFonts, renderProject, sceneInputHash, spokenText } from '@openheygen/studio-core';
import { makeSprite } from '../../lib/pixel/client.js';
import { levelSpeech } from '../../lib/voice/model.ts';
import { canvas, enlarge } from '../../modules/common/convert.ts';
import { images, inspect } from '../../modules/common/files.tsx';
import type { AppServices } from '../../services.tsx';
import { saveIllustration } from '../avatars/illustration.ts';
import { tools, type Step } from './plan.ts';
import type { Execute } from './run.ts';

const asPNG = (sheet:HTMLCanvasElement)=>new Promise<Blob>((resolve,reject)=>
  sheet.toBlob(blob=>blob ? resolve(blob) : reject(Error('Try a smaller picture.')), 'image/png'));
const dataURL=(blob:Blob)=>new Promise<string>((resolve,reject)=>{
  const reader=new FileReader();
  reader.onload=()=>resolve(String(reader.result));
  reader.onerror=()=>reject(Error('Run the previous image step again.'));
  reader.readAsDataURL(blob);
});

async function card(step:Step) {
  await loadFrameFonts(step.text);
  const paper=canvas(960,540), g=paper.getContext('2d')!;
  const colors=step.option==='Apricot'?['#9f3448','#ffbb59']:step.option==='Lagoon'?['#063748','#39baba']:['#202353','#9975ed'];
  const gradient=g.createLinearGradient(0,0,900,540);
  gradient.addColorStop(0,colors[0]!);
  gradient.addColorStop(1,colors[1]!);
  g.fillStyle=gradient;
  g.fillRect(0,0,960,540);
  g.fillStyle='#ffffff20';
  for(let i=0;i<4;i++){
    g.beginPath();
    g.arc(855-i*26,510-i*6,200+i*44,0,2*Math.PI);
    g.fill();
  }
  g.fillStyle='#fff';
  g.font='700 58px '+FRAME_FONT_FAMILY;
  const words=step.text.trim().split(/\s+/);
  const lines:string[]=[];
  for(const word of words){
    const next=(lines.at(-1)??'')+' '+word;
    if(!lines.length || g.measureText(next).width>530) lines.push(word);
    else lines[lines.length-1]=next;
  }
  lines.forEach((line,i)=>g.fillText(line,60,282+64*(i-(lines.length-1)/2),525));
  return asPNG(paper);
}

async function filter(blob:Blob, option?:string) {
  const bitmap=await createImageBitmap(blob);
  const out=canvas(bitmap.width,bitmap.height), ctx=out.getContext('2d')!;
  try {
    if (!('filter' in ctx)) throw Error('Open this workflow in Chrome to use color filters.');
    ctx.filter=option==='Monochrome'?'grayscale(1)':option==='Warm'?'sepia(.55) saturate(1.5)':'saturate(2) contrast(1.12)';
    ctx.drawImage(bitmap,0,0);
  } finally { bitmap.close(); }
  return asPNG(out);
}

export function executor(app:AppServices):Execute {
  const {store}=app;
  return async (step,plan,signal,report)=>{
    const spec=tools[step.kind];
    const input=async(type:'image'|'audio')=>{
      const id=plan.results[step[type]!]!.assetId;
      const media=id && await store.assets.get(id);
      if(!media || media.kind!==type) throw Error('An input file was deleted. Run from the beginning to make it again.');
      return media;
    };
    let projectId:string|undefined;
    let blob:Blob;
    switch(step.kind){
      case 'pixel':
        blob=await makeSprite({prompt:step.text,seed:step.amount,signal,onProgress:(n,note)=>report(note,n/100)});
        break;
      case 'pixel-scale': {
        report('Enlarging without smoothing');
        const bitmap=await createImageBitmap((await input('image')).blob);
        try {
          const scale=Number(step.option)/Math.max(bitmap.width,bitmap.height);
          const sheet=canvas(Math.max(1,Math.round(bitmap.width*scale)),Math.max(1,Math.round(bitmap.height*scale)));
          const ctx=sheet.getContext('2d')!;
          ctx.imageSmoothingEnabled=false;
          ctx.drawImage(bitmap,0,0,sheet.width,sheet.height);
          blob=await asPNG(sheet);
        }finally{ bitmap.close(); }
        break;
      }
      case 'title':
        report('Drawing the title');
        blob=await card(step);
        break;
      case 'tone':
        report('Applying the filter');
        blob=await filter((await input('image')).blob,step.option);
        break;
      case 'upscale': {
        const image=await input('image');
        report('Scaling to '+step.option);
        blob=await enlarge(await inspect(image.blob,image.name,images),step.option!,0,2,signal);
        break;
      }
      case 'image':
      case 'edit': {
        const local=app.bound('image');
        if (!local?.adapter.image || !local.adapter.imageRunner || local.adapter.imageRunner.keyVariable ||
            local.adapter.manifest.location!=='local' || !local.credentials.model) throw Error('Choose a free local image model in AI Sources and try again.');
        const ctx={signal,credentials:local.credentials};
        const prompt=step.text.trim(), aspect='16:9';
        if(step.kind==='edit') {
          report('Editing the picture on your computer');
          if (!local.adapter.image.edit) throw Error('Choose a local model that can edit pictures in AI Sources.');
          const image=await dataURL((await input('image')).blob);
          blob=(await local.adapter.image.edit({prompt,image,aspect,strength:step.amount!},ctx)).image;
        } else {
          report('Generating on your computer');
          blob=(await local.adapter.image.create({prompt,aspect},ctx)).image;
        }
        await inspect(blob,'Picture',images);
        break;
      }
      case 'speech': {
        const voice=browserVoice.voice!;
        const scene=createProject().scenes[0]!;
        scene.script=step.text;
        blob=(await voice.speak({voiceId:voice.defaultVoice!.id,text:spokenText(scene),speed:step.amount!},
          {credentials:{},signal,onProgress:p=>report(p.note || 'Making speech')})).audio;
        break;
      }
      case 'normalize':
        report('Adjusting the speech volume');
        blob=await levelSpeech((await input('audio')).blob,step.amount!);
        break;
      case 'video': {
        report('Preparing the illustrated presenter');
        const image=await input('image'), audio=await input('audio');
        let source=plan.steps.find(s=>s.id===step.audio);
        while(source?.kind==='normalize') source=plan.steps.find(s=>s.id===source!.audio);
        if(source?.kind!=='speech') throw Error('Connect speech made in this workflow.');
        const voice=browserVoice.voice!.defaultVoice!;
        const {durationSec}=await decodeAudio(audio.blob);
        const project=createProject('16:9',plan.name.trim() || 'Workflow video');
        const scene=project.scenes[0]!;
        scene.avatarId=await saveIllustration(store,step.option!,signal,true);
        scene.background={kind:'image',assetId:image.id};
        scene.layout={...scene.layout,mode:'circle',speechMotion:'lively',x:.79,y:.46,scale:.94};
        scene.script=source.text;
        scene.voice={providerId:browserVoice.manifest.id,voiceId:voice.id,name:voice.name,speed:source.amount!,volume:1};
        scene.take={
          inputHash:await sceneInputHash(scene,'720p',STILL_PHOTO_ID),talkingPhotoProviderId:STILL_PHOTO_ID,ignoresMotion:true,
          segments:[{audioAssetId:audio.id,videoAssetId:null,durationSec}],durationSec,words:[],createdAt:Date.now(),
        };
        const video=await renderProject({store,project,signal,onProgress:n=>report('Exporting video · Keep this tab visible',n)});
        signal.throwIfAborted();
        blob=video.blob;
        await store.projects.put(project);
        projectId=project.id;
        break;
      }
    }
    signal.throwIfAborted();
    const extension=blob.type.split(';')[0]!.split('/')[1]!;
    const name=spec.label+'.'+extension;
    const saved=await store.addAsset({kind:spec.output,name,blob});
    if (signal.aborted) { await store.assets.remove(saved.id); signal.throwIfAborted(); }
    return {assetId:saved.id,projectId,name};
  };
}

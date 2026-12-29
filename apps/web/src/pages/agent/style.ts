import { FrameVideo } from '@openheygen/studio-core';
import type { Aspect, Project, TextElement } from '@openheygen/contracts';

export interface Reference { aspect: Aspect; color: string; seconds: number; moving: boolean }
export interface Style { intro?: string; captions?: string; clip?: Reference }
export function frameStyle(width: number, height: number, duration: number, frames: Uint8ClampedArray[]): Reference {
  if (!frames.length || !width || !height || !Number.isFinite(duration) || duration <= 0) throw Error('No readable frames in this clip.');
  const rgb = [0,0,0]; let samples = 0, change = 0, comparisons = 0;
  for (const [i, frame] of frames.entries()) {
    const previous = frames[i-1];
    for (let n=0; n < frame.length; n+=4) {
      samples++;
      for (let c=0;c<3;c++) {
        rgb[c] = rgb[c]! + frame[n+c]!;
        if (previous) { change += Math.abs(frame[n+c]! - previous[n+c]!); comparisons++; }
      }
    }
  }
  const color = '#' + rgb.map(c => Math.round(c/samples).toString(16).padStart(2,'0')).join('');
  return { color, aspect:width/height > 1.2 ? '16:9' : width/height < 0.83 ? '9:16' : '1:1',
    seconds:Math.max(1, Math.min(120,Math.round(duration))), moving:change/Math.max(1,comparisons) > 24 };
}
export async function inspectClip(file: File, signal: AbortSignal) {
  if (!file.size || file.size > 250_000_000) throw Error('Choose a video up to 250 MB.');
  signal.throwIfAborted();
  const video = new FrameVideo(file);
  const canvas = document.createElement('canvas');
  canvas.width=64;
  canvas.height=36;
  const ctx=canvas.getContext('2d',{willReadFrequently:true});
  const stop=()=>video.destroy();
  signal.addEventListener('abort',stop,{once:true});
  try {
    if (!ctx || !await video.seek(0)) throw Error('Choose a video that your browser can decode.');
    signal.throwIfAborted();
    const {videoWidth:w,videoHeight:h,duration:d}=video.el;
    if (!w || !h || !Number.isFinite(d) || d<=0) throw Error('Choose a clip with a known size and duration.');
    const frames:Uint8ClampedArray[]=[];
    for (let i=0;i<6;i++) {
      signal.throwIfAborted();
      const ready=await video.seek((i+0.25)/6 * Math.min(12,d));
      signal.throwIfAborted();
      if (!ready || !video.ready) throw Error('Could not read the video frames. Try another clip.');
      ctx.drawImage(video.el,0,0,64,36);
      frames.push(ctx.getImageData(0,0,64,36).data);
    }
    return frameStyle(w,h,d,frames);
  } finally {
    signal.removeEventListener('abort',stop);
    if (!signal.aborted) video.destroy();
  }
}
const captions: Record<string, [string, number]> = {
  'Highlighted words':['coral',0.78], 'Bottom line':['plain',0.89], Marker:['marker',0.78],
  'Large and centered':['poster',0.5], 'Two colors':['fern',0.78], 'Paper':['paper',0.84]
};
export function applyStyle(project: Project, style: Style, film: boolean) {
  const {clip, intro} = style;
  const chosen = style.captions && captions[style.captions];
  if (chosen) project.captions = {enabled:true,styleId:chosen[0],y:chosen[1]};
  for (const s of project.scenes) {
    if (clip && s.background.kind !== 'image') {
      s.background = {kind:'color',color:clip.color};
      Object.assign(s.layout,{mode:'circle',scale:0.88,x:0.5,y:0.44});
    }
    if (film || clip?.moving) {
      const effects = { zoom: true, enter: 'fade', transitionMs: 600 } as const;
      Object.assign(s.layout, effects);
      // A background alone has no animation controls. Give picture-only scenes
      // an editable image layer so the camera move survives the Studio handoff.
      if (!s.avatarId && s.background.kind === 'image') {
        s.elements.unshift({ type: 'image', assetId: s.background.assetId, name: 'Moving picture',
          id: crypto.randomUUID(), x: 0, y: 0, w: 1, h: 1, from: 0, to: 1, ...effects });
        s.background = { kind: 'color', color: clip?.color ?? '#121820' };
      } else if (!s.avatarId) {
        for (const item of s.elements) if (item.type === 'text') Object.assign(item, effects);
      }
    }
  }
  const first = project.scenes[0];
  if (!first || !intro) return;
  const base = project.title.slice(0,72);
  const title: TextElement = {type:'text',id:crypto.randomUUID(),name:intro,text:base,
    color:'#ffffff',background:'#172031', x:0.07,y:0.08,w:0.86,h:0.18,size:42,weight:800,
    align:'center',from:0,to:0.55,enter:'rise',exit:'fade',transitionMs:380};
  switch (intro) {
    case 'Quiet frame': Object.assign(title,{weight:400,size:32,enter:'fade'}); break;
    case 'Paper label': Object.assign(title,{color:'#202020',background:'#fff3c4',align:'left'}); break;
    case 'Big stack': Object.assign(title,{text:base.toUpperCase(),size:58,h:0.32,enter:'grow'}); break;
    case 'Deep water': Object.assign(title,{background:'#082d4b',color:'#8fe9ff',enter:'slide'}); break;
    case 'Soft light': Object.assign(title,{background:'#f9ede3',color:'#351e17',enter:'fade'}); break;
    case 'One question': title.text = base.replace(/[.!?]+$/,'') + '?'; break;
    case 'Workshop door': Object.assign(title,{align:'left',background:'#b54010',enter:'slide'}); break;
    case 'Slow reveal': Object.assign(title,{enter:'fade',transitionMs:1100,to:0.8}); break;
  }
  first.elements.push(title);
}

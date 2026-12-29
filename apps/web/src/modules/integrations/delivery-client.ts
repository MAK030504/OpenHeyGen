import type { ExportedVideo } from '@openheygen/contracts';

export const endpoint = 'http://127.0.0.1:5279';
export type Destination = 'webhook' | 'dropbox';
export type Trigger = 'now' | 'once' | 'daily' | 'weekly' | 'incoming';
export interface Rule {
  destination:Destination; trigger: Trigger; first:number|null; source:'export'|'render';
  title?:string; id?:string; project?:string; revision?:number; format:string; durationSec?:number; createdAt?:number;
}
export type Credentials = {id:string; incoming:string|null; outgoing:string|null};
export interface DeliveryState {
  connected:boolean; oauth:boolean; receiver?:string; render:boolean; scope:string;
  rules:Array<{id:string; rule:Rule; due:number|null; enabled:number; ready:boolean}>;
  runs:Array<{id:string; rule:string; created:number; state:string; due:number; attempts:number; progress:number|null; detail:string}>;
  history:Array<{at:number; run:string; detail:string}>;
}
export const titleOf = (rule:Rule) => rule.title || 'Revision '+rule.revision+' of '+rule.project;
export function selectedVideo(video:ExportedVideo) {
  const {id,title,durationSec,createdAt,mimeType} = video;
  const format = /^video\/(mp4|webm)\b/i.exec(mimeType)?.[1]?.toLowerCase();
  if (!format) throw Error('Choose an MP4 or WebM video.');
  return {source:'export' as const,format,id,title,durationSec,createdAt};
}
export function requestFor(rule:Rule, file?:Blob):RequestInit {
  const data = JSON.stringify({...rule,approved:true});
  if (!file) return {method:'POST',headers:{'Content-Type':'application/json'},body:data};
  if (!file.size || file.size>100*1024*1024) throw Error('Choose a nonempty video up to 100 MB.');
  const header = btoa(String.fromCharCode(...new TextEncoder().encode(data))).replaceAll('+','-').replaceAll('/','_').replace(/=+$/,'');
  return {method:'POST',headers:{'Content-Type':'application/octet-stream','X-Delivery':header},body:file};
}
export async function call<T>(key:string,path:string,signal:AbortSignal,options:RequestInit={}):Promise<T> {
  const headers = new Headers(options.headers);
  headers.set('authorization','Bearer '+key);
  const response = await fetch(endpoint+path,{...options,headers,redirect:'error',credentials:'omit',
    referrerPolicy:'no-referrer',cache:'no-store',signal}).catch(() => {
      throw Error('Cannot reach the delivery service. Check the origin and restart it in Advanced.');
    });
  const data = await response.json();
  if (!response.ok) throw Error(data.error || 'Check your connection and try again.');
  return data as T;
}

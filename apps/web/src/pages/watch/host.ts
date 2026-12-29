import type { Asset, Avatar, ExportedVideo } from '@openheygen/contracts';
import { checkReferences, references, type StudioStore } from '@openheygen/studio-core';
import { videoBlob } from '../videos/file.ts';

export interface Link {
  id:string; source:string; title:string; created:number; seconds:number; expires:number|null; locked:number;
  state:'draft'|'uploaded'|'live'|'revoked'; comments:'off'|'open'|'moderated'; download:number; embed:string|null;
}
export interface Entry {
  id:string; time:number; author:string; text:string; reaction:number; reply:string|null; publisher:number;
  status:'pending'|'hidden'|'visible'; created:number;
}
export interface Report {
  link:Link;
  stats: {plays:number; visitors:number; total:number; average:number; downloads:number; copies:number; fraction:number; completed:number};
  feedback: Entry[];
}

export function originOf(value: string) {
  const invalid = Error('Enter just the secure site address, without a path, password or query.');
  let url:URL;
  try { url = new URL(value); } catch { throw invalid; }
  if (url.href !== url.origin + '/' || !/^[a-z0-9.\-\[\]:]+$/i.test(url.hostname) ||
    !(url.protocol === 'https:' || url.protocol === 'http:' && ['localhost','127.0.0.1'].includes(url.hostname))) throw invalid;
  return url.origin;
}

// A snapshot retains the same consent references as its export, even if the
// draft changes. A review link cannot outlive any consent in the chain.
export async function checkShare(store: StudioStore, clip: Pick<ExportedVideo,'projectId'|'permissions'>) {
  const original = !clip.permissions && clip.projectId ? await store.projects.get(clip.projectId) : undefined;
  const refs = clip.permissions ?? (original && references(original));
  if (!refs && clip.projectId) throw Error('The source permissions are missing. Export the project again.');
  if (!refs) return Infinity;
  await checkReferences(store,refs,'share');
  let until = Infinity;
  for (const kind of ['avatars','recordings'] as const) {
    const collection = kind === 'avatars' ? store.avatars : store.assets;
    const seen = new Set<string>();
    for (const id of refs[kind]) {
      let at:string|undefined = id;
      while (at && !seen.has(at)) {
        seen.add(at);
        const item:Asset|Avatar|undefined = await collection.get(at);
        if (!item?.consent) throw Error('Review permissions in Avatars before sharing.');
        until = Math.min(until,item.consent.expiresAt ?? Infinity);
        at = item.consent.derivedFrom;
      }
    }
  }
  return until;
}

const safeId = (value:string) => {
  if (!/^[a-f0-9-]{36}$/.test(value)) throw Error('This review service returned an invalid link. Check its address.');
  return value;
};
export function publisher(address:string, code:string) {
  const origin = originOf(address.trim());
  if (!/^[\w-]{43,}$/.test(code.trim())) throw Error('Copy the private publishing code from your review service.');
  const authorization = 'Bearer '+code.trim();
  async function api<T>(path:string, signal:AbortSignal, method='GET', body?:Blob|object) {
    const response = await fetch(origin+'/manage'+path,{
      signal,credentials:'omit',redirect:'error',referrerPolicy:'no-referrer',method,keepalive:method === 'DELETE',
      headers:{authorization,...(body && {'Content-Type':body instanceof Blob ? body.type : 'application/json'})},
      body:body instanceof Blob ? body : body && JSON.stringify(body),
    }).catch(error => {
      if (signal.aborted) throw error;
      throw Error('Cannot reach the review service. Check its address and allowed Studio site under Advanced.');
    });
    const result = await response.json().catch(()=>null);
    if (!response.ok || !result) throw Error(response.status === 401 ? 'Check the private publishing code and connect again.'
      : result?.error || 'The review service did not accept this request. Check the connection and try again.');
    return result as T;
  }
  return {
    origin,
    list: async (signal:AbortSignal) => {
      const {links} = await api<{links:Link[]}>('',signal);
      if (!Array.isArray(links)) throw Error('This address is not a review service.');
      links.forEach(link=>safeId(link.id));
      return links;
    },
    report:(id:string,signal:AbortSignal)=>api<Report>('/'+safeId(id),signal),
    revoke:(id:string,signal:AbortSignal)=>api('/'+safeId(id)+'/revoke',signal,'POST',{}),
    remove:(id:string,signal:AbortSignal)=>api('/'+safeId(id),signal,'DELETE'),
    moderate:(id:string,entry:Entry,status:'hidden'|'visible'|'delete',signal:AbortSignal)=>
      api('/'+safeId(id)+'/feedback/'+safeId(entry.id),signal,'POST',{status}),
    reply:(id:string,parent:string,reply:{id:string;text:string},signal:AbortSignal)=>
      api('/'+safeId(id)+'/feedback/'+safeId(parent)+'/reply',signal,'POST',reply),
    async publish(store:StudioStore, video:ExportedVideo, form:FormData, signal:AbortSignal) {
      const text = (name:string) => String(form.get(name) || '');
      const expires = text('expires') ? new Date(text('expires')).getTime() : Infinity;
      if (Number.isNaN(expires) || expires <= Date.now()) throw Error('Choose a future expiry date.');
      const until = await checkShare(store,video);
      if (until < expires) throw Error('Set expiry before the media permission ends on '+new Date(until).toLocaleString()+'.');
      const blob = await videoBlob(store,video);
      if (blob.size > 512 * 1024 ** 2) throw Error('This video exceeds the 512 MB review limit. Choose a smaller export.');
      const mime = video.mimeType.split(';')[0]!;
      const metadata = {
        source:video.id,title:video.title,seconds:video.durationSec,mime,password:text('password'),
        download:form.has('download'),comments:text('comments'),embed:text('embed') ? originOf(text('embed')) : null,
        captions:form.has('captions') ? video.subtitles?.vtt || '' : '',expires:Number.isFinite(expires) ? expires : null,
      };
      const draft = await api<{id:string}>('',signal,'POST',metadata);
      const id = safeId(draft.id);
      try {
        await api('/'+id+'/upload',signal,'PUT',blob.slice(0,blob.size,mime));
        if (await checkShare(store,video) < expires) throw Error('Permission changed during upload. Check it and try again.');
        signal.throwIfAborted();
        const {link} = await api<{link:Link}>('/'+id+'/publish',signal,'POST',{});
        signal.throwIfAborted();
        if (link?.id !== id || link.state !== 'live') throw Error('The review service could not confirm publication. Check the hosted copies.');
        return link;
      } catch (error) {
        try { await api('/'+id,AbortSignal.timeout(10000),'DELETE'); }
        catch {
          throw Error('Could not confirm removal of the upload. Reconnect and check Manage review links before sharing again.');
        }
        throw error;
      }
    },
  };
}

export type Publisher = ReturnType<typeof publisher>;
// The code is scoped to this page's lifetime. Closing or reloading clears it.
let active:Publisher|undefined;
export const connected = () => active;
export const connect = (client?:Publisher) => { active = client; };

import { textServiceId } from '@openheygen/providers';
import type { RunContext } from '@openheygen/contracts';
import { Button, Notice } from '@openheygen/ui-theme';
import { useState } from 'react';
import { useApp } from '../../services.tsx';
import { Connection } from '../../pages/settings/connection.tsx';
import type { useTask } from '../../pages/common/use-task.ts';
import type { Episode } from './episode.ts';
import { turns } from './script.ts';

type Task = ReturnType<typeof useTask>;
type Context = Required<Pick<RunContext, 'signal' | 'onProgress'>>;
type Installation = { installed:boolean; diskMB:number; memoryMB:number; python:string };
type Job = { status:string; error?:string; progress?:string };
type Result = { script?:string; installed?:boolean };
const loopback = (url:URL) => ['localhost','127.0.0.1','[::1]'].includes(url.hostname);

function address(value:string | undefined, local:boolean) {
  try {
    const url=new URL(value ?? '');
    if (!url.username && !url.password && !url.search && !url.hash &&
      (!local || loopback(url)) && (url.protocol==='https:' || (loopback(url) && url.protocol==='http:')) &&
      (!local || url.pathname==='/')) return url;
  } catch { /* Show setup guidance before submitting anything. */ }
}

// The writer key goes only to the paired loopback runner and the named writer.
// Keep all credentials out of the episode, revision history and exported files.
function connect(origin:string, token:string) {
  async function request<T>(path:string, signal:AbortSignal, method='GET', body?:object):Promise<T> {
    const response=await fetch(origin+'/v1/'+path,{
      method, signal:AbortSignal.any([signal,AbortSignal.timeout(25_000)]),
      cache:'no-store',credentials:'omit',redirect:'error',referrerPolicy:'no-referrer',
      headers:{Authorization:'Bearer '+token,...(body?{'Content-Type':'application/json'}:{})},
      body:body && JSON.stringify(body),
    }).catch(()=>{
      signal.throwIfAborted();
      throw Error('Could not reach the local runner. Start it and check its address in Advanced.');
    });
    if (response.status===204) return undefined as T;
    const reply=await response.json().catch(()=>null);
    if (response.status===401) throw Error('Copy the current runner token into Advanced, then reconnect.');
    if (response.status===404 && path==='podcast') throw Error('Update and restart the local runner to use document drafting.');
    if (!response.ok || !reply) throw Error(reply?.error?.message || 'The runner did not answer. Check Advanced and retry.');
    return reply;
  }
  return {
    status:(signal:AbortSignal)=>request<Installation>('podcast',signal),
    async run({signal,onProgress}:Context, body?:object) {
      signal.throwIfAborted();
      // Wait for the id even if cancelled during submission, so the job can be removed.
      const {id}=await request<{id:string}>(body?'podcast':'podcast/install',AbortSignal.timeout(25_000),'POST',body);
      if (!/^[a-f0-9-]{36}$/.test(id)) throw Error('The runner returned an invalid job. Restart it and try again.');
      const path='jobs/'+id;
      let removed=false;
      const cancel=()=>{
        if (removed) return;
        removed=true;
        void request(path,AbortSignal.timeout(5000),'DELETE').catch(()=>{});
      };
      signal.addEventListener('abort',cancel,{once:true});
      try {
        for (;;) {
          signal.throwIfAborted();
          const info=await request<Job>(path,signal);
          if (info.status==='done') return await request<Result>(path+'/result',signal);
          if (info.status==='failed') throw Error(info.error || 'The runner stopped. Check your settings and retry.');
          if (!['queued','running'].includes(info.status)) throw Error('The job stopped. Check the runner before retrying.');
          onProgress({phase:info.status==='queued'?'queued':'running',note:info.progress});
          await new Promise(resolve=>setTimeout(resolve,750));
        }
      } finally {
        signal.removeEventListener('abort',cancel);
        cancel();
      }
    },
  };
}

export function usePodcastWriter(task:Task) {
  const app=useApp();
  const runner=app.credentialsFor('local-runner'), writer=app.credentialsFor(textServiceId);
  const local=address(runner.url,true), destination=address(writer.baseUrl,false);
  const paired=local && runner.token ? connect(local.origin,runner.token) : undefined;
  const [setup,setSetup]=useState<Installation & {origin:string}>();
  const current=paired && local?.origin===setup?.origin ? setup : undefined;
  const ready=destination && writer.textModel && (loopback(destination) || writer.apiKey);
  const runnerProvider=app.providers.find(p=>p.manifest.id==='local-runner');
  const writingProvider=app.providers.find(p=>p.manifest.id===textServiceId);
  const refresh=async({signal}:Context)=>{
    if (!paired || !local) return;
    setSetup(undefined);
    const status=await paired.status(signal);
    signal.throwIfAborted();
    setSetup({...status,origin:local.origin});
  };
  const install=async(ctx:Context)=>{
    if (!paired || !current || current.installed) return;
    const result=await paired.run(ctx);
    ctx.signal.throwIfAborted();
    if (!result.installed) throw Error('Setup did not finish. Check available space and retry.');
    setSetup({...current,installed:true});
  };
  async function draft(episode:Episode,ctx:Context) {
    if (!paired || !current?.installed || !destination || !ready) throw Error('Finish setting up document drafting first.');
    const text=episode.topic.trim();
    if (text.length>100000) throw Error('Keep up to 100,000 characters. Shorten the document and try again.');
    const costs=loopback(destination)?'':' Your provider may charge even if you cancel. The price depends on your account.';
    if (!confirm('Send the displayed text and speaker languages to '+destination.host+' through the local runner? Only continue if you have permission.'+costs)) return;
    const result=await paired.run(ctx,{text,hostLanguage:episode.cast[0].language,guestLanguage:episode.cast[1].language,
      targetSeconds:parseInt(episode.length,10)*60,baseUrl:destination.href.replace(/\/$/,''),textModel:writer.textModel,apiKey:writer.apiKey});
    ctx.signal.throwIfAborted();
    const script=result.script?.trim();
    if (!script || new Set(turns(script).map(t=>t.speaker)).size!==2) throw Error('The writer did not return both speakers. Try more detail or another writing model.');
    return script;
  }
  const panel=<section className="pod-source" aria-label="Document writer">
    <p>Turn notes, slides or a document into a conversation. Review the text above before sending it to your writer.</p>
    <details>
      <summary>Advanced · connect your computer and writer</summary>
      <p>Start the local runner with <code>npm start -w @openheygen/runner</code> in the project folder. Copy its token here. These are your shared AI source settings.</p>
      {runnerProvider && <Connection provider={runnerProvider}/>}
      <h3>Writing service</h3>
      <p>Use a local chat server or enter your own service key and writing model.</p>
      {writingProvider && <Connection provider={writingProvider} fields={['apiKey','baseUrl','textModel']}/>}
    </details>
    {(!paired || !ready) && <Notice tone="hint">Connect {paired?'your writing service':'your computer'} in Advanced. Online writing needs your own key and may cost money. You can also choose Studio writer or use your own script.</Notice>}
    {paired && !current && <Button onClick={()=>void task.run(refresh)}>Check setup</Button>}
    {current && !current.installed && <>
      <p>Allow {current.diskMB} MB of disk space and {current.memoryMB} MB of memory for the writing tool. A local writing model needs its own space. Requires {current.python}.</p>
      <Button onClick={()=>void task.run(install)}>Install writing tool</Button>
    </>}
    {current?.installed && <p>Installed on this computer. <Button onClick={()=>void task.run(refresh)}>Check again</Button></p>}
    {destination && ready && <p>Text goes to <strong>{destination.host}</strong>. {loopback(destination)?'This address is on your computer.':'Your provider may charge for writing.'}</p>}
  </section>;
  return {draft,panel,ready:Boolean(ready && current?.installed)};
}

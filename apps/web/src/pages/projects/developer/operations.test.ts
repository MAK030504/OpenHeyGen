import 'fake-indexeddb/auto';
import {it,expect} from 'vitest';
import {openStore} from '@openheygen/studio-core';
import {browserVoice,providers} from '@openheygen/providers';
import type {AppServices} from '../../../services.tsx';
import {parseProjectFile} from '../project-file.ts';
import {approve,describe,modelChoices,type Review} from './operations.ts';
import type {Client} from './client.ts';

async function setup(){
  const store=await openStore('developer-'+crypto.randomUUID());
  const app={store,providers,bound:(stage:string)=>stage==='voice'?{adapter:browserVoice,credentials:{privateValue:'never exposed'}}:null} as AppServices;
  const requests:string[]=[];
  let output:Blob|undefined;
  const api={async json(path:string,method:string,value:unknown){
    requests.push(method+' '+path);
    if(value instanceof Blob)output=value;
  }} as unknown as Client;
  const run=async(request:Review['request'])=>{
    const job:Review={requester:'Example',id:'one',request,kind:request.kind,status:'queued',progress:0};
    await approve(app,api,job,new AbortController().signal,()=>{});
    return output!.text();
  };
  return {app,requests,run};
}
it('publishes available sources without credentials and rejects mismatched model IDs',async()=>{
  const {app,run,requests}=await setup();
  const data=modelChoices(app);
  expect(JSON.stringify(data)).not.toContain('never exposed');
  expect(data.filter(row=>row.selected).map(row=>row.id)).toEqual([browserVoice.manifest.id]);
  expect(describe(app,{kind:'voices',model:'another'}).ready).toBe(false);
  await expect(run({kind:'voices',model:'another'})).rejects.toThrow(/exact source/);
  expect(requests).toEqual(['POST review/one/claim','PATCH review/one']);
  const voices=JSON.parse(await run({kind:'voices',model:browserVoice.manifest.id})).voices;
  expect(voices.find((voice:{id:string})=>voice.id===browserVoice.voice?.defaultVoice?.id)).toBeTruthy();
  expect(JSON.stringify(voices)).not.toContain('never exposed');
});
it('parses a composition into editable Studio layers, keeps the actual file and rejects executable input',async()=>{
  const {app,run}=await setup();
  const source={kind:'composition',aspect:'1:1',title:'Walk',html:'<h1 data-motion="rise">By the shore</h1>',script:'A cold morning.'} as const;
  const {project}=parseProjectFile(await run(source));
  const saved=await app.store.projects.get(project.id);
  expect(saved?.scenes[0]?.elements[0]).toMatchObject({type:'text',text:'By the shore',enter:'rise'});
  expect(saved?.scenes[0]?.script).toBe(source.script);
  expect(project.scenes[0]?.compositions?.[0]?.html).toBe(source.html);
  await expect(run({...source,html:'<script>alert(1)</script>'})).rejects.toThrow();
  expect(await app.store.projects.list()).toHaveLength(1);
});

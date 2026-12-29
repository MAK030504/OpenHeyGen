import { Button, Notice } from '@openheygen/ui-theme';
import { references } from '@openheygen/studio-core';
import { useEffect, useState } from 'react';
import { useApp, useProjects } from '../../../services.tsx';
import { go } from '../../../router.ts';
import { download } from '../../common/format.ts';
import { progressText, useTask } from '../../common/use-task.ts';
import { exportProject, importProject } from '../project-file.ts';
import { client, type Client, type Job, type Page } from './client.ts';
import { approve, describe, modelChoices, type Review } from './operations.ts';
import { checkBrand } from './permissions.ts';
import './console.css';

type Copy = {id:string;title:string;revision:number;format:'webm'|'mp4'|null;expiresAt?:number};
type Key = {id:string;name:string;scopes:string[];expires:number};
type Asset = {id:string;type:string;bytes:number;basis?:string};
type Event = {ts:number;method:string;route:string;status:number};
type Rows = {keys:Key;projects:Copy;assets:Asset;jobs:Job;review:Review;logs:Event};
const tabs={projects:'Copies',keys:'Access',assets:'Files',jobs:'Exports and results',review:'Approvals',logs:'History'};
const scopes=['projects:read','projects:write','assets:read','assets:write','jobs:read','jobs:run','models:read','models:run'];
const extension=(blob:Blob)=>blob.type.split('/')[1]?.split(';')[0] || 'bin';
const sample={kind:'composition',aspect:'16:9',title:'Field journal',html:'<h1 data-motion="rise">An afternoon on the coast</h1>'};

export default function LocalConsole(){
  const [api,setApi]=useState<Client>();
  const [port,changePort]=useState('5278');
  const [code,enter]=useState('');
  const task=useTask();
  if(api)return <Workspace api={api} leave={()=>setApi(undefined)}/>;
  return <div className="dev-service">
    <h3>Connect a local app</h3>
    <p>Send selected copies to a private workspace on this device. Other apps can render them even after this tab closes. The local service must stay open.</p>
    <details><summary>Advanced · start the service</summary>
      <p>Run this from the source folder with Node.js 22.18 or later. Exports need Chrome and a current Studio build.</p>
      <label>Local port<input type="number" min="1024" max="65535" className="input" value={port} onChange={e=>changePort(e.target.value)}/></label>
      <pre>{(port==='5278'?'':'STUDIO_DEV_PORT='+Number(port)+' ')+'node scripts/studio-api.mjs start --origin '+location.origin}</pre>
      <p>Stop with Ctrl+C. The session code changes each time. Copies, results and scoped keys stay in your home folder under <code>.openheygen/developer</code>.</p>
    </details>
    <form onSubmit={event=>{
      event.preventDefault();
      void task.run(async({signal})=>{
        const connection=client(code.trim(),Number(port));
        const actor=await connection.json<{id:string}>('session','GET',undefined,signal);
        if(actor.id!=='owner')throw Error('Use the private session code shown when you started the service.');
        enter(''); setApi(connection);
      });
    }}>
      <label>Private session code<input type="password" className="input" autoComplete="off" value={code} onChange={e=>enter(e.target.value)}/></label>
      <Button variant="primary" disabled={!code.trim()||task.busy} type="submit">Pair service</Button>
    </form>
    {task.error&&<Notice tone="danger">{task.error}</Notice>}
  </div>;
}

function Workspace({api,leave}:{api:Client;leave:()=>void}) {
  const app=useApp(),projects=useProjects();
  const task=useTask();
  const [tab,show]=useState<keyof Rows>('projects');
  const [offset,skip]=useState(0),[version,bump]=useState(0);
  const [rows,setRows]=useState<Page<Rows[keyof Rows]>>();
  const [problem,fail]=useState('');
  const [selection,select]=useState(''),[mode,format]=useState<'draft'|'webm'|'mp4'>('draft');
  const [name,rename]=useState(''),[grants,pick]=useState(['projects:read']);
  const [issued,reveal]=useState<{id:string;token:string}>();
  const [notice,say]=useState('');
  const [basis,setBasis]=useState('');
  const [requestText,editRequest]=useState(JSON.stringify(sample,null,2));
  const refresh=()=>bump(n=>n+1);
  const work=(fn:Parameters<typeof task.run>[0])=>void task.run(async ctx=>{
    say('');
    try{await fn(ctx);}finally{refresh();}
  });
  useEffect(()=>{
    const controller=new AbortController();
    setRows(undefined);fail('');
    let timer:number|undefined;
    const load=async()=>{
      try{
        const data=await api.json<Page<Rows[keyof Rows]>>(tab+'?limit=8&offset='+offset,'GET',undefined,controller.signal);
        if(controller.signal.aborted)return;
        if(!data.items.length && offset>0){skip(Math.max(0,offset-8));return;}
        setRows(data);
        if(tab==='jobs'||tab==='review')timer=window.setTimeout(load,4000);
      }catch(error){
        if(!controller.signal.aborted)fail(error instanceof Error?error.message:'Reconnect to the local service.');
      }
    };
    void load();
    return ()=>{controller.abort();clearTimeout(timer);};
  },[api,tab,offset,version]);
  const entries=<T extends keyof Rows>(kind:T)=>tab===kind?(rows?.items??[]) as Rows[T][]:[];
  const prepare=()=>work(async({signal})=>{
    const project=await app.store.projects.get(selection);
    if(!project||project.trashedAt)throw Error('Choose a current Studio project.');
    await checkBrand(app.store,project);
    const copy={...project,notes:[]};
    const snapshot=mode==='draft'
      ?new Blob(['{"backup":',await exportProject(app.store,copy),'}'],{type:'application/json'})
      :await (await import('../../../editor/render-file.ts')).renderFile(app.store,copy,mode);
    const {checkShare}=await import('../../watch/host.ts');
    const until=await checkShare(app.store,{projectId:project.id,permissions:references(project)});
    // Insert the permission deadline without decoding and re-encoding a large media file.
    const file=Number.isFinite(until)
      ?new Blob(['{"expiresAt":',String(until),',',snapshot.slice(1)],{type:'application/json'}):snapshot;
    if(file.size>100*1024**2)throw Error('That copy exceeds 100 MB. Split the project or remove unused media first.');
    const saved=await api.json<Copy>('projects','POST',file,signal);
    say('Copy added · '+saved.id);skip(0);
  });
  const cancel=(id:string)=>work(async({signal})=>{
    await api.json('jobs/'+id,'DELETE',undefined,signal);
    say('Stop requested. Check any charges with the selected source.');
  });
  return <section className="dev-service" aria-label="Local service">
    <div className="dev-line"><strong>Paired on this device</strong>
      <Button disabled={task.busy} onClick={leave}>Disconnect</Button>
      <Button disabled={task.busy} onClick={refresh}>Refresh</Button>
    </div>
    <div className="dev-line" role="group" aria-label="Local service tools">
      {(Object.keys(tabs) as Array<keyof Rows>).map(kind=>
        <Button key={kind} disabled={task.busy} aria-pressed={tab===kind}
          onClick={()=>{show(kind);setRows(undefined);skip(0);say('');reveal(undefined);refresh();}}>{tabs[kind]}</Button>)}
    </div>
    {task.busy&&<div role="status">{progressText(task.progress,'Working')}
      {task.progress?.fraction!==undefined&&<progress max={1} value={task.progress.fraction}/>}
      <Button onClick={task.cancel}>Stop</Button>
    </div>}
    {notice&&<p role="status">{notice}</p>}
    {(task.error||problem)&&<Notice tone="danger">{task.error||problem}</Notice>}
    {task.warning&&<Notice tone="warn">{task.warning}</Notice>}
    <fieldset disabled={task.busy}>
      {tab==='projects'&&<>
        <p>Share a separate copy of up to 100 MB, including media and excluding private notes. Only choose a video format when all takes are ready. After a script edit, open the copy in Studio to record fresh takes.</p>
        <p>Review sharing permission in Avatars first. If you withdraw permission later, remove the copy here too. Apps may keep files they already downloaded.</p>
        <label>Project<select className="input" value={selection} onChange={e=>select(e.target.value)}>
          <option value="">Choose a project</option>
          {projects?.map(project=><option key={project.id} value={project.id}>{project.title}</option>)}
        </select></label>
        <label>Copy type<select className="input" value={mode} onChange={e=>format(e.target.value as typeof mode)}>
          <option value="draft">Editable draft</option><option value="mp4">Ready to export · MP4</option><option value="webm">Ready to export · WebM</option>
        </select></label>
        <Button variant="primary" disabled={!selection} onClick={prepare}>Send copy</Button>
        {entries('projects').map(copy=><article key={copy.id}>
          <strong>{copy.title} · revision {copy.revision} · {copy.format??'draft'}</strong><code>{copy.id}</code>
          {copy.expiresAt!=null&&<span>Media permission expires {new Date(copy.expiresAt).toLocaleString()}</span>}
          <div className="dev-line">
            <Button onClick={()=>work(async({signal})=>{
              const data=await api.file('projects/'+copy.id+'/file',signal);
              const result=await importProject(app.store,await data.text());
              go('studio/'+result.project.id);
            })}>Open new Studio copy</Button>
            {copy.format&&<Button onClick={()=>work(async({signal})=>{
              const job=await api.json<Job>('projects/'+copy.id+'/render','POST',{revision:copy.revision,format:copy.format},signal,crypto.randomUUID());
              say('Export submitted · '+job.id);setRows(undefined);show('jobs');skip(0);
            })}>Export {copy.format}</Button>}
            <Button onClick={()=>{if(confirm('Remove this service copy, cancel pending exports and block future downloads of its videos?'))work(async({signal})=>{
              await api.json('projects/'+copy.id+'?revision='+copy.revision,'DELETE',undefined,signal);
            });}}>Remove copy</Button>
          </div>
        </article>)}
      </>}
      {tab==='keys'&&<>
        <p>Allow only the actions this app needs. File and project access applies to every copy or file here. Jobs and results stay separate for each key. Model requests also need your approval.</p>
        <label>App name<input className="input" maxLength={120} value={name} onChange={e=>rename(e.target.value)}/></label>
        <div className="dev-line">{scopes.map(scope=><label key={scope}><input type="checkbox" checked={grants.includes(scope)}
          onChange={e=>pick(e.target.checked?[...grants,scope]:grants.filter(g=>g!==scope))}/>{scope}</label>)}</div>
        <Button variant="primary" disabled={!name.trim()||!grants.length} onClick={()=>work(async({signal})=>{
          reveal(await api.json<{id:string;token:string}>('keys','POST',{name,scopes:grants},signal));skip(0);
        })}>Issue seven-day key</Button>
        {issued&&<article><strong>Copy now. This secret appears once.</strong><code>{issued.token}</code><Button onClick={()=>reveal(undefined)}>Hide key</Button></article>}
        {entries('keys').map(key=><article key={key.id}><strong>{key.name}</strong>
          <span>{key.scopes.join(', ')} · expires {new Date(key.expires).toLocaleString()}</span>
          <Button onClick={()=>work(async({signal})=>{await api.json('keys/'+key.id,'DELETE',undefined,signal);if(issued?.id===key.id)reveal(undefined);})}>Revoke</Button>
        </article>)}
      </>}
      {tab==='assets'&&<>
        <label>Add a picture, audio or video up to 100 MB<input type="file" accept="image/png,image/jpeg,image/webp,audio/mpeg,audio/wav,video/mp4,video/webm"
          onChange={e=>{const file=e.target.files?.[0];e.target.value='';if(file)work(async({signal})=>{
            const asset=await api.json<Asset>('assets','POST',file,signal);say('File saved · '+asset.id);skip(0);
          });}}/></label>
        <p>Review each file before approving edits and sharing. Approve portraits and recordings only with permission from the people shown or heard. Review each use of a model separately in Approvals.</p>
        <label>Permission for the file you approve<select className="input" value={basis} onChange={e=>setBasis(e.target.value)}>
          <option value="">Choose permission</option><option value="self">My own media</option><option value="permission">I have permission</option><option value="synthetic">Generated media I may use</option>
        </select></label>
        {entries('assets').map(file=><article key={file.id}>
          <strong>{file.type} · {file.bytes.toLocaleString()} bytes · {file.basis??'unapproved'}</strong><code>{file.id}</code>
          <div className="dev-line">
            <Button onClick={()=>work(async({signal})=>{const data=await api.file('assets/'+file.id+'/file',signal);download(data,file.id+'.'+extension(data));})}>Download to review</Button>
            <Button disabled={!file.basis&&!basis} onClick={()=>work(async({signal})=>{
              await api.json('assets/'+file.id+'/consent',file.basis?'DELETE':'PUT',file.basis?undefined:{basis},signal);
              setBasis('');
            })}>{file.basis?'Withdraw permission':'Approve use'}</Button>
            <Button onClick={()=>{if(confirm('Delete this source and stop requests using it?'))work(async({signal})=>{
              await api.json('assets/'+file.id,'DELETE',undefined,signal);
            });}}>Delete file</Button>
          </div>
        </article>)}
      </>}
      {tab==='jobs'&&entries('jobs').map(job=><article key={job.id}><strong>{job.kind} · {job.status}</strong><code>{job.id}</code>
        {job.error&&<p>{job.error}</p>}
        {job.status==='running'&&<progress max={1} value={job.progress||undefined}/>}
        {job.status==='done'&&<Button onClick={()=>work(async({signal})=>{
          const data=await api.file('jobs/'+job.id+'/result',signal);download(data,job.kind+'-'+job.id+'.'+extension(data));
        })}>Download result</Button>}
        {(job.status==='queued'||job.status==='running')&&<Button onClick={()=>cancel(job.id)}>Cancel</Button>}
      </article>)}
      {tab==='review'&&<>
        <p>Share the names and IDs of your configured sources with authorized apps. Review each request before running it. The requesting app receives the result. Keep this window open until it finishes.</p>
        <Button onClick={()=>work(async({signal})=>{
          await api.json('models','PUT',modelChoices(app),signal);
          say('Source choices shared. Your credentials stay in Studio.');
        })}>Share source choices</Button>
        {entries('review').map(job=>{
          const plan=describe(app,job.request);
          return <article key={job.id}>
            <strong>{job.requester} · {job.kind} · {job.status}</strong><code>{job.id}</code>
            <pre>{JSON.stringify(job.request,null,2)}</pre>
            <p>{plan.note}</p>
            {!plan.ready&&plan.stage&&<a href={'#/settings?advanced=1&stage='+plan.stage}>Set up source</a>}
            <div className="dev-line">
              {plan.ready&&job.status==='queued'&&<Button variant="primary" onClick={()=>work(async({signal,onProgress})=>{
                await approve(app,api,job,signal,onProgress);say('Result saved. Find it in Exports and results.');
              })}>Approve and run</Button>}
              <Button onClick={()=>cancel(job.id)}>Cancel request</Button>
            </div>
          </article>;
        })}
      </>}
      {tab==='logs'&&entries('logs').map((event,i)=><code key={i}>{new Date(event.ts).toLocaleTimeString()} · {event.method} {event.route} · {event.status}</code>)}
      {rows&&!rows.items.length&&<p>No entries on this page.</p>}
      <div className="dev-line">
        {offset>0&&<Button onClick={()=>skip(offset-8)}>Previous</Button>}
        {rows&&rows.total>offset+8&&<Button onClick={()=>skip(offset+8)}>Next</Button>}
      </div>
    </fieldset>
    <details><summary>Advanced · command line and request examples</summary>
      <p>Try a local request from this window. The example creates an editable title in Projects after you approve it.</p>
      <label>Request JSON<textarea className="input" rows={7} value={requestText} onChange={e=>editRequest(e.target.value)}/></label>
      <div className="dev-line">
        <Button disabled={task.busy||!requestText.trim()} onClick={()=>work(async({signal})=>{
          let data;
          try{data=JSON.parse(requestText);}catch{throw Error('Check the quotes, commas and braces in the request.');}
          const result=await api.json<Job|{items:Job[]}>(data?.operations?'bulk':'operations','POST',data,signal,crypto.randomUUID());
          setRows(undefined);show('review');skip(0);reveal(undefined);
          say('Review the request before running it · '+('items' in result?result.items.map(item=>item.id).join(', '):result.id));
        })}>Send for approval</Button>
        <Button disabled={task.busy} onClick={()=>editRequest(JSON.stringify(sample,null,2))}>Load example</Button>
        <Button disabled={task.busy} onClick={()=>work(async({signal})=>{
          const data=await api.file('schema',signal);
          download(data,'studio-requests.json');
        })}>Download request formats</Button>
      </div>
      <p>Set STUDIO_DEV_TOKEN in the calling process to a scoped key. For custom ports set STUDIO_DEV_PORT too. Use the same submission ID to retry a request.</p>
      <pre>{`node scripts/studio-api.mjs list projects
node scripts/studio-api.mjs schema
node scripts/studio-api.mjs project PROJECT_ID
node scripts/studio-api.mjs upload cover.png image/png
node scripts/studio-api.mjs edit PROJECT_ID SCENE_ID 1 --image APPROVED_ASSET_ID
node scripts/studio-api.mjs render PROJECT_ID 2 mp4 --key first-export
node scripts/studio-api.mjs status JOB_ID
node scripts/studio-api.mjs download JOB_ID movie.mp4
node scripts/studio-api.mjs list models
node scripts/studio-api.mjs submit request.json --key first-request

curl -H "Authorization: Bearer $STUDIO_DEV_TOKEN" ${api.address}projects

POST /v1/operations
Content-Type: application/json
Authorization: Bearer YOUR_KEY
Idempotency-Key: first-title
{"kind":"composition","aspect":"16:9","title":"Opening","html":"<h1>Field journal</h1>"}`}</pre>
      <p>Use jobs:run and jobs:read for exports. To change a background, add projects:write and assets:read, then approve the uploaded image under Files. Uploads need assets:write.</p>
      <p>Use models:read to see shared choices. Use models:run and jobs:read together for requests. Media requests also need assets:read. Get supported operations and limits from GET /v1/schema.</p>
    </details>
  </section>;
}

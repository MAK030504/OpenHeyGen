import { setTimeout as sleep } from 'node:timers/promises';
import { existsSync } from 'node:fs';
import { z } from 'zod';

// One storyboard validator in the repository and in the downloadable package.
const local = new URL('./openheygen-mcp.mjs', import.meta.url);
const { tool, storyboard } = await import(existsSync(local) ? local.href : '../../web/public/openheygen-mcp.mjs');
const identifier = z.string().regex(/^[a-zA-Z0-9_-]{1,160}$/);
const job = z.strictObject({id:identifier});
const jobs = {
  list_projects: {
    description:'List shared copies with their render format and current revision. A null format means the user must first send a render copy from Studio.',
    schema:z.strictObject({offset:z.number().int().min(0).max(1000000).optional()}),
    scopes:['projects:read'],
  },
  read_storyboard: {
    description:'Return editable narration and headings from a selected Studio project as JSON. Paste the full result into Studio to make a copy. Media and private notes stay in the original.',
    schema:z.strictObject({projectId:identifier}), scopes:['projects:read'],
  },
  render_project: {
    description:'Render a specific saved revision using its completed takes. Confirm with the user first. Reuse the same requestId for retries. Check job_status if the job is still running.',
    schema:z.strictObject({projectId:identifier, revision:z.number().int().positive(), format:z.enum(['mp4','webm']),
      requestId:z.string().regex(/^[a-zA-Z0-9._-]{8,100}$/)}),
    scopes:['jobs:read','jobs:run'],
  },
  job_status: { description:'Read the current render state and progress by job ID. The download path is private. Retrieve it from Studio under Exports and results.', schema:job, scopes:['jobs:read'] },
  cancel_job: { description:'Stop the specified render after confirmation.', schema:job, scopes:['jobs:read','jobs:run'] },
};
export const allScopes = ['storyboard:write','projects:read','jobs:read','jobs:run'];
export const required = name => name === tool.name ? ['storyboard:write'] :
  typeof name==='string' && Object.hasOwn(jobs, name) ? jobs[name].scopes : [];
const text = value => ({ content:[{type:'text', text:JSON.stringify(value)}] });
const failure = message => ({ isError:true, content:[{type:'text',text:message}] });
const denied = 'This connection lacks permission. Review its scopes and reconnect.';
const state = z.object({id:identifier,status:z.enum(['queued','running','done','failed','cancelled']),progress:z.number().min(0).max(1).optional()});
const page = z.object({items:z.array(z.object({id:identifier,title:z.string(),revision:z.number().int(),format:z.enum(['mp4','webm']).nullable()})),total:z.number().int()});
const session = z.object({id:identifier, scopes:z.array(z.string())});
class ApiError extends Error {}

function jobResult(result) {
  if (result.status==='done') return text({...result,download:'/v1/jobs/'+result.id+'/result'});
  if (result.status==='failed') return { ...text({...result,message:'Open Exports and results in Studio for the reason. Check the copy before submitting another export.'}),isError:true };
  return text(result);
}

export function createTools({token,port=5278,scopes=allScopes,fetcher=fetch,pause=sleep,cancelOnAbort=true}) {
  if (!Number.isInteger(port) || port<1024 || port>65535) throw Error('Choose the port of the local Studio API.');
  // Never derive an origin or credentials from an agent argument or the OAuth token.
  const origin='http://127.0.0.1:'+port;
  const allowed = name => (name===tool.name || Boolean(token)) && required(name).every(scope=>scopes.includes(scope));
  const tools = [tool,...Object.entries(jobs).map(([name,{description,schema}])=>({
    name,description,inputSchema:z.toJSONSchema(schema,{target:'draft-7'}),
    annotations:{readOnlyHint:['list_projects','job_status','read_storyboard'].includes(name),destructiveHint:name==='cancel_job',openWorldHint:false},
  }))].filter(({name})=>allowed(name));
  async function request(path,signal,body,key,method='GET') {
    const response = await fetcher(origin+'/v1/'+path, {
      method, signal:AbortSignal.any([signal,AbortSignal.timeout(10000)]), redirect:'error',
      headers:{Authorization:'Bearer '+token, 'Content-Type':'application/json', ...(key && {'Idempotency-Key':key})},
      body:body && JSON.stringify(body),
    });
    if (!response.ok) throw new ApiError({
      401:'The local connection expired. Reconnect it in Studio.',403:denied,
      404:'The item was not found. List projects or check the job ID.',
      409:'Check the revision, prepared format and media permissions. Use a new requestId only for a different export.',
      429:'The Studio API is busy. Retry the same request later.',
    }[response.status] ?? 'The local API refused the request. Review the project in Studio.');
    return response.status === 204 ? null : response.json();
  }
  // Fetch again for each discovery or operation, including after revocation. The local
  // service remains responsible for authorizing the actual operation.
  async function available(signal) {
    if (!token || tools.every(t=>t.name===tool.name)) return {tools};
    const offline = tools.filter(t=>t.name===tool.name);
    try {
      const actor=session.parse(await request('session',signal));
      if (actor.id==='owner') return {tools:offline,error:'Replace the private session code with a scoped Studio key.'};
      return {tools:tools.filter(t=>t.name===tool.name || required(t.name).every(scope=>actor.scopes.includes(scope)))};
    } catch(e) {
      return {tools:offline,error:e instanceof ApiError ? e.message : 'Start the local Studio service and check the port, then reconnect.'};
    }
  }
  async function call({name,arguments:input={},_meta}, {signal=new AbortController().signal,sendNotification}={}) {
    if (!tools.some(t=>t.name===name)) return failure(denied);
    if (name===tool.name) return storyboard(input);
    const parsed=jobs[name].schema.safeParse(input);
    if (!parsed.success) return failure('Check the required fields in the tool description and try again.');
    const args=parsed.data;
    let id;
    try {
      if (name==='list_projects') return text(page.parse(await request('projects?limit=20&offset='+(args.offset??0),signal)));
      if (name==='read_storyboard') {
        const p = await request('projects/'+args.projectId,signal);
        return storyboard({title:p.title, aspect:p.aspect, scenes:p.scenes.map(({script,elements},i)=>({
          heading:elements?.find(e=>e.type==='text' && e.text?.trim())?.text || 'Scene '+(i+1),
          script,
        }))});
      }
      if (name==='cancel_job') {
        const result=await request('jobs/'+args.id,signal,undefined,undefined,'DELETE');
        return text(result?.status ? state.parse(result) : {id:args.id,cancellationRequested:true});
      }
      if (name==='job_status') return jobResult(state.parse(await request('jobs/'+args.id,signal)));
      const submitted=await request('projects/'+args.projectId+'/render',signal,
        {revision:args.revision,format:args.format},args.requestId,'POST');
      id=identifier.parse(submitted.id);
      // Keep the first request short enough for common client deadlines. The API owns the job.
      const deadline=Date.now()+20000;
      let previous=-1;
      for (;;) {
        const result=state.parse(await request('jobs/'+id,signal));
        if (result.id!==id) throw Error();
        if (_meta?.progressToken!=null && sendNotification && result.progress>previous) {
          await sendNotification({method:'notifications/progress',params:{
            progressToken:_meta.progressToken, progress:result.progress, total:1, message:'Render '+id+' · '+result.status,
          }});
          previous=result.progress;
        }
        if (!['queued','running'].includes(result.status) || Date.now()>=deadline) return jobResult(result);
        await pause(750,undefined,{signal});
      }
    } catch(e) {
      if (cancelOnAbort && signal.aborted && id) {
        await request('jobs/'+id,new AbortController().signal,undefined,undefined,'DELETE').catch(()=>{});
        return failure('Stopped waiting. Check job '+id+' to confirm cancellation.');
      }
      if (e instanceof ApiError) return failure(e.message);
      return failure(id ? 'Lost the connection. Use job_status for '+id+' before retrying.' :
        'Check the Studio API connection. If you requested a render, retry with the same requestId.');
    }
  }
  async function authorizedCall(params,context) {
    if (params.name===tool.name) return call(params,context);
    const access=await available(context.signal);
    if (!access.tools.some(t=>t.name===params.name)) return failure(access.error ?? denied);
    return call(params,context);
  }
  return {tools,call,available,authorizedCall};
}

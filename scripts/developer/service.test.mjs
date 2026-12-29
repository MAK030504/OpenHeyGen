import test from 'node:test';
import assert from 'node:assert/strict';
import {studioService} from './service.mjs';

const origin='http://localhost:5183';
function setup(t,render=()=>{throw Error('Unexpected render');}){
  const api=studioService({origin,render});
  t.after(()=>api.close());
  const request=async(path,{method='GET',data,token=api.ownerToken,status=200,key,headers={}}={})=>{
    const raw=data instanceof Uint8Array;
    const response=await api.app.request('http://127.0.0.1:5278/v1/'+path,{
      method,headers:{origin,authorization:'Bearer '+token,...(data&&!raw&&{'content-type':'application/json'}),
        ...(key&&{'idempotency-key':key}),...headers},body:raw?data:JSON.stringify(data),
    });
    const text=await response.text();
    assert.equal(response.status,status,path+' -> '+response.status+' '+text.slice(0,200));
    return response.headers.get('content-type')?.includes('json')?JSON.parse(text):text;
  };
  const issue=async(...scopes)=>(await request('keys',{method:'POST',data:{name:'test',scopes},status:201}));
  return {request,issue};
}
const file={backup:{format:'talking-video-project',version:1,assets:[],avatars:[],
  project:{title:'Draft',notes:['private'],aspect:'16:9',scenes:[{id:'first',script:'Keep this private',elements:[],take:{}}]}},
  render:{format:'openheygen-render-1',plan:{format:'mp4'},fonts:[],pronunciation:[],permissions:[]}};
test('owner grants explicit scopes, revokes and never logs request input or path parameters',async t=>{
  const {request,issue}=setup(t);
  await request('session',{headers:{origin:'https://example.org'},status:403});
  const {token,id}=await issue('projects:read');
  const project=await request('projects',{method:'POST',data:file,status:201});
  assert.equal((await request('projects?limit=1&offset=0',{token})).items[0].id,project.id);
  assert.equal((await request('projects?limit=1&offset=1',{token})).items.length,0);
  await request('projects?limit=0',{token,status:400});
  await request('projects/'+project.id+'/file',{token,status:403});
  const copy=await request('projects/'+project.id+'/file');
  assert.equal(copy.project.notes,undefined);
  await request('projects/SECRET?credential=hidden',{token,status:404});
  await request('keys/'+id,{method:'DELETE',status:204});
  await request('projects',{token,status:401});
  const log=JSON.stringify(await request('logs'));
  assert.ok(!log.includes(token));
  assert.doesNotMatch(log,/SECRET|hidden|Keep this private/);
  assert.match(log,/projects\/:id/);
});
test('only the expected revision changes, idempotent render observes cancellation',async t=>{
  let cancel,start;
  const started=new Promise(r=>{start=r;});
  const {request}=setup(t,({signal,progress})=>new Promise((_,reject)=>{
    progress(40);start();signal.addEventListener('abort',()=>{cancel=true;reject(Error('stopped'));});
  }));
  const project=await request('projects',{method:'POST',data:file,status:201});
  const path='projects/'+project.id;
  const change={method:'PATCH',data:{revision:1,color:'#008844'}};
  assert.equal((await request(path+'/scenes/first',change)).revision,2);
  await request(path+'/scenes/first',{...change,status:409});
  const options={method:'POST',data:{revision:2,format:'mp4'},key:'test-1234'};
  const {id}=await request(path+'/render',{...options,status:202});
  await started;
  assert.equal((await request(path+'/render',options)).id,id);
  assert.equal((await request('jobs/'+id)).progress,.4);
  await request(path+'/render',{...options,data:{revision:2,format:'webm'},status:409});
  assert.equal((await request('jobs/'+id,{method:'DELETE'})).status,'cancelled');
  assert.equal(cancel,true);
  await request('jobs/'+id+'/result',{status:409});
  await request(path+'/scenes/first',{method:'PATCH',data:{revision:2,script:'New line'}});
  assert.equal((await request(path+'/file')).project.scenes[0].take,null);
  await request(path+'/render',{...options,key:'test-4567',data:{revision:3,format:'mp4'},status:409});
  await request(path+'?revision=3',{method:'DELETE',status:204});
});
test('real schema, binary uploads and owner-only permission withdrawal cancel media work',async t=>{
  const {request,issue}=setup(t);
  const {token}=await issue('assets:write','assets:read','jobs:read','models:run');
  const schema=await request('schema',{token});
  for(const kind of ['agent','composition','voices','speech','image','dub','translate','clip'])
    assert.ok(JSON.stringify(schema.input['POST /v1/operations']).includes('"'+kind+'"'));
  const upload={token,method:'POST',headers:{'content-type':'video/mp4'},data:Buffer.from('a bad file')};
  await request('assets',{...upload,status:415});
  const media=Buffer.from('0000ftyp0000');
  const {id}=await request('assets',{...upload,data:media,status:201});
  assert.equal(await request('assets/'+id+'/file',{token}),media.toString());
  const options={token,method:'POST',key:'clip-test',data:{kind:'clip',assetId:id,start:0,end:2,aspect:'9:16'}};
  await request('operations',{...options,status:409});
  const consent='assets/'+id+'/consent';
  await request(consent,{token,method:'PUT',data:{basis:'self'},status:403});
  await request(consent,{method:'PUT',data:{basis:'self'}});
  const job=await request('operations',{...options,status:202});
  await request('review/'+job.id+'/claim',{token,method:'POST',status:403});
  await request('review/'+job.id+'/claim',{method:'POST'});
  await request(consent,{method:'DELETE',status:204});
  assert.equal((await request('jobs/'+job.id,{token})).status,'cancelled');
  await request('assets/'+id,{method:'DELETE',status:204});
});
test('validates the whole batch before enqueueing, isolates requests, links agent turns and prevents double claims',async t=>{
  const {request,issue}=setup(t);
  const {token}=await issue('jobs:read','models:run');
  const other=await issue('jobs:read','models:run');
  const agent={kind:'agent',model:'writer',instruction:'Three scenes in a garden'};
  const options={method:'POST',token,key:'batch-123'};
  await request('bulk',{...options,data:{operations:[agent,{kind:'dub'}]},status:400});
  assert.equal((await request('jobs')).total,0);
  const batch=await request('bulk',{...options,data:{operations:[agent,{kind:'translate',model:'translator',texts:['Garden'],targetLanguage:'es'}]},status:202});
  const id=batch.items[0].id;
  assert.equal((await request('review')).total,2);
  await request('jobs/'+id,{token:other.token,status:404});
  await request('review/'+id+'/claim',{method:'POST'});
  await request('review/'+id+'/claim',{method:'POST',status:409});
  await request('review/'+id+'/result',{method:'PUT',data:{scenes:['Flowers']}});
  const next=await request('operations',{...options,key:'next-turn',data:{...agent,previous:id},status:202});
  const {turns}=await request('agents/'+next.id,{token});
  assert.equal(turns.length,2);
  assert.deepEqual(turns[0].scenes,['Flowers']);
  await request('operations',{...options,token:other.token,data:{...agent,previous:id},status:409});
});
test('withdrawal blocks a previously assigned background even in a prepared copy',async t=>{
  const {request}=setup(t);
  const project=await request('projects',{method:'POST',data:file,status:201});
  const path='projects/'+project.id;
  const image=await request('assets',{method:'POST',headers:{'content-type':'image/png'},data:Buffer.from('89504e470d0a1a0a','hex'),status:201});
  await request('assets/'+image.id+'/consent',{method:'PUT',data:{basis:'permission'}});
  await request(path+'/scenes/first',{method:'PATCH',data:{imageAssetId:image.id,revision:1}});
  await request('assets/'+image.id+'/consent',{method:'DELETE',status:204});
  await request(path+'/file',{status:409});
  await request(path+'/render',{method:'POST',data:{revision:2,format:'mp4'},key:'withdrawn',status:409});
  await request(path+'/scenes/first',{method:'PATCH',data:{color:'#003300',revision:2}});
  assert.deepEqual((await request(path+'/file')).assets,[]);
});

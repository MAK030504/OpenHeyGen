import test from 'node:test';
import assert from 'node:assert/strict';
import { generateKeyPair, SignJWT } from 'jose';
import { createTools } from './tools.mjs';
import { protect } from './oauth.mjs';

const render = {name:'render_project', _meta:{progressToken:0}, arguments:{
  projectId:'demo',format:'mp4',revision:4,requestId:'script-0001',
}};
const text = result=>result.content[0].text;
test('offline clients have storyboard access only, and private fields are discarded', async ()=>{
  const api=createTools({});
  assert.deepEqual(api.tools.map(t=>t.name),['make_storyboard']);
  const data={title:'A',aspect:'9:16',scenes:[{heading:'Start',script:'Welcome'}]};
  assert.deepEqual(JSON.parse(text(await api.call({name:'make_storyboard',arguments:{...data,private:'ignore'}}))),data);
  assert.equal((await api.call(render)).isError,true);
});

test('scoped project handoff includes text without embedded files or private notes', async ()=>{
  const api=createTools({token:'example',scopes:['projects:read'],fetcher:async url=>{
    assert.equal(url,'http://127.0.0.1:5278/v1/projects/demo');
    return Response.json({title:'Draft',aspect:'1:1',notes:['private'],scenes:[{elements:[{type:'text',text:'Title'}],script:'Words'}]});
  }});
  assert.equal((await api.call(render)).isError,true);
  const result=await api.call({name:'read_storyboard',arguments:{projectId:'demo'}});
  assert.deepEqual(JSON.parse(text(result)),{title:'Draft',aspect:'1:1',scenes:[{heading:'Title',script:'Words'}]});
  assert.equal((await api.call({name:'read_storyboard',arguments:{projectId:'../jobs'}})).isError,true);
});

test('render submits a revision once, reports measured progress and exposes only the scoped result path', async ()=>{
  const events=[],counts=[];
  const api=createTools({token:'example',pause:async()=>{},fetcher:async(url,options)=>{
    assert.equal(options.headers.Authorization,'Bearer example');
    assert.equal(options.redirect,'error');
    counts.push(options.method);
    if(options.method==='POST'){
      assert.equal(url,'http://127.0.0.1:5278/v1/projects/demo/render');
      assert.equal(options.headers['Idempotency-Key'],'script-0001');
      assert.deepEqual(JSON.parse(options.body),{revision:4,format:'mp4'});
      return Response.json({id:'render1',status:'queued'});
    }
    assert.equal(url,'http://127.0.0.1:5278/v1/jobs/render1');
    return Response.json({id:'render1',status:counts.length>2?'done':'running',progress:counts.length>2?1:.4,token:'ignore'});
  }});
  const result=await api.call(render,{sendNotification:event=>events.push(event.params)});
  assert.deepEqual(counts,['POST','GET','GET']);
  assert.deepEqual(events.map(e=>[e.progressToken,e.progress]),[[0,.4],[0,1]]);
  assert.deepEqual(JSON.parse(text(result)),{id:'render1',status:'done',progress:1,download:'/v1/jobs/render1/result'});
});

test('cancel interrupts the active job, and a rejected connection never echoes provider details', async()=>{
  const abort=new AbortController(), calls=[];
  const api=createTools({token:'example',pause:async()=>{abort.abort();abort.signal.throwIfAborted();},fetcher:async(url,o)=>{
    calls.push(o.method);
    return Response.json({id:'job',status:'queued',progress:0});
  }});
  assert.equal((await api.call(render,{signal:abort.signal})).isError,true);
  assert.deepEqual(calls,['POST','GET','DELETE']);
  const denied=createTools({token:'example',fetcher:async()=>Response.json({error:'secret'},{status:403})});
  assert.match(text(await denied.call(render)),/permission/);
  assert.doesNotMatch(text(await denied.call(render)),/secret|example/);
});

test('OAuth protected resource validates signature, issuer, audience, client, subject, lifetime and scopes',async()=>{
  const resource='https://studio.example.org/mcp', issuer='https://identity.example.org';
  const {privateKey,publicKey}=await generateKeyPair('ES256');
  const auth=protect({MCP_RESOURCE:resource,MCP_ISSUER:issuer,MCP_CLIENT_ID:'editor',MCP_SUBJECT:'owner'},publicKey);
  assert.equal(auth.metadata.resource,resource);
  assert.match(auth.challenge(),/oauth-protected-resource\/mcp/);
  const sign=claims=>new SignJWT({iss:issuer,aud:resource,sub:'owner',scope:'storyboard:write jobs:read unknown',client_id:'editor',exp:Math.floor(Date.now()/1000)+60,...claims})
    .setProtectedHeader({alg:'ES256',typ:'at+jwt'}).setIssuedAt().sign(privateKey);
  assert.deepEqual(await auth.authorize('Bearer '+await sign({})),['storyboard:write','jobs:read']);
  for(const bad of [{aud:issuer},{iss:resource},{sub:'other'},{client_id:'other'},{exp:1}])
    assert.equal(await auth.authorize('Bearer '+await sign(bad)),null);
  assert.equal(await auth.authorize('Bearer malformed'),null);
});

// Run entirely in memory, exercising the real request router, SQLite, scheduler, signing and Dropbox SDK.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { randomUUID } from 'node:crypto';
import { Webhook } from 'standardwebhooks';
import { connector, callback } from './transport.mjs';
import { queue, sign } from './queue.mjs';
import { routes } from './http.mjs';

const origin='http://localhost:5183', base='http://127.0.0.1:5279';
const exported={source:'export',approved:true,trigger:'incoming',destination:'webhook',
  format:'webm',title:'Weekly handover',createdAt:123,durationSec:8,id:'clip'};
const body='{"event":"delivery.requested"}';
const receiver='https://events.example.test/private';
const unavailable=async()=>{throw Error('Unexpected external request');};
function setup(t, options={}) {
  const token=randomUUID();
  const db=new DatabaseSync(':memory:');
  t.after(()=>db.close());
  const conn=connector(db,{send:unavailable,receiver,...options});
  const jobs=queue(db,conn);
  const app=routes({origin,token,jobs,conn});
  const auth={origin,authorization:'Bearer '+token};
  const request=(path,method='GET',content,headers=auth)=>app.request(base+path,{method,headers,body:content});
  return {db,conn,jobs,request,auth};
}

test('only an authorized browser can map triggers, only signed requests can run them',async t=>{
  let online=false;
  const deliveries=[];
  const {jobs,db,conn,request,auth}=setup(t,{send:async(url,init)=>{
    assert.equal(url.href,receiver);
    assert.equal(init.redirect,'error');
    assert.ok(!init.headers.authorization);
    deliveries.push(init);
    return new Response('',{status:online?200:503});
  }});
  assert.equal((await request('/state','GET',undefined,{origin})).status,401);
  assert.equal((await request('/state','GET',undefined,{...auth,origin:'https://different.test'})).status,403);
  assert.equal((await request('/rules','POST',JSON.stringify({...exported,approved:false}))).status,400);
  assert.throws(()=>jobs.create({...exported,trigger:'once',first:null}),/future/);
  const response=await request('/rules','POST',JSON.stringify(exported));
  assert.equal(response.status,201);
  const {id,incoming,outgoing}=await response.json();
  const post=(value,headers)=>request('/incoming/'+id,'POST',value,headers);
  const headers=sign(incoming,'evt-one',body);
  assert.equal((await post(body,headers)).status,404);
  assert.equal((await request('/rules/'+id,'POST')).status,200);
  assert.equal((await post(body,sign(outgoing,'wrong',body))).status,401);
  assert.equal((await post(body,sign(incoming,'old',body,new Date(0)))).status,401);
  const expanded=JSON.stringify({event:'delivery.requested',destination:'https://other.test'});
  assert.equal((await post(expanded,sign(incoming,'evt-two',expanded))).status,400);
  assert.equal((await post(body+' ',headers)).status,401);
  const run=await (await post(body,headers)).json();
  assert.equal(run.duplicate,false);
  assert.deepEqual(await (await post(body,headers)).json(),{...run,duplicate:true});
  const now=Date.now()+1;
  await jobs.tick(now);
  assert.equal(deliveries.length,1);
  const restored=queue(db,conn);
  await restored.tick(now+4999);
  assert.equal(deliveries.length,1);
  online=true;
  await restored.tick(now+5000);
  assert.equal(restored.list().runs[0].state,'done');
  assert.equal(restored.list().runs[0].attempts,2);
  assert.equal((await request('/runs/'+run.id,'POST')).status,200);
  await restored.tick(now+10000);
  assert.equal(deliveries.length,3);
  for (const delivery of deliveries) {
    assert.equal(delivery.headers['webhook-id'],run.id);
    const notice=new Webhook(outgoing).verify(delivery.body,delivery.headers);
    assert.deepEqual(notice,{event:'video.ready',id:'clip',title:exported.title,durationSec:8,mimeType:'video/webm',createdAt:123});
  }
  const state=await (await request('/state')).text();
  for (const value of [incoming,outgoing,auth.authorization,'/private']) assert.ok(!state.includes(value));
  assert.equal((await request('/rules/'+id,'DELETE')).status,200);
  assert.equal((await post(body,headers)).status,404);
  assert.equal(restored.list().runs.length,0);
});

test('Dropbox code exchange checks state and scope and uploads approved bytes, then revokes access',async t=>{
  const calls=[];
  const video=Buffer.from('verified-source');
  const grant=randomUUID();
  let allowed=false;
  const {request,auth,jobs,conn,db}=setup(t,{clientId:'studio',send:async(url,init)=>{
    const path=new URL(url);
    calls.push(path.pathname);
    if(path.pathname==='/oauth2/token') {
      if(path.searchParams.get('grant_type')==='authorization_code') {
        assert.ok(path.searchParams.get('code_verifier'));
        assert.equal(path.searchParams.get('redirect_uri'),callback);
        return Response.json({refresh_token:grant,scope:allowed?'files.content.write':'files.content.read'});
      }
      assert.equal(path.searchParams.get('refresh_token'),grant);
      return Response.json({access_token:randomUUID(),expires_in:14400});
    }
    if(path.pathname==='/2/files/upload') {
      assert.deepEqual(Buffer.from(init.body),video);
      const config=JSON.parse(new Headers(init.headers).get('dropbox-api-arg'));
      assert.match(config.path,/^\/OpenHeyGen-[\w-]+\.webm$/);
      return Response.json({size:video.length});
    }
    assert.equal(path.pathname,'/2/auth/token/revoke');
    return Response.json(null);
  }});
  for (const approve of [false,true]) {
    allowed=approve;
    const {url}=await (await request('/dropbox','POST')).json();
    const consent=new URL(url);
    assert.equal(consent.hostname,'dropbox.com');
    assert.equal(consent.searchParams.get('scope'),'files.content.write');
    assert.equal(consent.searchParams.get('code_challenge_method'),'S256');
    assert.equal(consent.searchParams.get('token_access_type'),'offline');
    const state=consent.searchParams.get('state');
    const complete=(value)=>request('/dropbox/callback?code=example&state='+value,'GET',undefined,{});
    assert.equal((await complete('different')).status,400);
    assert.equal((await complete(state)).status,approve?200:400);
    assert.equal((await complete(state)).status,400);
  }
  const config={...exported,trigger:'now',destination:'dropbox'};
  const encoded=Buffer.from(JSON.stringify(config)).toString('base64url');
  const sent=await request('/rules','POST',video,{...auth,'x-delivery':encoded});
  assert.equal(sent.status,201);
  const restored=queue(db,conn);
  await restored.tick();
  assert.equal(jobs.list().runs[0].state,'done');
  assert.ok(calls.includes('/2/files/upload'));
  assert.ok(!(await (await request('/state')).text()).includes(grant));
  assert.equal((await request('/dropbox','DELETE')).status,200);
  assert.equal(calls.at(-1),'/2/auth/token/revoke');
  assert.equal(conn.settings().connected,false);
  assert.equal(db.prepare('SELECT count(*) n FROM files').get().n,0);
  assert.throws(()=>jobs.create(config,video),/Connect/);
});

test('weekly runs survive a missed date, follow one project revision and stop a pending render',async t=>{
  const project=randomUUID(),external=randomUUID(),apiToken=randomUUID();
  const calls=[];
  const {jobs,db,conn}=setup(t,{apiToken,send:async(url,init)=>{
    const path=new URL(url);
    if(path.href===receiver) {
      calls.push('sent');
      assert.deepEqual(JSON.parse(init.body),{event:'video.ready',id:external,project,revision:2,mimeType:'video/mp4'});
      return new Response(null,{status:204});
    }
    assert.equal(path.origin,'http://127.0.0.1:5278');
    assert.equal(init.headers.authorization,'Bearer '+apiToken);
    calls.push(init.method ?? 'GET');
    if(path.pathname==='/v1/projects/'+project+'/render') {
      assert.ok(init.headers['Idempotency-Key']);
      assert.deepEqual(JSON.parse(init.body),{revision:2,format:'mp4'});
      return Response.json({id:external,status:'queued'});
    }
    assert.equal(path.pathname,'/v1/jobs/'+external);
    return Response.json({status:'done',progress:1});
  }});
  const first=Math.ceil(Date.now()/60000)*60000+60000;
  const week=7*86400000;
  const keys=jobs.create({source:'render',project,revision:2,format:'mp4',trigger:'weekly',first,destination:'webhook',approved:true});
  await jobs.tick(first);
  assert.equal(jobs.list().runs.length,0);
  jobs.enable(keys.id);
  await jobs.tick(first-1);
  assert.equal(jobs.list().runs.length,0);
  await jobs.tick(first+2*week);
  assert.equal(jobs.list().rules[0].due,first+3*week);
  const restored=queue(db,conn);
  await restored.tick(first+2*week+3000);
  assert.equal(restored.list().runs[0].state,'done');
  assert.deepEqual(calls,['POST','GET','sent']);
  await restored.tick(first+3*week);
  await restored.cancel(restored.list().runs[0].id);
  assert.equal(calls.at(-1),'DELETE');
  assert.equal(restored.list().runs[0].state,'cancelled');
});

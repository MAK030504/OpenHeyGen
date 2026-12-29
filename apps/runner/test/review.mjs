// Hono's request adapter exercises real routes, SQLite, captions and byte ranges
// without binding a port or starting the runner.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID, randomBytes } from 'node:crypto';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { createReview } from '../src/review/http.mjs';
import { observePlay, coverage, watched } from '../src/review/player/played.mjs';
import { adjacentByTime, sourceMarkers } from '../src/review/player/moments.mjs';

const origin = 'https://review.example', studio = 'https://studio.example';
const file = readFileSync(new URL('../../../docs/local-runs/postcard.mp4',import.meta.url));
const clip = {source:'sample',title:'Postcard',seconds:10,mime:'video/mp4',password:'',captions:'WEBVTT\n\n00:00.000 --> 00:03.000\nHi\n',
  embed:'https://host.example',download:true,comments:'moderated'};
function setup(t) {
  const directory = mkdtempSync(join(import.meta.dirname,'review-'));
  const token = randomBytes(32).toString('hex');
  let clock = Date.now(), service = createReview({origin,studio,token,directory,now:()=>clock}), cookie = '';
  t.after(()=>{ service.close(); rmSync(directory,{recursive:true,force:true}); });
  async function request(path,body,extra={},method=body ? 'POST':'GET') {
    const headers = {origin,...(cookie && {cookie}), ...(path.startsWith('/manage') && {origin:studio,authorization:'Bearer '+token}),
      ...(body && {'content-type':body===file ? clip.mime:'application/json'}),...extra};
    const response = await service.app.request(origin+path,{method,headers,body:body===file ? file : JSON.stringify(body)});
    if (response.headers.has('set-cookie')) cookie = response.headers.get('set-cookie').split(';')[0];
    return response;
  }
  async function make(change = {}) {
    const draft = await request('/manage',{...clip,...change});
    assert.equal(draft.status,201);
    const {id} = await draft.json();
    assert.equal((await request('/view/'+id)).status,404);
    assert.equal((await request('/manage/'+id,file,{},'PUT')).status,200);
    return id;
  }
  return {request,make,advance:n=>clock+=n,reopen:()=>{ service.close(); service=createReview({origin,studio,token,directory,now:()=>clock}); }};
}

test('publisher checks, guarded embed, password, byte-range requests, expiry, revocation and erasure',async t=>{
  const {request,make,advance} = setup(t);
  const preflight = await request('/manage',undefined,{'access-control-request-method':'PUT',
    'access-control-request-headers':'authorization,content-type',authorization:''},'OPTIONS');
  assert.equal(preflight.status,204);
  assert.equal(preflight.headers.get('access-control-allow-origin'),studio);
  assert.match(preflight.headers.get('access-control-allow-methods'),/PUT/);
  assert.equal((await request('/manage',undefined,{authorization:''})).status,401);
  assert.equal((await request('/manage',undefined,{origin:'https://other.example'})).status,403);
  assert.equal((await request('/manage',{...clip,embed:'https://host.example; frame-ancestors *'})).status,400);
  const password = randomUUID();
  const id = await make({password});
  const base = '/video/'+id+'/';
  const owner = '/manage/'+id;
  const listing = await (await request('/manage')).json();
  assert.equal(listing.links.length,1);
  assert.equal(listing.links[0].locked,1);
  assert.equal('secret' in listing.links[0],false);
  const embed = await request('/view/'+id+'?embed=1');
  assert.equal(embed.status,200);
  assert.match(embed.headers.get('content-security-policy'),/frame-ancestors https:\/\/host.example$/);
  assert.match(await embed.text(),/viewer\.mjs/);
  for (const name of ['viewer.mjs','viewer.css','moments.mjs','played.mjs','NOTICE.txt']) {
    assert.equal((await request('/player/'+name)).status,200);
  }
  for (const item of ['details','media','captions']) assert.equal((await request(base+item)).status,401);
  assert.equal((await request(base+'unlock',{password:'incorrect'})).status,401);
  assert.equal((await request(base+'unlock',{password})).status,200);
  assert.equal((await request(base+'details')).status,200);
  assert.equal(await (await request(base+'captions')).text(),clip.captions);
  const part = await request(base+'media',undefined,{range:'bytes=20-89'});
  assert.equal(part.status,206);
  assert.deepEqual(Buffer.from(await part.arrayBuffer()),file.subarray(20,90));
  assert.equal((await request(owner+'/revoke',{})).status,200);
  for (const item of [base+'details',base+'media',base+'captions','/view/'+id+'?embed=1',base+'media?download='+randomUUID()])
    assert.equal((await request(item)).status,404);
  assert.equal((await request(owner,undefined,{},'DELETE')).status,200);
  assert.equal((await request(owner)).status,404);
  const other = await make({expires:Date.now()+60000,embed:null,download:false});
  assert.equal((await request('/view/'+other+'?embed=1')).status,403);
  assert.equal((await request('/video/'+other+'/media?download='+randomUUID())).status,403);
  advance(120000);
  assert.equal((await request('/video/'+other+'/media')).status,404);
});

test('moderation preserves original timestamps, hides threads, deletes them and deduplicates reactions',async t=>{
  const {make,request} = setup(t);
  const id = await make(), base = '/video/'+id+'/', panel = '/manage/'+id;
  const note = {id:randomUUID(),author:'Dee',text:'Check this scene',time:4.2};
  const feedback = async path => (await (await request(path)).json()).feedback;
  const visible = () => feedback(base+'details');
  const moderate = (item,status)=>request(panel+'/feedback/'+item.id,{status});
  assert.equal((await request(base+'feedback',note)).status,200);
  assert.equal((await visible()).length,0);
  assert.equal((await feedback(panel))[0].status,'pending');
  assert.equal((await moderate(note,'visible')).status,200);
  assert.equal((await visible())[0].time,note.time);
  const reaction = {...note,id:randomUUID(),text:'👍',reaction:true};
  const reply = {...note,id:randomUUID(),reply:note.id};
  for (const item of [reply,reaction,reaction]) {
    await request(base+'feedback',item);
    await moderate(item,'visible');
  }
  assert.equal((await visible()).length,3);
  await moderate(note,'hidden');
  assert.deepEqual((await visible()).map(r=>r.id),[reaction.id]);
  await moderate(note,'delete');
  assert.equal((await feedback(panel)).length,1);
  assert.equal((await request(base+'feedback',{...note,time:99})).status,400);
});

test('durable analytics count ranges, copies, downloads and replays once despite retries and reordering',async t=>{
  const {make,request,reopen} = setup(t);
  const id = await make(), base = '/video/'+id+'/';
  const event = {kind:'play',id:randomUUID(),visitor:randomUUID(),seq:2,seconds:5,
    intervals:[{start:0,end:2},{start:8,end:10},{start:9,end:10}]};
  const copy = {kind:'copy',id:randomUUID()};
  const download = base+'media?download='+randomUUID();
  for (let n=0;n<2;n++) {
    await request(base+'event',event);
    await request(base+'event',copy);
    const response = await request(download);
    assert.match(response.headers.get('content-disposition'),/attachment/);
    assert.deepEqual(Buffer.from(await response.arrayBuffer()),file);
  }
  await request(base+'event',{...event,seq:1,seconds:0,intervals:[]});
  await request(base+'event',{...event,id:randomUUID(),seconds:10,intervals:[{start:0,end:10}]});
  reopen();
  const {stats} = await (await request('/manage/'+id)).json();
  assert.deepEqual(stats,{plays:2,visitors:1,completed:1,downloads:1,copies:1,total:15,average:7.5,fraction:.7});
});

test('media events exclude forward seeks, count repeated playback, reset after end, and group close markers',()=>{
  const media = new EventTarget(), page = new EventTarget(), sent = [];
  const event = type => media.dispatchEvent(new Event(type));
  Object.assign(media,{currentTime:0,duration:10,played:{length:2,start:i=>[0,8][i],end:i=>[2,10][i]}});
  observePlay(media,d=>sent.push(d),page);
  event('playing'); media.currentTime=2; event('timeupdate');
  event('seeking'); media.currentTime=8; event('seeked');
  media.currentTime=10; event('ended');
  assert.equal(sent.at(-1).seconds,4);
  assert.equal(watched(coverage(sent.at(-1).intervals,10)),4);
  const previous = sent.at(-1).id;
  media.currentTime=0; event('playing');
  media.currentTime=1; page.dispatchEvent(new Event('pagehide'));
  assert.notEqual(sent.at(-1).id,previous);
  assert.equal(sent.at(-1).seconds,1);
  const items = [{time:4},{time:4.001},{time:8}];
  assert.equal(sourceMarkers(items,10,380).length,2);
  assert.equal(adjacentByTime(items,4,1).time,8);
});

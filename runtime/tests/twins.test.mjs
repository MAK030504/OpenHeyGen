import test from 'node:test'
import assert from 'node:assert/strict'
import { runTwins } from '../adapters/twins.mjs'

const env = {
  TAVUS_API_KEY: 'test-only', TWIN_BUCKET: 'private-twin-footage', AWS_REGION: 'eu-west-1',
  AWS_ACCESS_KEY_ID: 'test-fixture', AWS_SECRET_ACCESS_KEY: 'test-fixture',
}
const recording = {
  action: 'upload', confirmed: true, name: 'Performer', type: 'video/mp4', size: 45000,
  faceConsent: true, voiceConsent: true, reviewed: true, checksum: 'A'.repeat(43) + '=',
}
const face = { face_type:'user', face_id:'r01', face_name:'Performer', status:'completed', model_name:'phoenix-4.5', finetune_status:'training' }
const item = { video_id:'v01', video_name:'Twin · Performer', status:'ready', download_url:'https://files.example.org/item.mp4' }

test('fee and separate consent gates precede signing. No secret is disclosed', async () => {
  assert.deepEqual(await runTwins({action:'setup'},{}),{account:false,storage:false})
  for (const field of ['confirmed','faceConsent','voiceConsent','reviewed'])
    await assert.rejects(runTwins({...recording,[field]:false},env),/confirm/)
  await assert.rejects(runTwins({...recording,size:1e9},env),/128 MB/)
  await assert.rejects(runTwins({...recording,checksum:''},env),/128 MB/)
  const upload = await runTwins(recording,env)
  const url = new URL(upload.url)
  assert.equal(url.hostname,'private-twin-footage.s3.eu-west-1.amazonaws.com')
  assert.equal(url.searchParams.get('X-Amz-Expires'),'900')
  assert.equal(url.searchParams.get('X-Amz-SignedHeaders'),'host;if-none-match;x-amz-checksum-sha256')
  assert.equal(upload.headers['x-amz-checksum-sha256'],recording.checksum)
  assert.ok(!JSON.stringify(upload).includes(env.TAVUS_API_KEY))
  const create = { action:'train',ticket:upload.ticket,confirmed:true }
  await assert.rejects(runTwins(create,{...env,TAVUS_API_KEY:'different-session'}),/expired/)
  const result = await runTwins(create,env,async (path,init) => {
    if (path instanceof Request) {
      assert.equal(path.method,'HEAD')
      return new Response(null,{headers:{'content-length':'45000'}})
    }
    assert.equal(path,'https://tavusapi.com/v2/faces')
    assert.equal(init.method,'POST')
    const body=JSON.parse(init.body)
    const link = new URL(body.train_video_url)
    assert.equal(link.pathname,url.pathname)
    assert.equal(link.searchParams.get('X-Amz-Expires'),'90000')
    assert.deepEqual(body,{face_name:'Performer',model_name:'phoenix-4.5',train_video_url:link.href})
    return Response.json({face_id:'r01',status:'started'})
  })
  assert.equal(result.id,face.face_id)
  await assert.rejects(runTwins(create,env),/expired/)
})

test('status, failed review reason, resubmission with a fresh ticket and discard',async()=>{
  const get=async()=>Response.json({...face,status:'error',error_message:'Face hidden',training_progress:'12/100'})
  const result = await runTwins({action:'status',id:'r01'},env,get)
  assert.equal(result.reason,'Face hidden')
  assert.equal(result.progress,'12/100')
  const {ticket}=await runTwins(recording,env)
  assert.deepEqual(await runTwins({action:'discard',ticket},env,async req=>{
    assert.equal(req.method,'DELETE')
    return new Response(null,{status:204})
  }),{discarded:true})
  await assert.rejects(runTwins({action:'train',confirmed:true,ticket},env),/expired/)
})

test('only current user twins are offered, verified before every render and withdrawn at source',async()=>{
  let removed=false
  const calls=[]
  const server=async(path,init)=>{
    calls.push(init.method+' '+path)
    if(path.includes('/faces?')){
      assert.match(path,/face_type=user&verbose=true/)
      return Response.json({data:[face,{...face,face_type:'system'}],total_count:2})
    }
    if(path.endsWith('/faces/r01?verbose=true')) return removed ? new Response(null,{status:404}) : Response.json(face)
    if(path.endsWith('/videos')){
      assert.deepEqual(JSON.parse(init.body),{replica_id:'r01',script:'Hello',video_name:'Twin · Performer'})
      return Response.json(item)
    }
    assert.equal(path,'https://tavusapi.com/v2/faces/r01?hard=true')
    assert.equal(init.method,'DELETE')
    removed=true
    return new Response(null)
  }
  const list=await runTwins({action:'faces'},env,server)
  assert.equal(list.rows.length,1)
  assert.equal(list.rows[0].tuning,'training')
  const render={action:'generate',id:'r01',script:'Hello',permission:true,confirmed:true}
  await assert.rejects(runTwins({...render,permission:false},env,server),/permission/)
  await assert.rejects(runTwins({...render,id:'../id'},env,server),/Select/)
  assert.equal((await runTwins(render,env,server)).url,item.download_url)
  await assert.rejects(runTwins({action:'withdraw',id:'r01'},env,server),/Confirm/)
  await runTwins({action:'withdraw',id:'r01',confirmed:true},env,server)
  await assert.rejects(runTwins(render,{...env,TAVUS_API_KEY:'other-member'},server),/unavailable/)
  assert.equal(calls.filter(c=>c.startsWith('POST')).length,1)
})

test('video history has provider progress, safe downloads and explicit deletion',async()=>{
  const page=await runTwins({action:'videos'},env,async()=>Response.json({data:[item,{...item,download_url:'http://insecure'},{...item,video_name:'Unrelated'}],total_count:21}))
  assert.equal(page.more,true)
  assert.equal(page.rows.length,2)
  assert.equal(page.rows[1].url,undefined)
  assert.equal((await runTwins({action:'video',id:'v01'},env,async()=>Response.json(item))).url,item.download_url)
  await assert.rejects(runTwins({action:'remove-video',id:'v01'},env,async()=>Response.json(item)),/Confirm/)
  const response=await runTwins({action:'remove-video',id:'v01',confirmed:true},env,async(path,init)=>{
    if(init.method==='GET') return Response.json(item)
    assert.equal(path,'https://tavusapi.com/v2/videos/v01?hard=true')
    return new Response(null)
  })
  assert.equal(response.removed,'v01')
})

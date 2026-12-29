import test from 'node:test'
import assert from 'node:assert/strict'
import { runScore, origin } from '../adapters/score.mjs'
test('local score adapter constrains task parameters and result addresses', async () => {
  const input = { action: 'submit', prompt: 'test', lyrics: '', tempo: null, seconds: 30, original: true }
  const response = (data) => Response.json({ code: 200, data })
  const send = async (url, options) => {
    assert.equal(new URL(url).origin, origin)
    assert.equal(options.redirect, 'error')
    if (url.endsWith('/release_task')) {
      const body = JSON.parse(options.body)
      assert.equal(body.audio_duration, 30)
      assert.equal(body.audio_format, 'mp3')
      return response({ task_id: 'r' })
    }
    if (url.endsWith('/query_result'))
      return response([{ task_id: 'r', status: 1, result: '[{"file":"/v1/audio?path=x"}]' }])
    return new Response('fixture', { headers: { 'Content-Type': 'audio/mpeg' } })
  }
  await assert.rejects(runScore({ ...input, original: false }, {}, send), /rights/)
  assert.deepEqual(await runScore(input, {}, send), { requestId: 'r' })
  const poll = { action: 'status', requestId: 'r' }
  await assert.rejects(
    runScore(poll, {}, async () =>
      response([{ task_id: 'r', status: 1, result: '[{"file":"https://example.org"}]' }]),
    ),
    /Unexpected/,
  )
  assert.match((await runScore(poll, {}, send)).data, /^data:audio\/mpeg;base64,/)
})

test('music setup verifies Turbo and keeps authentication on the runner', async () => {
  const request = { action:'inspect' }
  const model = 'acestep-v15-turbo'
  const send = async (url, options) => {
    assert.equal(url, origin + '/v1/models')
    assert.equal(options.method,'GET')
    assert.equal(options.headers.Authorization,'Bearer test-only')
    return Response.json({code:200,data:{default_model:model}})
  }
  assert.deepEqual(await runScore(request,{ACESTEP_API_KEY:'test-only'},send), {model,cancellable:false})
  await assert.rejects(runScore(request,{},async ()=>new Response('',{status:401})), /valid key/)
  await assert.rejects(runScore(request,{},async ()=>Response.json({code:200,data:{}})), /Turbo/)
  await assert.rejects(runScore(request,{ACESTEP_PROJECT_ROOT:'/absent/studio-model'}), /Install ACE-Step/)
})

test('music queue reports only actual progress and checks task identity before decoding', async () => {
  const submit = {action:'submit',prompt:'Original airy instrumental',lyrics:'',tempo:80,seconds:60,original:true}
  const returned = data => async () => Response.json({code:200,data})
  const created = await runScore(submit,{},async (url,options)=>{
    assert.equal(url,origin+'/release_task')
    assert.deepEqual(JSON.parse(options.body),{
      prompt:submit.prompt, lyrics:'[Instrumental]',bpm:80,audio_duration:60,
      model:'acestep-v15-turbo',batch_size:1,audio_format:'mp3',
    })
    return Response.json({code:200,data:{task_id:'track',queue_position:2}})
  })
  assert.deepEqual(created,{requestId:'track',position:2})
  await assert.rejects(runScore(submit,{},returned({task_id:['bad']})), /valid task ID/)
  const task = {action:'status',requestId:'track'}
  const state = (status, data) => runScore(task,{},returned([{task_id:'track',status,result:JSON.stringify([data])}]))
  assert.deepEqual(await state(0,{stage:'queued',progress:0}),{status:'running',stage:'queued',fraction:0})
  assert.deepEqual(await state(0,{stage:'diffusion',progress:.38}),{status:'running',stage:'generating',fraction:.38})
  assert.deepEqual(await state(0,{stage:'private log',progress:1.2}),{status:'running',stage:'generating'})
  await assert.rejects(state(2,{}), /generation failed/)
  await assert.rejects(state(9,{}), /Unrecognized/)
  await assert.rejects(state(1,{file:'/v1/audio?path=ok&path=other'}), /Unexpected/)
  await assert.rejects(runScore(task,{},returned([{status:1,task_id:'other'}])), /generation failed/)
  await assert.rejects(runScore({...task,requestId:['track']},{}), /Invalid task/)
  await assert.rejects(runScore({...task,action:'cancel'},{}), /Invalid task/)
  await assert.rejects(runScore({...task,action:'cancel',requestId:'local-missing'},{}), /expired/)
})

test('direct worker accepts only structured stage updates', async ()=>{
  const {workerProgress} = await import('../adapters/score-process.mjs')
  assert.deepEqual(workerProgress('STUDIO:{"stage":"generating","fraction":0.45}'),{stage:'generating',fraction:.45})
  assert.deepEqual(workerProgress('STUDIO:{"stage":"loading","fraction":-1}'),{stage:'loading'})
  assert.equal(workerProgress('Model loaded'),undefined)
  assert.equal(workerProgress('STUDIO:{"stage":"other"}'),undefined)
  assert.equal(workerProgress('STUDIO:{'),undefined)
})

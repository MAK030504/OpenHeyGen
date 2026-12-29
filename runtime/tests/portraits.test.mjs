import test from 'node:test'
import assert from 'node:assert/strict'
import { runMedia } from '../adapters/media.mjs'

const clip = {
  action: 'submit', confirmed: true, rights: true,
  video: 'data:video/quicktime;base64,YQ==',
}
const actor = { target: 'the host', rights: true, image: 'data:image/jpeg;base64,Yg==' }
function recorder() {
  const jobs = []
  const client = { queue: { async submit(endpoint, {input}) {
    jobs.push({endpoint, input})
    return {request_id: 'ref'}
  }}}
  return { jobs, submit: fields => runMedia({...clip, ...fields}, client) }
}

test('face swap orders the references, retains QuickTime filenames and restricts the request to faces', async () => {
  const {submit, jobs} = recorder()
  const edit = {
    kind: 'recast', prompt: 'Keep the glasses.', facesOnly: true, keepAudio: false,
    people: [actor, {...actor, target:'the guest', image: 'data:image/png;base64,Yw=='}],
  }
  await assert.rejects(submit({...edit, rights:false}), /permission/)
  await assert.rejects(submit({...edit, people:[actor,{...actor,rights:false}]}), /permission/)
  await assert.rejects(submit({...edit, keepAudio:'true'}), /options/)
  assert.equal(jobs.length, 0)
  assert.deepEqual(await submit(edit), {requestId:'ref'})
  const [{endpoint, input}] = jobs
  assert.equal(endpoint, 'fal-ai/kling-video/o1/video-to-video/edit')
  assert.equal(input.video_url.name, 'clip.mov')
  assert.deepEqual(await Promise.all(input.image_urls.map(photo => photo.text())), ['b','c'])
  assert.match(input.prompt, /only the face of the host.*@Image1.*the guest.*@Image2.*Keep the glasses\./)
  assert.equal(input.keep_audio, false)
})

test('lip sync maps timing and quality without allowing unlisted models or silent upgrades', async () => {
  const {submit, jobs} = recorder()
  const edit = {kind:'lipsync', audio:'data:audio/wav;base64,YQ=='}
  await assert.rejects(submit({...edit, syncMode:'stretch'}), /length/)
  await assert.rejects(submit({...edit, lipModel:'other'}), /model/)
  await assert.rejects(submit({...edit, audio:'data:audio/wav;base64,'}), /recording/)
  await assert.rejects(submit({...edit, confirmed:false}), /charges/)
  assert.equal(jobs.length, 0)
  await submit(edit)
  await submit({...edit, lipModel:'lipsync-2-pro', syncMode:'bounce'})
  assert.equal(jobs[0].endpoint,'fal-ai/sync-lipsync/v2')
  assert.equal(jobs[0].input.audio_url.type, 'audio/wav')
  assert.equal(jobs[0].input.model,'lipsync-2')
  assert.equal(jobs[0].input.sync_mode,'cut_off')
  assert.equal(jobs[1].input.model,'lipsync-2-pro')
  assert.equal(jobs[1].input.sync_mode,'bounce')
  await submit({...edit, kind:'lipsyncPro', syncMode:'silence'})
  assert.equal(jobs[2].endpoint,'fal-ai/sync-lipsync/v2/pro')
  assert.equal(jobs[2].input.sync_mode,'silence')
  assert.equal('model' in jobs[2].input,false)
})

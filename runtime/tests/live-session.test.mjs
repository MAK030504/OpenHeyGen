import assert from 'node:assert/strict'
import test from 'node:test'
import { liveSession } from '../adapters/live-session.mjs'

const env = { SIMLI_API_KEY: 'not-a-real-credential' }
const request = { action: 'start', faceId: 'test-face', confirmed: true, rights: true }
test('live video checks account configuration and permission without opening a session', async () => {
  const unexpected = () => assert.fail('Unexpected request')
  assert.deepEqual(await liveSession({ action: 'configured' }, env, unexpected), { configured: true })
  assert.deepEqual(await liveSession({ action: 'configured' }, {}, unexpected), { configured: false })
  await assert.rejects(liveSession(request, {}, unexpected), /key/)
  for (const bad of [{ confirmed: false }, { rights: false }, { action: 'other' }, { faceId: '../' }])
    await assert.rejects(liveSession({ ...request, ...bad }, env, unexpected), /permission|face ID/)
})

test('live video sends only allowlisted fields and releases only session credentials', async () => {
  const calls = []
  const iceServers = [{ urls: 'stun:relay.invalid' }]
  const response = await liveSession({ ...request, maxSessionLength: 9e6, other: 1 }, env, async (url, options) => {
    calls.push([url, options.method, options.body])
    assert.equal(options.redirect, 'error')
    assert.equal(options.headers['x-simli-api-key'], env.SIMLI_API_KEY)
    return Response.json(url.endsWith('/ice') ? iceServers : { session_token: 'short-lived', debug: env })
  })
  assert.deepEqual(calls, [
    ['https://api.simli.ai/compose/ice', 'GET', undefined],
    ['https://api.simli.ai/compose/token', 'POST', JSON.stringify({
      faceId: request.faceId, maxSessionLength: 600, maxIdleTime: 180, audioInputFormat: 'pcm16',
    })],
  ])
  assert.deepEqual(response, { session_token: 'short-lived', iceServers })
  await assert.rejects(liveSession(request, env, async () => new Response(env.SIMLI_API_KEY, {status:401})),
    error => !error.message.includes(env.SIMLI_API_KEY) && /connection/.test(error.message))
})

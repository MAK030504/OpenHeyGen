// Tavus v2 Face and Video contracts: https://docs.tavus.io/openapi.yaml
// S3 signer from mhart/aws4fetch at f279a7ea80611b6f601617d7b3234054990165ae (MIT).
import { randomUUID } from 'node:crypto'
import { AwsClient } from './aws4fetch/main.mjs'

const pending = new Map()
const maxBytes = 128 * 1024 * 1024
const pageSize = 20

function id(value) {
  if (typeof value !== 'string' || !/^[a-zA-Z0-9_-]{1,100}$/.test(value)) throw Error('Select a saved twin or video.')
  return value
}

function storage(env) {
  const { TWIN_BUCKET: bucket, AWS_REGION: region, AWS_ACCESS_KEY_ID: accessKeyId, AWS_SECRET_ACCESS_KEY: secretAccessKey, AWS_SESSION_TOKEN: sessionToken } = env
  if (!bucket || !/^[a-z0-9][a-z0-9-]{1,61}[a-z0-9]$/.test(bucket) || !/^[a-z]{2}(-[a-z]+)+-\d+$/.test(region || '') ||
      !accessKeyId || !secretAccessKey) return null
  const client = new AwsClient({ service: 's3', region, accessKeyId, secretAccessKey, sessionToken, retries: 0 })
  const prefix = `https://${bucket}.s3.${region}.amazonaws.com/twin-training/`
  return { client, prefix }
}

function grant(input) {
  if (input.faceConsent !== true || input.voiceConsent !== true || input.reviewed !== true ||
      input.confirmed !== true || typeof input.name !== 'string' || !input.name.trim() || input.name.length > 80) {
    throw Error('Review the recording and confirm permission for face, voice and training costs.')
  }
}

function https(value) {
  if (typeof value !== 'string') return
  try {
    const u = new URL(value)
    if (u.protocol === 'https:' && !u.username && !u.password) return u.href
  } catch { /* No link is safer than exposing a malformed provider response. */ }
}

function clean(value) {
  return typeof value === 'string' ? value.replace(/https?:\/\/\S+/gi, '[link]').slice(0, 400) : ''
}

function face(item) {
  if (item.face_type !== 'user') throw Error('Check this personal twin in the connected account.')
  return {
    id: id(item.face_id), name: clean(item.face_name), status: clean(item.status),
    progress: clean(item.training_progress), tuning: clean(item.finetune_status),
    reason: clean(item.error_message), model: clean(item.model_name),
  }
}

function video(item) {
  return {
    id: id(item.video_id), name: clean(item.video_name), status: clean(item.status),
    progress: clean(item.status_details), reason: clean(item.error_details),
    url: item.status === 'ready' ? https(item.download_url) : undefined,
  }
}

export async function runTwins(input, env, request = fetch) {
  const { action } = input
  const bucket = storage(env)
  if (action === 'setup') return { account: !!env.TAVUS_API_KEY, storage: !!bucket }
  if (!env.TAVUS_API_KEY) throw Error('Connect your Tavus account in Advanced, then refresh.')
  const call = async (path, method = 'GET', body) => {
    const res = await request('https://tavusapi.com/v2/' + path, {
      method, redirect: 'error', signal: AbortSignal.timeout(45000),
      headers: { 'x-api-key': env.TAVUS_API_KEY, 'Content-Type': 'application/json' },
      ...(body && { body: JSON.stringify(body) }),
    })
    if (res.status === 401 || res.status === 403) throw Error('Check the account key and plan in Advanced.')
    if (res.status === 429) throw Error('The account is busy. Wait a minute, then refresh.')
    if (!res.ok) {
      if ([400,404].includes(res.status) && method === 'GET') throw Error('This item is unavailable to this account. Refresh the list.')
      const data = await res.json().catch(() => ({}))
      throw Error(clean(data.error) || 'The provider could not finish this request. Refresh before trying again.')
    }
    return method === 'DELETE' ? null : res.json()
  }
  // Always fetch the account's current grant, including before reuse in another tab or on another device.
  const current = async () => {
    const result = face(await call('faces/' + id(input.id) + '?verbose=true'))
    if (result.id !== input.id) throw Error('The selected twin changed. Refresh the list.')
    return result
  }
  if (action === 'faces' || action === 'videos') {
    const page = input.page ?? 0
    if (!Number.isSafeInteger(page) || page < 0 || page > 100000) throw Error('Choose an available page.')
    const query = action === 'faces' ? '&face_type=user&verbose=true' : ''
    const result = await call(`${action}?page=${page}&limit=${pageSize}${query}`)
    if (!Array.isArray(result.data)) throw Error('Could not read the account list. Try refreshing.')
    const rows = action === 'faces'
      ? result.data.filter(row => row.face_type === 'user').map(face)
      : result.data.filter(row => row.status !== 'deleted' && row.video_name?.startsWith('Twin · ')).map(video)
    return { rows, more: (page + 1) * pageSize < result.total_count }
  }
  if (action === 'status') return current()
  if (action === 'withdraw') {
    if (input.confirmed !== true) throw Error('Confirm permanent removal first.')
    await current()
    await call('faces/' + id(input.id) + '?hard=true', 'DELETE')
    return { removed: input.id }
  }
  if (action === 'generate') {
    if (input.confirmed !== true || input.permission !== true) throw Error('Confirm ongoing permission and the video charge.')
    if (typeof input.script !== 'string' || !input.script.trim() || input.script.length > 2000) throw Error('Write a script up to 2,000 characters.')
    const item = await current()
    if (item.status !== 'completed') throw Error('Training has not finished. Refresh before generating.')
    return video(await call('videos', 'POST', {
      replica_id: item.id, script: input.script.trim(), video_name: 'Twin · ' + item.name.slice(0, 80),
    }))
  }
  if (action === 'video' || action === 'remove-video') {
    const path = 'videos/' + id(input.id)
    const item = video(await call(path))
    if (item.id !== input.id || !item.name.startsWith('Twin · ')) throw Error('Choose a video made on the twins screen.')
    if (action === 'video') return item
    if (input.confirmed !== true) throw Error('Confirm permanent removal first.')
    await call(path + '?hard=true', 'DELETE')
    return { removed: item.id }
  }

  if (!bucket) throw Error('Set up a private recording bucket in Advanced, then refresh.')
  for (const [key, ticket] of pending) if (Date.now() >= ticket.expires) pending.delete(key)
  if (action === 'upload') {
    grant(input)
    if (!['video/mp4','video/webm'].includes(input.type) || !Number.isSafeInteger(input.size) ||
        input.size <= 0 || input.size > maxBytes || typeof input.checksum !== 'string' || !/^[\w+/]{43}=$/.test(input.checksum))
      throw Error('Choose a reviewed MP4 or WebM recording up to 128 MB.')
    // A short-lived upload can write only the reviewed bytes to one new key. The long-lived
    // download is minted later, for the provider only. Neither URL is saved in browser storage.
    const ticket = randomUUID()
    const url = bucket.prefix + ticket + (input.type === 'video/mp4' ? '.mp4' : '.webm')
    const headers = { 'x-amz-checksum-sha256': input.checksum, 'if-none-match': '*' }
    const upload = await bucket.client.sign(url + '?X-Amz-Expires=900', {
      method: 'PUT', headers, aws: { signQuery: true },
    })
    pending.set(ticket, { env, url, bytes: input.size, name: input.name.trim(), expires: Date.now() + 900_000 })
    return { ticket, url: upload.url, headers }
  }
  if (action !== 'train' && action !== 'discard') throw Error('Unknown twin request.')
  const ticket = pending.get(input.ticket)
  if (!ticket || ticket.env !== env || !ticket.url.startsWith(bucket.prefix)) throw Error('The upload expired. Check the account list before uploading again.')
  if (action === 'train' && input.confirmed !== true) throw Error('Confirm training costs first.')
  pending.delete(input.ticket)
  const method = action === 'train' ? 'HEAD' : 'DELETE'
  const result = await request(await bucket.client.sign(ticket.url, { method, redirect: 'error', signal: AbortSignal.timeout(15000) }))
  if (!result.ok) throw Error('Check recording storage and permissions in Advanced.')
  if (action === 'discard') return { discarded: true }
  if (Number(result.headers.get('content-length')) !== ticket.bytes) throw Error('The upload is incomplete. Review the file and upload again.')
  const link = await bucket.client.sign(ticket.url + '?X-Amz-Expires=90000', { aws: { signQuery: true } })
  const created = await call('faces', 'POST', {
    model_name: 'phoenix-4.5', face_name: ticket.name, train_video_url: link.url,
  })
  return { id: id(created.face_id), name: ticket.name, status: clean(created.status) }
}

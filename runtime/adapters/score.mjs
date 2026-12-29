// Adapter for a user-managed ACE-Step instance. No request can set an origin, path or remote source.
import { localScore, scoreBusy } from './score-process.mjs'

export const origin = 'http://127.0.0.1:8001'
const validId = id => typeof id==='string' && /^[a-zA-Z0-9_-]{1,120}$/.test(id)
const maxBytes = 20 * 1024 * 1024

/** The public GenerationParams limits include the style words appended by the form. */
export function scoreParameters(input) {
  const {prompt, lyrics, seconds, tempo, original} = input
  if (original !== true || typeof prompt !== 'string' || !prompt.trim() || typeof lyrics !== 'string')
    throw Error('Confirm rights and enter a description for an original track.')
  if (prompt.length >= 512 || lyrics.length >= 4096)
    throw Error('Use up to 511 characters for the description and style, and 4,095 for lyrics.')
  if (!Number.isInteger(seconds) || seconds < 10 || seconds > 300 ||
      (tempo !== null && (!Number.isInteger(tempo) || tempo < 60 || tempo > 180)))
    throw Error('Check length and tempo.')
  return {prompt:prompt.trim(), lyrics:lyrics.trim(), seconds, tempo}
}

export async function runScore(input, env, send = fetch) {
  const call = async (path, body) => {
    const response = await send(origin + path, {
      method: body ? 'POST' : 'GET',
      redirect: 'error',
      signal: AbortSignal.timeout(30000),
      headers: {
        'Content-Type': 'application/json',
        ...(env.ACESTEP_API_KEY && { Authorization: 'Bearer ' + env.ACESTEP_API_KEY }),
      },
      body: body && JSON.stringify(body),
    }).catch(() => {
      throw Error('Start your local music service and check again.')
    })
    if (response.status===401 || response.status===403)
      throw Error('The music service needs a valid key. See Advanced music setup.')
    if (!response.ok) throw Error('The music service returned HTTP ' + response.status + '. Restart it and try again.')
    return response
  }
  const json = async (path, body) => {
    const value = await (await call(path, body)).json()
    if (value.error || value.code !== 200) throw Error('Check the local ACE-Step API and its configuration.')
    return value.data
  }
  if (input.action === 'inspect') {
    if (env.ACESTEP_PROJECT_ROOT) return localScore(input,env)
    const data = await json('/v1/models')
    if (data?.default_model !== 'acestep-v15-turbo') throw Error('Choose the ACE-Step 1.5 Turbo model on this computer, then check again.')
    return { model:data.default_model, cancellable:false }
  }
  if (input.action === 'submit') {
    const { prompt, lyrics, seconds, tempo } = scoreParameters(input)
    if (env.ACESTEP_PROJECT_ROOT) return localScore({action:'submit', prompt, lyrics, seconds, tempo},env)
    const data = await json('/release_task', {
      model:'acestep-v15-turbo',
      prompt,
      lyrics: lyrics || '[Instrumental]',
      audio_format: 'mp3',
      audio_duration: seconds,
      batch_size: 1,
      ...(tempo && { bpm: tempo }),
    })
    if (!validId(data?.task_id) || data.task_id.startsWith('local-')) throw Error('ACE-Step returned no valid task ID.')
    return { requestId: data.task_id, ...(Number.isInteger(data.queue_position) && data.queue_position>0 && {position:data.queue_position}) }
  }
  if (!validId(input.requestId)) throw Error('Invalid task.')
  if (input.requestId.startsWith('local-')) return localScore(input,env)
  if (input.action !== 'status') throw Error('Invalid task.')
  const replies = await json('/query_result', { task_id_list: [input.requestId] })
  const entry = Array.isArray(replies) && replies[0]
  if (!entry || entry.task_id !== input.requestId || entry.status === 2)
    throw Error('ACE-Step generation failed. Inspect its terminal.')
  if (entry.status === 0) {
    // query_result_service returns this sentinel when both its cache and store lack the id.
    if (entry.result==='[]') throw Error('The service has no record of this request. Resume once more or forget it and start a new track.')
    let detail
    try { detail = JSON.parse(entry.result)[0] } catch { /* Queued responses may have no detail. */ }
    const fraction = detail?.progress
    return { status:'running', stage:detail?.stage==='queued'?'queued':'generating',
      ...(Number.isFinite(fraction) && fraction>=0 && fraction<=1 && {fraction}) }
  }
  if (entry.status !== 1) throw Error('Unrecognized music status. Check the local service before retrying.')
  let result
  try { result = JSON.parse(entry.result)?.[0] } catch { throw Error('Unexpected audio response.') }
  if (result?.dit_model && result.dit_model !== 'acestep-v15-turbo')
    throw Error('The music service used another model. Switch back to Turbo and create a new track.')
  if (typeof result?.file!=='string' || !result.file.startsWith('/v1/audio?path=')) throw Error('Unexpected audio response.')
  const file = new URL(result.file, origin)
  if (file.pathname!=='/v1/audio' || !file.searchParams.get('path') || [...file.searchParams.keys()].length!==1)
    throw Error('Unexpected audio response.')
  const media = await call(file.pathname + file.search)
  if (!/^audio\/(mpeg|mp3)\b/.test(media.headers.get('content-type') || ''))
    throw Error('Expected MP3 audio.')
  if (!media.body || Number(media.headers.get('content-length')) > maxBytes)
    throw Error('The track is missing or too long. Try a shorter length.')
  const chunks = []
  let size = 0
  for await (const chunk of media.body) {
    size += chunk.byteLength
    if (size > maxBytes) throw Error('The track is too large. Try a shorter length.')
    chunks.push(chunk)
  }
  if (!size) throw Error('No audio returned. Try collecting this track again.')
  return { data: 'data:audio/mpeg;base64,' + Buffer.concat(chunks,size).toString('base64') }
}
export default { id: 'score', contract: 'local-score/1', version: '1.1.0', run: runScore, busy: scoreBusy }

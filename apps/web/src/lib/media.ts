/** Only the session pairing token crosses this boundary. The provider key stays with the runner. */
import { DEFAULT_ORIGIN } from './device.ts'
import { ProviderError } from '@openheygen/contracts'
let origin = DEFAULT_ORIGIN
let token = ''
export function setPairing(value: string, host = DEFAULT_ORIGIN) {
  origin = host
  token = value.trim()
}
export const isPaired = () => !!token
export function askPairing() {
  if (!token) throw Error('Open AI Sources and connect this computer first.')
  return token
}

// Keep the pairing secret scoped to a single route on the connected runner.
export async function pairedRequest(path: string, body: object, signal?: AbortSignal): Promise<Response> {
  if (!/^\/[a-z0-9-]+$/.test(path)) throw Error('Unknown runner action.')
  const secret = askPairing()
  const timeout = AbortSignal.timeout(60_000)
  const response = await fetch(origin + path, {
    method: 'POST',
    cache: 'no-store',
    redirect: 'error',
    credentials: 'omit',
    headers: { Authorization: 'Bearer ' + secret, 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
    signal: signal ? AbortSignal.any([signal, timeout]) : timeout,
  })
  if (response.status === 401 && token === secret) setPairing('')
  return response
}

type Reply = { status?: string; requestId?: string; url?: string; error?: string }
export async function runMedia(
  task: string,
  input: Record<string, unknown>,
  signal?: AbortSignal,
  progress?: (text: string) => void,
): Promise<{ url: string }> {
  const secret = askPairing()
  const host = origin
  signal?.throwIfAborted()
  if (
    !window.confirm(
      'Send your prompt and selected files to fal for ' +
        task +
        '? Your fal account will be charged at the current model rate. Cancelling may still incur charges.',
    )
  )
    throw Error('Generation declined.')
  async function request(body: object, finishOnStop = false): Promise<Reply> {
    const timeout = AbortSignal.timeout(60000)
    const response = await fetch(host+'/media', {
      method: 'POST',
      cache: 'no-store',
      redirect: 'error',
      credentials: 'omit',
      headers: { Authorization: 'Bearer ' + secret, 'Content-Type': 'application/json' },
      body: JSON.stringify({ ...body, kind: task }),
      signal: signal && !finishOnStop ? AbortSignal.any([signal, timeout]) : timeout,
    })
    if (response.status === 401 && secret === token) setPairing('')
    const result: Reply = await response.json()
    if (!response.ok || result.error) throw Error(result.error || 'Runner error ' + response.status)
    return result
  }
  // A stop during the upload still needs the returned ticket. Never retry a
  // submission automatically or send its token to a newly paired computer.
  signal?.throwIfAborted()
  const { requestId } = await request({ ...input, action: 'submit', confirmed: true }, true).catch((error) => {
    if (signal?.aborted || error instanceof TypeError || error instanceof DOMException)
      throw new ProviderError('fal', 'unconfirmed', 'Check your fal queue before retrying. A charge may apply.')
    throw error
  })
  if (!requestId) throw new ProviderError('fal', 'unconfirmed', 'No job number returned. Check your fal queue before retrying. A charge may apply.')
  try {
    for (let count = 0; count < 600; count++) {
      signal?.throwIfAborted()
      const { status, url } = await request({ action: 'status', requestId })
      if (url && /^https:\/\//.test(url)) return { url }
      if (status !== 'IN_QUEUE' && status !== 'IN_PROGRESS')
        throw Error('No video returned. Check the provider queue.')
      progress?.(status === 'IN_QUEUE' ? 'Queued' : 'Rendering')
      await new Promise((resolve) => setTimeout(resolve, 2000))
    }
    throw Error('Still processing. Check your fal dashboard for ' + requestId + ' before trying again.')
  } catch (err) {
    if (signal?.aborted) {
      try { await request({ action: 'cancel', requestId }, true) }
      catch {
        throw new ProviderError('fal', 'unconfirmed', 'Open your fal queue to stop this job. A charge may apply.')
      }
      throw new ProviderError('fal', 'cancelled', 'Stop requested. Work already sent may still be charged.')
    }
    throw err
  }
}

export async function runScore(input: Record<string, unknown>, signal: AbortSignal, progress?: (message:string)=>void) {
  const secret = askPairing()
  const host = origin
  async function call(body: object) {
    if (secret !== token || host !== origin) throw Error('The connection changed. Reconnect the computer running the music job.')
    const response = await fetch(host+'/score', {
      method: 'POST',
      cache: 'no-store',
      redirect: 'error',
      credentials: 'omit',
      headers: { Authorization: 'Bearer ' + secret, 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
      signal: AbortSignal.any([signal, AbortSignal.timeout(45000)]),
    })
    if (response.status === 401 && token === secret) setPairing('')
    const result = await response.json()
    if (!response.ok || result.error) throw Error(result.error || 'Local score service failed.')
    return result
  }
  progress?.('Sending your description to the local music model…')
  const { requestId } = await call({ ...input, action: 'submit' })
  if (!requestId) throw Error('The local music model did not return a job number. Check the connection before retrying.')
  progress?.('Waiting for your music…')
  for (let i = 0; i < 600; i++) {
    signal.throwIfAborted()
    const result = await call({ action: 'status', requestId })
    if (result.data?.startsWith('data:audio/mpeg;base64,')) {
      return new Blob([Uint8Array.from(atob(result.data.split(',')[1]), (c) => c.charCodeAt(0))], {
        type: 'audio/mpeg',
      })
    }
    if (result.status !== 'running') throw Error('The music service returned no audio. Check the local service and try again.')
    await new Promise((resolve) => setTimeout(resolve, 2000))
  }
  throw Error('Still rendering. Check the ACE-Step terminal.')
}

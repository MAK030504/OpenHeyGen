/** Only the session pairing token crosses this boundary. The provider key stays with the runner. */
import { DEFAULT_ORIGIN } from './device.ts'
let origin = DEFAULT_ORIGIN
let token = ''
export function setPairing(value: string, host = DEFAULT_ORIGIN) {
  origin = host
  token = value.trim()
}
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
  signal?.throwIfAborted()
  if (
    !window.confirm(
      'Send your prompt and selected files to fal for ' +
        task +
        '? Your fal account will be charged at the current model rate. Cancelling may still incur charges.',
    )
  )
    throw Error('Generation declined.')
  async function request(body: object, cancel = false): Promise<Reply> {
    const timeout = AbortSignal.timeout(60000)
    const response = await fetch(origin+'/media', {
      method: 'POST',
      cache: 'no-store',
      redirect: 'error',
      credentials: 'omit',
      headers: { Authorization: 'Bearer ' + secret, 'Content-Type': 'application/json' },
      body: JSON.stringify({ ...body, kind: task }),
      signal: signal && !cancel ? AbortSignal.any([signal, timeout]) : timeout,
    })
    if (response.status === 401 && secret === token) setPairing('')
    const result: Reply = await response.json()
    if (!response.ok || result.error) throw Error(result.error || 'Runner error ' + response.status)
    return result
  }
  const { requestId } = await request({ ...input, action: 'submit', confirmed: true })
  if (!requestId) throw Error('No request ID returned.')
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
    if (signal?.aborted) await request({ action: 'cancel', requestId }, true).catch(() => {})
    throw err
  }
}

export async function runScore(input: Record<string, unknown>, signal: AbortSignal) {
  const secret = askPairing()
  async function call(body: object) {
    const response = await fetch(origin+'/score', {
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
  const { requestId } = await call({ ...input, action: 'submit' })
  for (let i = 0; i < 600; i++) {
    signal.throwIfAborted()
    const result = await call({ action: 'status', requestId })
    if (result.data?.startsWith('data:audio/mpeg;base64,')) {
      return new Blob([Uint8Array.from(atob(result.data.split(',')[1]), (c) => c.charCodeAt(0))], {
        type: 'audio/mpeg',
      })
    }
    await new Promise((resolve) => setTimeout(resolve, 2000))
  }
  throw Error('Still rendering. Check the ACE-Step terminal.')
}

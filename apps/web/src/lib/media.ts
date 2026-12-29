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
  beforeUpload?: () => Promise<void>,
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
  // The confirmation can stay open while another tab withdraws permission.
  signal?.throwIfAborted()
  await beforeUpload?.()
  signal?.throwIfAborted()
  // A stop during the upload still needs the returned ticket. Never retry a
  // submission automatically or send its token to a newly paired computer.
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

// Kept for callers using the original media entry point.
export { runScore } from './score.ts'

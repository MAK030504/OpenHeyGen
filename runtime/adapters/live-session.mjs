// Adapted from generateSimliSessionToken and generateIceServers, simliai/simli-client@102aa88.
// MIT, Copyright (c) 2024 AnasMations. Full notice in apps/web/public/simli-notice.txt.
// Only short-lived session credentials cross the paired connection.
export async function liveSession(request, env, call = fetch) {
  const key = env.SIMLI_API_KEY?.trim()
  if (request?.action === 'configured') return { configured: Boolean(key) }
  if (!key) throw Error('Add your Simli key to the local runner and restart it.')
  if (request?.action !== 'start' || request.confirmed !== true || request.rights !== true)
    throw Error('Confirm permission and session charges before connecting.')
  const { faceId } = request
  if (typeof faceId !== 'string' || !/^[a-z0-9_-]{1,128}$/i.test(faceId))
    throw Error('Check the face ID in your Simli library.')
  const signal = AbortSignal.timeout(20_000)
  const headers = { 'Content-Type': 'application/json', 'x-simli-api-key': key }
  async function read(path, data) {
    const response = await call('https://api.simli.ai/compose/' + path, {
      method: data ? 'POST' : 'GET', redirect: 'error', headers, signal,
      ...(data && { body: JSON.stringify(data) }),
    }).catch(() => null)
    if (!response?.ok) throw Error('Could not connect to Simli. Check your connection, face ID, key and available minutes.')
    return response.json().catch(() => { throw Error('Simli returned an unreadable response. Try connecting again.') })
  }
  const iceServers = await read('ice')
  if (!Array.isArray(iceServers) || !iceServers.length || !iceServers.every(server => server?.urls))
    throw Error('Simli did not provide connection details. Try again.')
  const { session_token } = await read('token', { faceId, maxSessionLength: 600, maxIdleTime: 180, audioInputFormat: 'pcm16' })
  if (typeof session_token !== 'string' || !session_token)
    throw Error('No live session was issued. Check your Simli account.')
  return { session_token, iceServers }
}

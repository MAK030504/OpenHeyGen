import { useEffect, useRef, useState } from 'react'
import { Button } from '@openheygen/ui-theme'
import { pairedRequest } from './media.ts'

type Metadata = Record<string, unknown>
type Job = {
  ticket: string
  state: 'uploading' | 'running' | 'failed' | 'completed' | 'cancelled'
  stage?: string
  meta?: Metadata
  size?: number
  type?: string
}
type Setup = {
  ready: boolean
  info: { name: string; size: string; memory: string; requirements: string }
  setup?: Job
}
type Options = {
  files?: Record<string, Blob>
  signal?: AbortSignal
  progress?: (text: string) => void
  onMeta?: (value: Metadata) => void
  ticket?: string
  accepted?: (ticket: string) => void
}
const chunk = 3 * 1024 * 1024
const limit = 512 * 1024 * 1024
const problem = (e: unknown) => e instanceof Error ? e.message : 'Reconnect this computer and try again.'

async function request<T = Job>(id: string, action: string, args: object, signal?: AbortSignal): Promise<T> {
  const response = await pairedRequest('/local-module', { id, action, ...args }, signal).catch((error: unknown) => {
    signal?.throwIfAborted()
    if (error instanceof TypeError) throw Error('Start the local runner, then reconnect this computer.')
    throw error
  })
  if (response.status === 404) throw Error('Update the local runner and reconnect this computer.')
  const value = await response.json()
  if (!response.ok || value.error) throw Error(value.error || 'The local runner could not complete this step.')
  return value as T
}

export function moduleStatus(id: string, signal?: AbortSignal) {
  return request<Setup>(id, 'inspect', {}, signal)
}

export async function cancelModule(id: string, ticket: string) {
  await request(id, 'cancel', { ticket })
}

function pause(signal: AbortSignal) {
  return new Promise<void>((resolve, reject) => {
    signal.throwIfAborted()
    const stop = () => { clearTimeout(timer); reject(signal.reason) }
    const timer = setTimeout(() => { signal.removeEventListener('abort', stop); resolve() }, 850)
    signal.addEventListener('abort', stop, { once: true })
  })
}

async function collect(id: string, ticket: string, options: Options, signal: AbortSignal) {
  let previous = ''
  for (;;) {
    signal.throwIfAborted()
    const job = await request(id, 'status', { ticket }, signal)
    if (job.state === 'completed') return job
    if (job.state !== 'running') throw Error('This job stopped. Check your files and start again.')
    if (job.stage) options.progress?.(job.stage)
    if (job.meta && JSON.stringify(job.meta) !== previous) {
      previous = JSON.stringify(job.meta)
      options.onMeta?.(job.meta)
    }
    await pause(signal)
  }
}

async function upload(id: string, ticket: string, options: Options, signal: AbortSignal) {
  const files = Object.entries(options.files ?? {})
  const total = files.reduce((n, [, file]) => n + file.size, 0)
  if (total > limit || files.length > 40) throw Error('Choose up to 40 files, at most 512 MB in total.')
  let sent = 0
  for (const [name, file] of files) {
    if (!file.size) throw Error('An input file is empty. Choose another recording or picture.')
    for (let offset = 0; offset < file.size; offset += chunk) {
      signal.throwIfAborted()
      const bytes = new Uint8Array(await file.slice(offset, offset + chunk).arrayBuffer())
      let raw = ''
      for (let i = 0; i < bytes.length; i += 32768) raw += String.fromCharCode(...bytes.subarray(i, i + 32768))
      const { received } = await request<{ received: number }>(id, 'upload', { ticket, name, offset, data: btoa(raw) }, signal)
      if (received !== offset + bytes.length) throw Error('An input file was interrupted. Choose it again.')
      sent += bytes.length
      options.progress?.('Sending files to your computer · ' + Math.floor(sent * 100 / total) + '%')
    }
  }
}

async function download(id: string, job: Job, options: Options, signal: AbortSignal) {
  if (!job.type || !job.size || job.size > limit) throw Error('The local result is empty or too large.')
  const parts: BlobPart[] = []
  let offset = 0
  while (offset < job.size) {
    const { data } = await request<{ data: string }>(id, 'download', { ticket: job.ticket, offset }, signal)
    const bytes = Uint8Array.from(atob(data), c => c.charCodeAt(0))
    offset += bytes.length
    if (!bytes.length || offset > job.size) throw Error('Media transfer failed. Collect the result again.')
    parts.push(bytes)
    options.progress?.('Receiving your result · ' + Math.floor(offset * 100 / job.size) + '%')
  }
  return new Blob(parts, { type: job.type })
}

export async function runModule(id: string, input: object, options: Options = {}): Promise<{ blob?: Blob; meta?: Metadata }> {
  const signal = options.signal ?? new AbortController().signal
  signal.throwIfAborted()
  let ticket = options.ticket
  let recoverable = Boolean(ticket)
  try {
    if (!ticket) {
      // Finish the handshake even if cancelled so the runner can delete its private directory.
      ticket = (await request(id, 'prepare', {})).ticket
      await upload(id, ticket, options, signal)
      signal.throwIfAborted()
      await request(id, 'submit', { ticket, input }, options.accepted ? undefined : signal)
      options.accepted?.(ticket)
      recoverable = Boolean(options.accepted)
    }
    const job = await collect(id, ticket, options, signal)
    const blob = job.size ? await download(id, job, options, signal) : undefined
    signal.throwIfAborted()
    return { blob, meta: job.meta }
  } finally {
    if (ticket && !recoverable) await cancelModule(id, ticket).catch(() => {})
  }
}

type SetupProps = { id: string; onReady?: (ready: boolean) => void; disabled?: boolean }

export function ModuleSetup({ id, ...props }: SetupProps) {
  return <SetupPanel key={id} id={id} {...props} />
}

function SetupPanel({ id, onReady, disabled }: SetupProps) {
  const [setup, setSetup] = useState<Setup>()
  const [status, setStatus] = useState('Checking this computer…')
  const [error, setError] = useState('')
  const [running, setRunning] = useState(false)
  const [attempt, retry] = useState(0)
  const task = useRef<AbortController | null>(null)
  const ready = setup?.ready === true && !running && !error
  const checked = Boolean(setup || error || running)
  const callback = useRef(onReady)
  callback.current = onReady
  useEffect(() => { if (checked) callback.current?.(ready) }, [checked, ready])

  async function refresh(install: boolean) {
    task.current?.abort()
    const control = new AbortController()
    const { signal } = control
    task.current = control
    setError('')
    setRunning(install)
    setStatus(install ? 'Starting setup…' : 'Checking this computer…')
    let ticket: string | undefined
    try {
      if (install) {
        ticket = (await request(id, 'install', {})).ticket
        setSetup(previous => previous && { ...previous, ready: false })
      }
      else {
        const info = await moduleStatus(id, signal)
        signal.throwIfAborted()
        setSetup(info)
        ticket = info.setup?.ticket
      }
      if (ticket) {
        signal.throwIfAborted()
        setRunning(true)
        await collect(id, ticket, { progress: setStatus }, signal)
        const info = await moduleStatus(id, signal)
        signal.throwIfAborted()
        setSetup(info)
      }
      setStatus('')
    } catch (e) {
      if (!signal.aborted) {
        setStatus('')
        setError(problem(e))
      }
    } finally {
      if (ticket && (!signal.aborted || signal.reason === 'stop')) {
        // Navigation detaches from setup. Reopening the tool rejoins it.
        await cancelModule(id, ticket).catch(() => {})
      }
      if (task.current === control) {
        setRunning(false)
        task.current = null
        if (signal.reason === 'stop') retry(value => value + 1)
      }
    }
  }
  useEffect(() => {
    void refresh(false)
    return () => { task.current?.abort(); task.current = null }
  }, [attempt])

  return <section className="card" aria-label="Local model setup">
    {setup && <>
      <strong>{setup.info.name}{ready ? ' · Ready' : ''}</strong>
      {!ready && <p className="small">{setup.info.size} {setup.info.memory}</p>}
      <details><summary>Advanced setup</summary><p className="small">{setup.info.requirements}</p>
        {ready && <Button type="button" disabled={disabled} onClick={() => void refresh(true)}>Reinstall on this computer</Button>}
      </details>
    </>}
    {status && <p role="status" className="small">{status}</p>}
    {error && <p role="alert">{error} <a href="#/settings?stage=image">Connect this computer</a></p>}
    {running ? <Button type="button" onClick={() => { setStatus('Stopping setup…'); task.current?.abort('stop') }}>Cancel setup</Button>
      : setup && !ready && !status ? <Button type="button" disabled={disabled} onClick={() => void refresh(true)}>Install on this computer</Button>
      : error ? <Button type="button" onClick={() => retry(value => value + 1)}>Check again</Button> : null}
  </section>
}

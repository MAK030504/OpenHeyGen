import { pairedRequest } from './media.ts'

export type ScoreTicket = { id:string; name:string; cancellable:boolean; module?:true }
type ScoreReply = {
  status?:string; requestId?:string; stage?:string; fraction?:number; position?:number;
  data?:string; error?:string; model?:string; cancellable?:boolean;
}
const PENDING = 'ov.score.pending.v1'
const validId = (id:unknown):id is string => typeof id==='string' && /^[a-zA-Z0-9_-]{1,120}$/.test(id)

export function readTicket(): ScoreTicket | undefined {
  try {
    const value = JSON.parse(localStorage.getItem(PENDING) || 'null')
    if (validId(value?.id) && typeof value.name==='string' && value.name.length<=90 && typeof value.cancellable==='boolean'
      && (value.module===undefined || value.module===true && value.cancellable))
      return {id:value.id,name:value.name,cancellable:value.cancellable,...(value.module && {module:true})}
  } catch { /* No stored job. */ }
}

export function rememberTicket(ticket: ScoreTicket) {
  localStorage.setItem(PENDING, JSON.stringify(ticket))
}

export function forgetTicket(ticket: ScoreTicket) {
  const saved = readTicket()
  if (saved?.id===ticket.id && saved.module===ticket.module) localStorage.removeItem(PENDING)
}

async function call(body:object, signal?:AbortSignal): Promise<ScoreReply> {
  const response = await pairedRequest('/score',body,signal).catch((error:unknown)=>{
    signal?.throwIfAborted()
    if (error instanceof TypeError || error instanceof Error && error.name==='TimeoutError')
      throw Error('The music service did not respond. Reconnect this computer and try again.')
    throw error
  })
  const result = await response.json() as ScoreReply
  if (!response.ok || result.error) throw Error(result.error || 'Reconnect this computer and try again.')
  return result
}

export async function inspectScore(signal:AbortSignal) {
  const result = await call({action:'inspect'},signal)
  if (result.model !== 'acestep-v15-turbo') throw Error('Check your local music installation.')
  return { model:result.model, cancellable:result.cancellable===true }
}

export async function stopScore(ticket:ScoreTicket, action: 'cancel'|'release') {
  if (ticket.module) {
    const {cancelModule} = await import('./local-module.tsx')
    return cancelModule('acestep',ticket.id)
  }
  if (ticket.cancellable) {
    const result = await call({ action, requestId:ticket.id })
    if (result.status !== (action==='cancel'?'cancelled':'released')) throw Error('The music job did not stop. Try again.')
  }
}

const phase = (value?:string) => {
  switch (value) {
    case 'loading': return 'Loading the music model'
    case 'preparing': return 'Preparing your description'
    case 'decoding': return 'Converting the result to audio'
    case 'queued': return 'Waiting in the music queue'
    case 'saving': return 'Preparing your MP3'
    default: return 'Creating music'
  }
}

function wait(signal:AbortSignal) {
  return new Promise<void>((resolve,reject)=>{
    signal.throwIfAborted()
    const stop = () => { clearTimeout(timer); reject(signal.reason) }
    const timer = setTimeout(()=>{signal.removeEventListener('abort',stop); resolve()},2000)
    signal.addEventListener('abort',stop,{once:true})
  })
}

type Options = {
  ticket?:ScoreTicket; name?:string; module?:boolean
  accepted?:(ticket:ScoreTicket)=>void
  progress?:(note:string,fraction?:number)=>void
}

/** An accepted job is collected by id. No recovery path submits a second job. */
export async function runScore(input:Record<string,unknown>, signal:AbortSignal, options:Options = {}) {
  signal.throwIfAborted()
  let ticket = options.ticket
  if (ticket && !validId(ticket.id)) throw Error('This request could not be restored.')
  if (ticket ? ticket.module : options.module) {
    const {runModule} = await import('./local-module.tsx')
    const {blob} = await runModule('acestep',input,{
      signal, ticket:ticket?.id, progress:options.progress,
      accepted:id=>{
        if (!validId(id)) throw Error('The studio did not return a valid music job number.')
        options.accepted?.({id,name:options.name ?? 'Original score',cancellable:true,module:true})
      },
    })
    signal.throwIfAborted()
    if (!blob?.size || blob.size>20*1024*1024 || blob.type!=='audio/mpeg')
      throw Error('The music model returned an invalid MP3. Try a shorter track.')
    return blob
  }
  if (!ticket) {
    options.progress?.('Sending your description')
    // If a tab changes mid-submit, keep the returned id for recovery.
    const result = await call({ ...input, action:'submit' })
    if (!validId(result.requestId)) throw Error('The music service did not return a job number. Check it before retrying.')
    ticket = { id:result.requestId, name:options.name ?? 'Original score', cancellable:result.cancellable===true }
    options.accepted?.(ticket)
    options.progress?.(result.position ? 'Position in queue · '+result.position : 'Waiting for the music model')
  }
  for (let i=0;i<1200;i++) {
    signal.throwIfAborted()
    const result = await call({ action:'status', requestId:ticket.id },signal)
    if (result.data?.startsWith('data:audio/mpeg;base64,')) {
      options.progress?.('Checking audio')
      if (result.data.length>28_000_000) throw Error('The track is too large. Try a shorter track.')
      const bytes = Uint8Array.from(atob(result.data.slice('data:audio/mpeg;base64,'.length)), c=>c.charCodeAt(0))
      if (!bytes.length) throw Error('No audio returned. Try collecting this track again.')
      return new Blob([bytes],{type:'audio/mpeg'})
    }
    if (result.status!=='running') throw Error('Unexpected music response. Check the local service.')
    const f = result.fraction
    options.progress?.(phase(result.stage), typeof f==='number' && f>=0 && f<=1 ? f : undefined)
    await wait(signal)
  }
  throw Error('The music job is still running. Resume later to collect the track.')
}

import { useEffect, useState } from 'react'
import { inspectScore, runScore, readTicket, forgetTicket, rememberTicket, stopScore, type ScoreTicket } from '../../lib/score.ts'
import { ModuleSetup } from '../../lib/local-module.tsx'
import { useApp } from '../../services.tsx'
import { checkAudio } from '../common/check-audio.ts'
import { messageOf, useTask } from '../common/use-task.ts'

type Input = { prompt:string; tempo:number|null; seconds:number; lyrics:string }

export function useScore() {
  const app = useApp()
  const task = useTask()
  const [ticket, setTicket] = useState(readTicket)
  const [ready,setReady] = useState<{cancellable:boolean}>()
  const [installed,setInstalled] = useState(false)
  const [problem,setProblem] = useState('')
  const [retry,check] = useState(0)
  const [saving,setSaving] = useState(false)
  const [stopping,setStopping] = useState(false)
  const runner = app.providers.find(p=>p.imageRunner && !p.imageRunner.keyVariable)
  const {token,origin} = app.credentialsFor(runner?.manifest.id ?? '')
  useEffect(()=>{
    setReady(undefined)
    setInstalled(false)
    setProblem('')
    if (!token) return
    const ctrl = new AbortController()
    void inspectScore(ctrl.signal).then(result=>{if (!ctrl.signal.aborted) setReady(result)})
      .catch(error=>{if (!ctrl.signal.aborted) setProblem(messageOf(error))})
    return ()=>ctrl.abort()
  }, [token,origin,retry])
  useEffect(()=>{
    const refresh = () => { if (!task.busy && !stopping) setTicket(readTicket()) }
    window.addEventListener('storage',refresh)
    return ()=>window.removeEventListener('storage',refresh)
  },[task.busy,stopping])

  const clear = (current:ScoreTicket) => {
    try { forgetTicket(current) } catch { app.toast('The browser could not remove the saved request.') }
    setTicket(undefined)
  }
  const start = (input?:Input) => task.run(async ({signal,onProgress})=>{
    if (!ticket) {
      if (!input || !token || !(ready || installed)) throw Error('Connect your music model first.')
      if (!input.prompt.trim() || input.prompt.length>=512 || input.lyrics.length>=4096)
        throw Error('Use up to 511 characters for the description and style, and 4,095 for lyrics.')
      const saved = readTicket()
      if (saved) {
        setTicket(saved)
        throw Error('A music job is already saved. Resume it first.')
      }
      if (!confirm('Create an original track on this computer? Confirm you have the rights to the description and any lyrics.')) return
    }
    let current = ticket
    const blob = await runScore({ ...input, original:true },signal,{
      ticket, module:!ready && installed, name:'Score · '+(input?.prompt.trim().slice(0,48) ?? ''),
      accepted:next=>{
        current = next
        setTicket(next)
        try { rememberTicket(next) } catch { app.toast('Keep this page open. The browser could not save the job number.') }
      },
      progress:(note,fraction)=>onProgress({phase:'running',note,fraction}),
    })
    signal.throwIfAborted()
    if (!current) throw Error('Check the music service for your result.')
    onProgress({phase:'downloading',note:'Checking the MP3'})
    await checkAudio(new File([blob],'score.mp3',{type:blob.type})).catch(()=>{
      throw Error('This MP3 could not be played. Resume to collect it again or forget the request and try a new track.')
    })
    signal.throwIfAborted()
    setSaving(true)
    try {
      onProgress({phase:'downloading',note:'Saving your music'})
      await app.store.addAsset({ kind:'audio', blob, name:current.name, creative:{kind:'music'},
        sound:{ kind:'music', rights:'Original ACE-Step 1.5 Turbo generation. Input rights confirmed by creator. Review before publishing.' } })
        .catch(()=>{throw Error('The browser could not save this track. Free some space and resume to collect it again.')})
      clear(current)
      void stopScore(current, 'release').catch(()=>{}) // A disconnected runner expires its copy.
      app.toast('Saved in Media and Studio music')
    } finally { setSaving(false) }
  })

  const stop = (current:ScoreTicket) => {
    task.cancel()
    if (!current.cancellable) return
    setStopping(true)
    void stopScore(current,'cancel')
      .then(()=>{ clear(current); app.toast('Music job cancelled') })
      .catch(error=>task.fail(messageOf(error)))
      .finally(()=>setStopping(false))
  }
  const busy = task.busy || stopping
  const fraction = task.progress?.fraction
  const available = !!token && (!!ready || installed)
  const panel = <>
    {token && !ready && problem && !ticket && <ModuleSetup id="acestep" onReady={setInstalled} disabled={busy} />}
    <p className="small muted">
      {app.checking || token && !ready && !problem ? 'Checking your music model…'
        : !token ? <>Connect this computer to make original music. <a href="#/settings?stage=image">Open AI sources</a></>
        : ticket ? ticket.cancellable ? 'Keep the studio running. You can collect your track for one hour after it finishes.'
          : 'Stopping the wait leaves your request with the music service. Resume to collect your track.'
        : !available ? 'Install the music model here or connect your own copy in Advanced music setup.'
        : !ready || ready.cancellable ? 'Ready on this computer. You can stop generation or collect the result after a reload.'
        : 'Ready on this computer. The separate music service keeps generating if you stop waiting.'}
    </p>
    <details className="small muted" style={{overflowWrap:'anywhere'}}>
      <summary>Advanced music setup</summary>
      <p>Use the <a href="https://github.com/ACE-Music/ACE-Step-1.5/blob/2e59c9d00d62c86ddb3d3b779203a20663f001f7/docs/en/INSTALL.md" target="_blank" rel="noreferrer">ACE-Step 1.5 installation guide</a>,
        the <a href="https://huggingface.co/ACE-Music/Ace-Step1.5/tree/19671f406d603126926c1b7e2adc169acbcade22" target="_blank" rel="noreferrer">default MIT model pack</a> and FFmpeg with MP3 support.
        For cancellation, set <code>ACESTEP_PROJECT_ROOT</code> to the installed folder before launching the desktop studio.
        Set <code>ACESTEP_PYTHON</code> to the Python executable if you use a different environment.</p>
      <p>Alternatively, run the <a href="https://github.com/ACE-Music/ACE-Step-1.5/blob/2e59c9d00d62c86ddb3d3b779203a20663f001f7/docs/en/API.md" target="_blank" rel="noreferrer">local API</a> on port 8001 with Turbo.
        If authentication is enabled, set <code>ACESTEP_API_KEY</code> in the runner environment and restart the studio.</p>
      {problem && <p>{problem} <button type="button" className="cr-tool" disabled={busy} onClick={()=>check(n=>n+1)}>Check again</button></p>}
    </details>
    {busy && <p role="status">{stopping ? 'Stopping generation…' : task.progress?.note ?? 'Preparing music…'}
      {fraction!==undefined && <> · {Math.round(fraction*100)}% <progress max={1} value={fraction} aria-label="Music progress" /></>}</p>}
    {task.error && <p role="alert">{task.error}</p>}
    {ticket && <div className="cr-tools">
      <span className="small" style={{overflowWrap:'anywhere'}}>{ticket.name}</span>
      {!busy && <button className="cr-go" disabled={!token} onClick={()=>void start()}>Resume track</button>}
      {(busy || ticket.cancellable) && <button className="cr-tool" disabled={saving || stopping || !token} onClick={()=>stop(ticket)}>
        {ticket.cancellable ? 'Cancel generation' : 'Stop waiting'}
      </button>}
      {!busy && <button className="cr-tool" onClick={()=>{
        if (confirm('Forget this request? It may still be running, and you will lose the link to collect it.')) { clear(ticket); task.cancel() }
      }}>Forget request</button>}
    </div>}
  </>
  return { panel, start, busy, pending:!!ticket, ready:available }
}

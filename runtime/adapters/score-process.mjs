// Dedicated ACE-Step Python package job. Only the runner chooses the program,
// working directory and model. Closing the browser leaves the job recoverable.
import { spawn } from 'node:child_process'
import { randomUUID } from 'node:crypto'
import { createInterface } from 'node:readline'
import { constants } from 'node:fs'
import { access, mkdtemp, readFile, readdir, rm, stat } from 'node:fs/promises'
import { delimiter, dirname, join, resolve } from 'node:path'
import { tmpdir } from 'node:os'
import { fileURLToPath } from 'node:url'

export const script = fileURLToPath(new URL('score-worker.py', import.meta.url))
export const offline = {
  HF_HUB_OFFLINE:'1', TRANSFORMERS_OFFLINE:'1', HF_HUB_DISABLE_TELEMETRY:'1',
  GRADIO_ANALYTICS_ENABLED:'False', DO_NOT_TRACK:'1', PYTORCH_ENABLE_MPS_FALLBACK:'1',
}
const model = 'acestep-v15-turbo'
const jobs = new Map()
const failed = 'Music creation stopped. Check the local installation and free memory, then try again.'
const missing = 'Install ACE-Step 1.5 with all default model files, then check again.'
let active = false
export const scoreBusy = () => active

// ACE-Step uses the ffmpeg executable on PATH for MP3 export.
export async function requireEncoder(path) {
  for (const directory of (path || '').split(delimiter).filter(Boolean)) {
    try {
      await access(join(directory, process.platform === 'win32' ? 'ffmpeg.exe' : 'ffmpeg'), constants.X_OK)
      return
    } catch { /* Keep looking in PATH. */ }
  }
  throw Error('Install FFmpeg with MP3 support, restart the desktop studio, then check again.')
}

async function prepare(env) {
  const cwd = resolve(env.ACESTEP_PROJECT_ROOT)
  const python = resolve(env.ACESTEP_PYTHON || join(cwd, '.venv', process.platform === 'win32' ? 'Scripts/python.exe' : 'bin/python'))
  const path = [dirname(python),env.PATH].filter(Boolean).join(delimiter)
  const weights = resolve(env.ACESTEP_CHECKPOINTS_DIR || join(cwd, 'checkpoints'))
  // Match ACE-Step's model_downloader._contains_model_weights before starting Python.
  const artifact = /^(?:model\.safetensors|pytorch_model\.bin|diffusion_pytorch_model\.(?:safetensors|bin))(?:\.index\.json)?$/
  const components = [model,'vae','Qwen3-Embedding-0.6B','acestep-5Hz-lm-1.7B']
  try {
    await access(python, constants.X_OK)
    await access(join(cwd,'acestep','inference.py'))
    await access(join(weights,model,'silence_latent.pt'))
    for (const name of components)
      if (!(await readdir(join(weights,name))).some(file=>artifact.test(file))) throw Error(missing)
  } catch { throw Error(missing) }
  await requireEncoder(path)
  return { cwd, python, weights, path }
}

export function workerProgress(line) {
  if (!line.startsWith('STUDIO:')) return
  let reply
  try { reply = JSON.parse(line.slice(7)) } catch { return }
  if (!['loading','preparing','generating','decoding','saving','missing'].includes(reply?.stage)) return
  const { stage, fraction } = reply
  return { stage, ...(Number.isFinite(fraction) && fraction>=0 && fraction<=1 && { fraction }) }
}

function remove(id, job) {
  clearTimeout(job.expiry)
  jobs.delete(id)
  return rm(job.directory, {force:true, recursive:true}).catch(()=>{})
}

async function start(input, env) {
  if (active) throw Error('Finish or cancel the current music job first.')
  // Hold the shared runner lock before any asynchronous file checks.
  active = true
  let directory
  try {
    const { cwd, python, weights, path } = await prepare(env)
    const id = 'local-' + randomUUID()
    directory = await mkdtemp(join(tmpdir(), 'studio-score-'))
    const group = process.platform !== 'win32'
    const child = spawn(python, [script, directory], {
      cwd, stdio:['pipe','pipe','ignore'], windowsHide:true, detached:group,
      env:{
        PATH:path, HOME:env.HOME, SystemRoot:env.SystemRoot, USERPROFILE:env.USERPROFILE,
        TEMP:directory, TMP:directory, TMPDIR:directory,
        ACESTEP_PROJECT_ROOT:cwd, ACESTEP_CHECKPOINTS_DIR:weights, ACESTEP_DEVICE:env.ACESTEP_DEVICE || 'auto',
        ...offline,
      },
    })
    const job = { directory, child, status:'running', progress:{stage:'loading'} }
    jobs.set(id,job)
    createInterface({input:child.stdout}).on('line', line=>{
      job.progress = workerProgress(line) || job.progress
    })
    let force
    const kill = signal => {
      if (!child.pid || child.exitCode!==null || child.signalCode!==null) return
      try {
        if (group) process.kill(-child.pid,signal)
        else child.kill(signal)
      } catch { /* Already stopped. */ }
    }
    const stop = () => {
      if (force) return
      kill('SIGTERM')
      force = setTimeout(()=>kill('SIGKILL'),5000)
    }
    job.stop = stop
    const timeout = setTimeout(stop, 45*60_000)
    process.once('exit',stop)
    // The desktop launcher traps these signals to close its servers. A child
    // with open pipes would otherwise keep the launcher running after quit.
    const signals = ['SIGINT','SIGTERM'].filter(event=>process.listenerCount(event)>0)
    for (const event of signals) process.once(event,stop)
    child.once('error',()=>{ job.status='failed' })
    job.closed = new Promise(resolve=>child.once('close',code=>{
      clearTimeout(force)
      clearTimeout(timeout)
      process.off('exit',stop)
      for (const event of signals) process.off(event,stop)
      active = false
      job.child = null
      job.stop = null
      if (job.cancelled) { resolve(remove(id,job)); return }
      job.status = code===0 && !force ? 'complete' : 'failed'
      job.expiry = setTimeout(()=>void remove(id,job),60*60_000)
      job.expiry.unref()
      resolve()
    }))
    const { prompt, lyrics, tempo, seconds } = input
    child.stdin.on('error',()=>{})
    child.stdin.end(JSON.stringify({ prompt, lyrics, tempo, seconds }))
    return { requestId:id, cancellable:true }
  } catch (error) {
    active = false
    if (directory) await rm(directory, {force:true,recursive:true}).catch(()=>{})
    throw directory || error.code ? Error(failed) : error
  }
}

export async function localScore(input, env) {
  if (input.action==='inspect') {
    await prepare(env)
    return { model, cancellable:true }
  }
  if (input.action==='submit') return start(input,env)
  const id = input.requestId
  const job = jobs.get(id)
  if (!job) throw Error('This track expired or the local studio restarted. Discard this request and start a new one.')
  if (input.action==='cancel' || input.action==='release') {
    if (job.child) {
      if (input.action==='release') throw Error('The track is still running.')
      job.cancelled = true
      job.stop()
      await job.closed
    } else await remove(id,job)
    return { status: input.action==='cancel' ? 'cancelled' : 'released' }
  }
  if (input.action!=='status') throw Error('Unknown music action.')
  if (job.cancelled) throw Error('Music generation was cancelled.')
  if (job.status==='failed' || job.progress.stage==='missing') throw Error(job.progress.stage==='missing' ? missing : failed)
  if (job.status==='running') return { status:job.status, ...job.progress }
  const file = join(job.directory,'score.mp3')
  const info = await stat(file).catch(()=>null)
  if (!info?.size || info.size > 20*1024*1024) throw Error('The track is missing or too long. Try a shorter length.')
  const data = await readFile(file,'base64').catch(()=>null)
  if (!data || job.cancelled) throw Error('This track is no longer available. Create a new one.')
  return { data:'data:audio/mpeg;base64,' + data }
}

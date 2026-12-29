// One private job directory per submission. Keep file chunks below the existing
// JSON limit and serialize inference with other jobs on this computer.
import { createHash, randomUUID } from 'node:crypto'
import { access, appendFile, mkdtemp, open, readFile, realpath, rm, stat, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join, sep } from 'node:path'
import { createContext, modulePaths, prepareEnvironment } from './module-environment.mjs'
export { modulePaths }

const adapters = new Map([
  ['dubbing', () => import('./adapters/dubbing.mjs')],
  ['lipsync', () => import('./adapters/lipsync.mjs')],
  ['portrait', () => import('./adapters/portrait.mjs')],
  ['chatterbox', () => import('./adapters/chatterbox.mjs')],
  ['livetalking', () => import('./adapters/livetalking.mjs')],
  ['acestep', () => import('./adapters/acestep.mjs')],
])
const chunk = 3 * 1024 * 1024
const limit = 512 * 1024 * 1024
const hour = 3600000

async function load(id,env) {
  const getAdapter = adapters.get(id)
  if (!getAdapter) throw Error('Choose a supported tool.')
  const url = new URL('./adapters/'+id+'.mjs',import.meta.url)
  const adapter = await getAdapter()
  const {dir,python} = modulePaths(id,env)
  const marker = join(dir,'installed')
  const revision = createHash('sha256').update(await readFile(url)).digest('hex')
  let ready = false
  try {
    await access(python)
    ready = await readFile(marker,'utf8') === revision
  } catch { /* New or interrupted setup. */ }
  return {adapter,marker,revision,ready}
}

async function resultOf(job,result) {
  const {file,type,meta} = result || {}
  if (!file && meta) return {meta}
  if (!file || !/^(?:audio|video|image|application)\/[\w.+-]+$/.test(type))
    throw Error('This job returned no media. Check the model setup and retry.')
  const path = await realpath(file)
  if (!path.startsWith(await realpath(job.work) + sep)) throw Error('Unexpected output location.')
  const output = await stat(path)
  if (!output.isFile() || output.size < 1 || output.size > limit)
    throw Error('The output is empty or larger than 512 MB. Try a shorter take.')
  job.file = path
  return {type,size:output.size,meta}
}

async function receive(job,{name,offset,data}) {
  if (job.state !== 'uploading' || job.writing || typeof name !== 'string' || !/^[a-zA-Z0-9][\w.-]{0,79}$/.test(name)
    || offset !== (job.sizes[name] || 0) || typeof data !== 'string' || data.length > chunk * 4/3)
    throw Error('This file could not be transferred. Select it again.')
  const bytes = Buffer.from(data,'base64')
  if (!bytes.length || bytes.length + job.bytes > limit || (!offset && Object.keys(job.files).length >= 40))
    throw Error('Choose up to 40 files with a combined size of at most 512 MB.')
  const path = join(job.work,name)
  job.writing = true
  try {
    await appendFile(path,bytes,{mode:0o600,flag:offset ? 'a' : 'wx'})
    job.sizes[name] = offset + bytes.length
    job.files[name] = path
    job.bytes += bytes.length
    return {received:job.sizes[name]}
  } finally { job.writing = false }
}

async function send(job,offset) {
  if (job.state !== 'completed' || !job.file || !Number.isSafeInteger(offset) || offset < 0 || offset >= job.result.size)
    throw Error('This result is no longer available. Please generate it again.')
  const file = await open(job.file,'r')
  try {
    const bytes = Buffer.allocUnsafe(Math.min(chunk,job.result.size-offset))
    const {bytesRead} = await file.read(bytes,0,bytes.length,offset)
    if (!bytesRead) throw Error('The result was interrupted. Try again.')
    return {data:bytes.subarray(0,bytesRead).toString('base64')}
  } finally { await file.close() }
}

export function localModules(env, locked) {
  const jobs = new Map()
  let active
  const remove = async job => {
    clearTimeout(job.expiry)
    jobs.delete(job.ticket)
    await rm(job.work,{force:true,recursive:true}).catch(()=>{})
  }
  const cancel = async job => {
    job.controller.abort()
    await job.task
    await remove(job)
    return {state:'cancelled'}
  }
  const touch = job => {
    clearTimeout(job.expiry)
    const retention = job.state === 'completed' || job.id === 'acestep' ? hour : 180000
    job.expiry = setTimeout(() => void cancel(job),retention)
    job.expiry.unref()
  }
  const status = job => ({
    ticket: job.ticket, state:job.state, stage:job.stage, error:job.error,
    ...(job.state === 'completed' ? job.result : {meta:job.meta}),
  })
  async function create(id,installing) {
    if (jobs.size >= 32) throw Error('Too many pending results. Save or cancel a job first.')
    const work = await mkdtemp(join(tmpdir(),'openheygen-'))
    const job = {id,work,installing,ticket:randomUUID(),state:'uploading',controller:new AbortController(),
      files:Object.create(null),sizes:Object.create(null),bytes:0}
    jobs.set(job.ticket,job)
    touch(job)
    return job
  }
  function launch(job,source,input) {
    if (active || locked()) throw Error('Wait for the current job to finish or cancel it first.')
    if (job.writing || job.state !== 'uploading') throw Error('This job has already started or is still uploading.')
    const {adapter,marker,revision,ready} = source
    if (!ready && !job.installing) throw Error('Set up this tool on your computer first.')
    active = job
    job.state = 'running'
    const ctx = createContext(job.id,env,job,(text,meta) => {
      if (typeof text === 'string') job.stage = text.slice(0,400)
      if (meta !== undefined) job.meta = meta
    })
    job.task = (async () => {
      try {
        if (job.installing) {
          await rm(marker,{force:true})
          await prepareEnvironment(ctx,adapter.pythonVersion)
          await adapter.install(ctx)
          ctx.signal.throwIfAborted()
          await writeFile(marker,revision,{mode:0o600})
        } else {
          ctx.progress('Starting the model')
          job.result = await resultOf(job,await adapter.run(ctx,input))
        }
        ctx.signal.throwIfAborted()
        job.state = 'completed'
      } catch (error) {
        job.state = ctx.signal.aborted ? 'cancelled' : 'failed'
        job.error = ctx.signal.aborted ? 'Cancelled.' : error.code === 'ENOSPC' ? 'Free disk space, then try again.'
          : error.code && typeof error.code === 'string' ? 'Check the local installation and try again.'
          : error.message || 'Processing stopped. Check setup and try again.'
      } finally {
        // Do not keep voice or face samples alongside a collected result.
        if (job.state !== 'completed' || !job.file) await rm(job.work,{force:true,recursive:true}).catch(()=>{})
        else await Promise.all(Object.values(job.files).filter(file=>file!==job.file).map(file=>rm(file,{force:true}).catch(()=>{})))
        active = undefined
        touch(job)
      }
    })()
    return status(job)
  }
  async function request(body) {
    const {action,id,ticket,input} = body
    if (action === 'inspect' || action === 'install' || action === 'prepare') {
      const source = await load(id,env)
      if (action === 'inspect') {
        const setup = active?.id === id && active.installing ? status(active) : undefined
        return {info:source.adapter.info,ready:source.ready,setup}
      }
      if (action === 'prepare' && !source.ready) throw Error('Set up this tool first.')
      const job = await create(id,action === 'install')
      if (action === 'prepare') return status(job)
      try { return launch(job,source) } catch (error) { await remove(job); throw error }
    }
    const job = jobs.get(ticket)
    if (!job || job.id !== id) {
      if (action === 'cancel') return {state:'cancelled'}
      throw Error('This job has expired. Set up a new job to continue.')
    }
    touch(job)
    switch (action) {
      case 'upload': return receive(job,body)
      case 'submit': {
        const source = await load(id,env)
        job.controller.signal.throwIfAborted()
        return launch(job,source,input)
      }
      case 'status': return status(job)
      case 'download': return send(job,body.offset)
      case 'cancel': return cancel(job)
      default: throw Error('Choose a supported job action.')
    }
  }
  return { request, busy: () => Boolean(active), close: () => Promise.all([...jobs.values()].map(cancel)) }
}

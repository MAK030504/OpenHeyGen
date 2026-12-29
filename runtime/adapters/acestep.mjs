// Studio-managed installation. ACE-Step and its weights stay in a private runner environment.
// MIT notice in LICENSE-acestep.txt. The separate HTTP and manual paths use score.mjs.
import { cp, rm, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { scoreParameters } from './score.mjs'
import { offline, requireEncoder, script, workerProgress } from './score-process.mjs'

const source = fileURLToPath(new URL('../vendor/acestep/', import.meta.url))
const installer = fileURLToPath(new URL('acestep-install.py', import.meta.url))
export const info = {
  name:'ACE-Step 1.5 Turbo',
  size:'10.1 GB of model files plus Python packages',
  memory:'Use a Mac with 24 GB of shared memory or a graphics card with 12 GB or more for longer tracks.',
  requirements:'Python 3.11, FFmpeg with MP3 support and internet access for setup. Both the software and the model pack use the MIT license.',
}

export async function install(ctx) {
  await requireEncoder(ctx.env.PATH)
  ctx.progress('Preparing the music software')
  const cwd = join(ctx.dir,'source')
  await rm(cwd,{force:true,recursive:true})
  await cp(source,cwd,{recursive:true})
  ctx.signal.throwIfAborted()
  ctx.progress('Installing the music tools')
  await ctx.pip('uv==0.10.9')
  // Import the vendored source from cwd. Installing the project itself would
  // build the upstream web interface, which isn't included in this runner.
  await ctx.exec(ctx.python, ['-m','uv','sync','--python',ctx.python,'--frozen','--inexact','--no-dev','--no-install-project'], {
    cwd,
    env:{UV_PROJECT_ENVIRONMENT:ctx.env.VIRTUAL_ENV, UV_PYTHON_DOWNLOADS:'never'},
  })
  await ctx.exec(ctx.python, [installer, join(ctx.dir,'checkpoints')], {
    cwd,
    env:{HF_HUB_DISABLE_TELEMETRY:'1'},
    onLine:line=>{ if (line.startsWith('STUDIO:')) ctx.progress(line.slice(7)) },
  })
}

export async function run(ctx, input) {
  if (Object.keys(ctx.files).length) throw Error('Use a description and optional original lyrics only.')
  const request = scoreParameters(input)
  await requireEncoder(ctx.env.PATH)
  const cwd = join(ctx.dir,'source')
  await writeFile(join(ctx.work,'score.json'), JSON.stringify(request), {flag:'wx',mode:0o600})
  let status
  try {
    await ctx.exec(ctx.python, [script,ctx.work,'--job-file'], {
      cwd,
      env:{...offline, ACESTEP_PROJECT_ROOT:cwd, ACESTEP_CHECKPOINTS_DIR:join(ctx.dir,'checkpoints'),
        TEMP:ctx.work,TMP:ctx.work,TMPDIR:ctx.work},
      onLine:line=>{
        const next = workerProgress(line)
        if (!next) return
        status = next.stage
        if (status==='loading') ctx.progress('Loading the music model')
        if (status==='preparing') ctx.progress('Preparing your description')
        if (status==='generating') ctx.progress('Creating music')
        if (status==='decoding') ctx.progress('Converting the result to audio')
        if (status==='saving') ctx.progress('Preparing your MP3')
      },
    })
  } catch {
    ctx.signal.throwIfAborted()
    if (status==='missing') throw Error('Some music files are missing. Reinstall the music model.')
    throw Error('Music creation stopped. Check FFmpeg, close other apps and try a shorter track.')
  }
  return { file:join(ctx.work,'score.mp3'), type:'audio/mpeg' }
}

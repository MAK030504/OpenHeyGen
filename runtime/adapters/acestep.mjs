// Studio-managed installation. ACE-Step and its weights stay in a private runner environment.
// MIT notice in LICENSE-acestep.txt. The separate HTTP and manual paths use score.mjs.
import { writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { scoreParameters } from './score.mjs'
import { offline, requireEncoder, script, workerProgress } from './score-process.mjs'

const commit = '2e59c9d00d62c86ddb3d3b779203a20663f001f7'
const installer = fileURLToPath(new URL('acestep-install.py', import.meta.url))
export const info = {
  name:'ACE-Step 1.5 Turbo',
  size:'10.1 GB of model files plus Python packages',
  memory:'Use a Mac with 24 GB of shared memory or a graphics card with 12 GB or more for longer tracks.',
  requirements:'Python 3.11, Git and FFmpeg with MP3 support. Both the software and the model pack use the MIT license.',
}

export async function install(ctx) {
  await requireEncoder(ctx.env.PATH)
  ctx.progress('Getting the music software')
  const cwd = await ctx.checkout('ACE-Music/ACE-Step-1.5', commit, 'source')
  ctx.progress('Installing the music tools')
  await ctx.pip('uv==0.10.9')
  await ctx.exec(ctx.python, ['-m','uv','sync','--python',ctx.python,'--frozen','--inexact','--no-dev'], {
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
        if (status==='generating') ctx.progress('Creating music' +
          (next.fraction===undefined ? '' : ' · '+Math.round(next.fraction*100)+'%'))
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

import { readFile, stat, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'

export const info = {
  name: 'Dub with the original voices',
  size: '3.04 GB of models plus software. Allow 8 GB of free space on a Mac.',
  memory: '16 GB of memory recommended. Runs on the processor.',
  requirements: 'Python 3.11, Git, FFmpeg and ffprobe. Use clips up to ten minutes. Each speaker must agree to voice cloning.',
}

const worker = fileURLToPath(new URL('dubbing.py', import.meta.url))
const qwen = '022e286b98fbec7e1e916cb940cdf532cd9f488e'

async function start(ctx, stage) {
  let issue
  try {
    await ctx.exec(ctx.python, ['-I', '-B', '-u', worker, stage, ctx.dir], {
      cwd: ctx.work,
      env: {
        HF_HOME: join(ctx.dir, 'hf'), HF_HUB_DISABLE_TELEMETRY: '1',
        HF_HUB_OFFLINE: stage === 'install' ? '0' : '1',
        MASIS_DUB_HOME: ctx.dir, MASIS_DUB_CPU: '1',
        MASIS_DUB_QWEN3_MODEL: join(ctx.dir, 'voice'), OMP_NUM_THREADS: '4',
      },
      onLine(line) {
        if (line.startsWith('STAGE ')) ctx.progress(line.slice(6))
        if (line.startsWith('ISSUE ')) issue = line.slice(6)
      },
    })
  } catch (error) {
    ctx.signal.throwIfAborted()
    if (issue) throw Error(issue)
    throw error
  }
}

export async function install(ctx) {
  ctx.progress('Checking the local audio tools…')
  try {
    await ctx.exec('ffmpeg', ['-version'])
    await ctx.exec('ffprobe', ['-version'])
  } catch {
    ctx.signal.throwIfAborted()
    throw Error('Install FFmpeg with ffprobe, restart the local studio, then try again.')
  }
  ctx.progress('Getting the speech software…')
  await ctx.checkout('masis-ai/masis-dub', 'c344fc010af74e67926d1fb3bf396612f6925e9f', 'masis-dub',
    new URL('../vendor/masis-dub/source-files.txt', import.meta.url))
  await ctx.checkout('m-bain/whisperX', '46a4714dd56f39ff83c037dd63680abfcd287178', 'whisperx',
    new URL('../vendor/whisperx/source-files.txt', import.meta.url))
  await ctx.checkout('QwenLM/Qwen3-TTS', qwen, 'qwen3-tts')
  // Only the imports used by the pinned inference, transcription and alignment
  // modules. No upstream web servers, gated diarizers or alternate voice engines.
  await ctx.pip('torch==2.8.0', 'torchaudio==2.8.0', 'numpy==2.2.6', 'scipy==1.16.3',
    'faster-whisper==1.2.1', 'transformers==4.57.3', 'accelerate==1.12.0',
    'librosa==0.11.0', 'soundfile==0.13.1', 'sox==1.5.0', 'einops==0.8.1',
    'huggingface-hub==0.36.0', 'pandas==2.3.3', 'nltk==3.9.2')
  await start(ctx, 'install')
}

export async function run(ctx, input) {
  if (!['transcribe', 'speak'].includes(input?.action)) throw Error('Choose transcription or dubbing.')
  if (input.action === 'speak' && input.consent !== true) throw Error('Confirm permission from each speaker first.')
  if (!ctx.files['speech.f32'] || Object.keys(ctx.files).length !== 1)
    throw Error('Choose a video with a spoken soundtrack.')
  const { size } = await stat(ctx.files['speech.f32'])
  if (!size || size % 4 || size > 600 * 16000 * 4) throw Error('Use a clip with speech up to ten minutes long.')
  await writeFile(join(ctx.work, 'request.json'), JSON.stringify(input), { flag: 'wx', mode: 0o600 })
  await start(ctx, input.action)
  return input.action === 'transcribe'
    ? { meta: JSON.parse(await readFile(join(ctx.work, 'words.json'), 'utf8')) }
    : { file: join(ctx.work, 'takes.zip'), type: 'application/zip' }
}

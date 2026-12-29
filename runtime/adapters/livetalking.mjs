import { cp, rm, stat, writeFile } from 'node:fs/promises'
import { delimiter, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { installMuseModels } from './lipsync.mjs'

export const info = {
  name: 'Live photo · LiveTalking',
  size: '3.9 GB of models plus Python packages. Allow 12 GB of free space.',
  memory: '16 GB of memory recommended. Live playback needs fast graphics and may lag on slower computers.',
  requirements: 'Python 3.11, Git and Apple silicon or Nvidia graphics recommended. Check with HDTF before commercial use.',
}

const source = new URL('../vendor/livetalking/', import.meta.url)
const worker = fileURLToPath(new URL('./livetalking-worker.py', import.meta.url))
const muse = fileURLToPath(new URL('../vendor/musetalk/', import.meta.url))

function environment(dir) {
  return {
    PYTHONPATH:[join(dir,'LiveTalking'),muse].join(delimiter),
    PYTHONDONTWRITEBYTECODE:'1', PYTORCH_ENABLE_MPS_FALLBACK:'1', TORCH_FORCE_WEIGHTS_ONLY_LOAD:'1',
    LIVE_MODEL_HOME:dir, YUNET_MODEL:join(dir,'models','yunet','face_detection_yunet_2023mar.onnx'),
  }
}

export async function install(ctx) {
  const cwd = join(ctx.dir, 'LiveTalking')
  ctx.progress('Preparing the local video software…')
  // A cancelled installation may already have patched this copy.
  await rm(cwd, {recursive:true,force:true})
  await cp(source, cwd, {recursive:true})
  await ctx.exec('git', ['apply','--no-index','--whitespace=nowarn','local.patch'], {
    cwd, env:{GIT_CEILING_DIRECTORIES:ctx.dir},
  })
  await ctx.pip('torch==2.9.1','torchvision==0.24.1','numpy==1.26.4','diffusers==0.30.2',
    'transformers==4.39.2','huggingface_hub==0.30.2','accelerate==0.28.0','einops==0.8.1',
    'opencv-python-headless==4.10.0.84','aiortc==1.14.0','aiohttp==3.13.3',
    'soundfile==0.12.1','resampy==0.4.3','PyYAML==6.0.2')
  ctx.progress('Checking the local video software…')
  await ctx.exec(ctx.python, [worker,'--help'], {cwd:ctx.work, env:environment(ctx.dir)})
  await installMuseModels(ctx)
}

export async function run(ctx, input) {
  if (input?.rights !== true) throw Error('Confirm you have permission to animate this person.')
  if (!ctx.files.portrait || Object.keys(ctx.files).length !== 1 || (await stat(ctx.files.portrait)).size > 20 * 1024 ** 2)
    throw Error('Choose one portrait under 20 MB.')
  const sdp = input.offer
  if (typeof sdp !== 'string' || sdp.length > 64_000 || !sdp.startsWith('v=0') || !sdp.includes('m=video') ||
      !sdp.includes('m=audio') || !sdp.includes('m=application'))
    throw Error('The browser could not start live video. Update it and reconnect.')
  await writeFile(join(ctx.work,'offer.sdp'),sdp,{mode:0o600,flag:'wx'})
  ctx.progress('Loading the live presenter…')
  await ctx.exec(ctx.python, [
    worker,'--model','musetalk','--transport','webrtc','--tts','','--stun','','--config','','--batch_size','4',
  ], {
    cwd:ctx.work,
    env:environment(ctx.dir),
    onLine(line) {
      if (line.startsWith('STAGE ')) ctx.progress(line.slice(6))
      if (line.startsWith('ANSWER ')) ctx.progress('Connecting video…',{answer:JSON.parse(line.slice(7))})
      if (line.includes('NO_FACE') || line.includes('MULTIPLE_FACES') || line.includes('BAD_PORTRAIT'))
        throw Error('Choose a clear photo of one person facing the camera with their whole face visible.')
      if (/out of memory|MemoryError/i.test(line)) throw Error('The presenter ran out of memory. Close other apps or try the 3D avatar.')
      if (line.includes('paste_back_frame error')) throw Error('The face could not be animated. Try a different portrait.')
      if (line.startsWith('RENDER_FAILED')) throw Error('Video stopped rendering. Check graphics support or try the 3D avatar.')
    },
  })
  return {meta:{closed:true}}
}

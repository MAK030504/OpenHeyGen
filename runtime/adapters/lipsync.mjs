import { cp, mkdir, readFile, readdir, rename, rm, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'

export const info = {
  name: 'Lip sync · MuseTalk 1.5',
  size: '3.9 GB of models plus Python packages. Allow 6 GB for temporary files.',
  memory: '16 GB of memory recommended. Apple silicon and Nvidia graphics can speed up processing.',
  requirements: 'Python 3.11, Git, ffprobe and FFmpeg with libx264 and AAC. Check with HDTF before commercial use.',
}

const patch = fileURLToPath(new URL('../vendor/musetalk/inference.patch', import.meta.url))
const checkpoints = [
  ['TMElyralab/MuseTalk', 'b32b9e5e6dcb70f4c9206ca35d094a6e9eec5975', 'musetalkV15', {
    'musetalkV15/musetalk.json': '5b6923aee04d71692e0e9846c471e0a4ea07a4f686d39545e472bd4ba17e1b47',
    'musetalkV15/unet.pth': '7ebf6c98c181e20838e4c0054e96e944ac60d5d692cc01db42839fe11b787007',
  }],
  ['stabilityai/sd-vae-ft-mse', '31f26fdeee1355a5c34592e401dd41e45d25a493', 'sd-vae', {
    'config.json': '92d3dfb746fca211a2c9e019e285f8597412211728dce3c5bcf4eda0f2d62e7e',
    'diffusion_pytorch_model.safetensors': 'a1d993488569e928462932c8c38a0760b874d166399b14414135bd9c42df5815',
  }],
  ['openai/whisper-tiny', '169d4a4341b33bc18d8881c4b69c2e104e1cc0af', 'whisper', {
    'config.json': 'ffdccec4f3211f4c63310f2b7098f309fe70f3952cedc5e4d11e43f5b2379b98',
    'preprocessor_config.json': '9b5cd03a36fbb8a627c64d98a5b5b126ead95a77720723944487311f0110b666',
    'model.safetensors': '7ebd0e69e78190ffe1438491fa05cc1f5c1aa3a4c4db3bc1723adbb551ea2395',
  }],
  ['opencv/face_detection_yunet', '3cc26e7f1014a5ee5d74a42acee58bafc9d0a310', 'yunet', {
    'face_detection_yunet_2023mar.onnx': '8f2383e4dd3cfbb4553ea8718107fc0423210dc964f9f4280604804ed2552fa4',
  }],
]

export function checkoutMuseTalk(ctx) {
  return ctx.checkout('TMElyralab/MuseTalk', '69963839c0cdb66f63a6530c98a329dc3015138b', 'inference',
    new URL('../vendor/musetalk/source-files.txt', import.meta.url))
}

export async function install(ctx) {
  ctx.progress('Checking video and audio tools')
  let h264 = false, aac = false
  await ctx.exec('ffmpeg', ['-hide_banner', '-encoders'], {
    onLine(line) {
      if (/\blibx264\b/.test(line)) h264 = true
      if (/\baac\b/.test(line)) aac = true
    },
  })
  if (!h264 || !aac) throw Error('Install FFmpeg with libx264 video and AAC audio support, then retry setup.')
  await ctx.exec('ffprobe', ['-version'])
  const code = await checkoutMuseTalk(ctx)
  await cp(new URL('./lipsync_faces.py', import.meta.url), join(code, 'lipsync_faces.py'))
  await ctx.exec('git', ['apply', '--no-index', '--whitespace=nowarn', patch], {
    cwd: code, env: { GIT_CEILING_DIRECTORIES: ctx.dir },
  })
  await ctx.pip('torch==2.6.0', 'torchvision==0.21.0', 'diffusers==0.30.2', 'accelerate==0.28.0',
    'numpy==1.26.4', 'transformers==4.39.2', 'huggingface_hub==0.30.2', 'opencv-python-headless==4.10.0.84',
    'soundfile==0.12.1', 'librosa==0.11.0', 'einops==0.8.1', 'omegaconf==2.3.0')
  ctx.progress('Checking the lip sync installation')
  await ctx.exec(ctx.python, ['-m', 'scripts.inference', '--help'], {
    cwd: code, env: { PYTHONPATH: code, HF_HUB_OFFLINE: '1' },
  })
  await installMuseModels(ctx)
}

export async function installMuseModels(ctx) {
  for (const [repo, revision, folder, files] of checkpoints) {
    ctx.progress('Preparing ' + repo.split('/')[1])
    for (const [path, sha] of Object.entries(files)) {
      await ctx.download('https://huggingface.co/' + repo + '/resolve/' + revision + '/' + path,
        join(ctx.dir, 'models', folder, path.split('/').at(-1)), sha)
    }
  }
}

// The upstream CLI runs inside this private folder. Only constant relative names enter its YAML.
export async function run(ctx, input) {
  if (input?.rights !== true) throw Error('Confirm permission to edit the face and voice in both files.')
  if (input.mode !== 'quick' && input.mode !== 'detail') throw Error('Choose a lip sync speed.')
  if (!ctx.files.video || !ctx.files.audio || Object.keys(ctx.files).length !== 2)
    throw Error('Choose a video and a new recording.')
  const fps = input.mode === 'quick' ? 15 : 25
  const cwd = join(ctx.work, 'render')
  const code = join(ctx.dir, 'inference')
  const models = join(ctx.dir, 'models')
  const frames = join(cwd, 'frames')
  await mkdir(frames, { recursive: true })
  const ffmpeg = (file, args) => ctx.exec('ffmpeg', ['-nostdin', '-v', 'error', '-xerror', '-protocol_whitelist', 'file',
    '-format_whitelist', 'mov,mp4,m4a,3gp,3g2,mj2,matroska,webm,wav,ogg,mp3,aac', '-i', file, ...args], { cwd })
  ctx.progress('Preparing video frames')
  const scale = 'min(1,min(1280/max(iw,ih),720/min(iw,ih)))'
  const filter = `fps=${fps},scale='trunc(iw*${scale}/2)*2':'trunc(ih*${scale}/2)*2',setsar=1`
  await ffmpeg(ctx.files.video, ['-map', '0:v:0', '-an', '-vf', filter, '-frames:v', String(30 * fps + 1),
    '-start_number', '0', 'frames/%08d.png']).catch(error => {
    ctx.signal.throwIfAborted()
    throw Error('Could not read the video. Choose a playable MP4, MOV or WebM and check the free disk space.', { cause: error })
  })
  const total = (await readdir(frames)).length
  if (total < fps || total > 30 * fps) throw Error('Choose a video between 1 and 30 seconds long.')
  ctx.progress('Fitting the recording to the clip')
  // The model floors audio duration to a frame count. A small guard covers resampling roundoff.
  await ffmpeg(ctx.files.audio, ['-map', '0:a:0', '-vn', '-af', 'apad', '-t', String(Math.min(30, total / fps + 0.002)),
    '-ac', '2', '-ar', '48000', 'speech.wav']).catch(error => {
    ctx.signal.throwIfAborted()
    throw Error('Could not read the recording. Choose an audio file or a dubbed video with sound.', { cause: error })
  })
  await writeFile(join(cwd, 'job.yaml'), 'clip:\n  video_path: frames\n  audio_path: speech.wav\n  result_name: result.mp4\n')
  ctx.progress('Loading the lip sync model')
  await ctx.exec(ctx.python, ['-m', 'scripts.inference', '--version', 'v15', '--inference_config', 'job.yaml',
    '--unet_config', join(models, 'musetalkV15', 'musetalk.json'), '--unet_model_path', join(models, 'musetalkV15', 'unet.pth'),
    '--vae_type', join(models, 'sd-vae'), '--whisper_dir', join(models, 'whisper'), '--fps', String(fps),
    '--batch_size', '2', '--extra_margin', '0'], {
    cwd,
    env: {
      PYTHONPATH: code,
      PYTORCH_ENABLE_MPS_FALLBACK: '1', TORCH_FORCE_WEIGHTS_ONLY_LOAD: '1',
      YUNET_MODEL: join(models, 'yunet', 'face_detection_yunet_2023mar.onnx'),
    },
    onLine(line) {
      if (line.startsWith('STAGE ')) ctx.progress(line.slice(6))
      if (line.includes('MULTIPLE_FACES')) throw Error('Several faces appeared. Choose a clip showing only the speaker.')
      if (line.includes('NO_FACE')) throw Error('No clear face found. Try a closer shot with the mouth visible.')
      if (/out of memory|MemoryError/i.test(line)) throw Error('Close other apps or choose a shorter clip, then try Quick lip sync.')
      if (line.includes('Audio and video frame counts differ')) throw Error('The recording could not be aligned. Try a WAV file and a constant frame rate video.')
      if (line.startsWith('Video generation command')) ctx.progress('Saving the video and recording')
    },
  })
  const file = join(cwd, 'results', 'v15', 'result.mp4')
  let sound = false, pictures = false
  await ctx.exec('ffprobe', ['-v', 'error', '-show_entries', 'stream=codec_type,nb_frames', '-of', 'csv=p=0', file], {
    onLine(line) {
      if (line.startsWith('audio,')) sound = true
      if (line === 'video,' + total) pictures = true
    },
  })
  if (!sound || !pictures) throw Error('The video was incomplete. Free some disk space and try again.')
  const { missed, review } = JSON.parse(await readFile(join(cwd, 'review.json'), 'utf8'))
  const output = join(ctx.work, 'sync.mp4')
  await rename(file, output)
  await rm(cwd, { recursive: true })
  return { file: output, type: 'video/mp4', meta: { fps, total, missed, review } }
}

// One portrait and one permitted recording. The model stays local after setup.
import { createHash } from 'node:crypto'
import { mkdir, readFile, rm, writeFile } from 'node:fs/promises'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

export const pythonVersion = '3.10'
export const info = {
  name: 'InfiniteTalk · talking photos',
  size: '31.94 GB of model files plus Python tools. Allow 50 GB of disk space.',
  memory: 'Plan for 64 GB of system memory and 24 GB of graphics memory at 480p. Higher resolution can use more.',
  requirements: 'Linux on an NVIDIA workstation, Python 3.10, CUDA 12.1 toolkit, a C++ compiler, Git and FFmpeg with H.264 and AAC.',
}
const vendor = fileURLToPath(new URL('../vendor/infinitetalk/', import.meta.url))
const cli = 'generate_infinitetalk.py'
const ffmpeg = ['-nostdin', '-v', 'error', '-y', '-protocol_whitelist', 'file']

// The Hub uses Git object IDs for small configuration files and SHA-256 for weights.
async function config(ctx, url, path, oid) {
  const res = await fetch(url, {signal: ctx.signal})
  if (!res.ok || !res.url.startsWith('https://')) throw Error('Could not get the model settings. Check your connection and retry setup.')
  const data = Buffer.from(await res.arrayBuffer())
  const id = createHash('sha1').update('blob ' + data.length + '\0').update(data).digest('hex')
  if (id !== oid) throw Error('The model settings failed verification. Retry setup.')
  await mkdir(dirname(path), {recursive: true})
  await writeFile(path, data, {mode: 0o600})
}

export async function install(ctx) {
  if (process.platform !== 'linux' || process.arch !== 'x64')
    throw Error('InfiniteTalk needs a Linux PC with an NVIDIA graphics card. Choose an illustrated avatar or connect your own animation service.')
  ctx.progress('Checking the graphics card and video tools')
  await ctx.exec('nvidia-smi', ['-L'])
  await ctx.exec('ffprobe', ['-version'])
  let video = false, audio = false
  await ctx.exec('ffmpeg', ['-hide_banner', '-encoders'], {onLine(line) {
    if (/\blibx264\b/.test(line)) video = true
    if (/\baac\b/.test(line)) audio = true
  }})
  if (!audio || !video) throw Error('Install FFmpeg with the libx264 and AAC encoders and retry setup.')
  const program = await ctx.checkout('MeiGen-AI/InfiniteTalk', '50aa0a94184315407a991ae804d9b58d6d311ba8',
    'infinitetalk', join(vendor, 'source-files.txt'))
  await ctx.exec('git', ['apply', '--no-index', '--whitespace=nowarn', join(vendor, 'single-gpu.patch')], {
    cwd: program, env: {GIT_CEILING_DIRECTORIES: ctx.dir},
  })

  ctx.progress('Installing the graphics tools')
  await ctx.pip('numpy==1.26.4', 'packaging==24.2', 'wheel==0.45.1', 'psutil==6.1.1', 'ninja==1.11.1.3',
    'setuptools==75.8.0', 'einops==0.8.1')
  await ctx.pip('torch==2.4.1', 'torchvision==0.19.1', 'torchaudio==2.4.1', 'xformers==0.0.28',
    '--index-url', 'https://download.pytorch.org/whl/cu121')
  let supported = false
  await ctx.exec(ctx.python, ['-c', 'import torch; print(torch.cuda.is_available() and torch.cuda.is_bf16_supported())'],
    {onLine(line) { if (line === 'True') supported = true }})
  if (!supported) throw Error('This graphics card needs NVIDIA drivers and support for bfloat16. Choose another animation source.')
  await ctx.exec(ctx.python, ['-m', 'pip', 'install', '--no-build-isolation', 'flash_attn==2.7.4.post1'],
    {env: {MAX_JOBS: '2'}}).catch(() => {
    ctx.signal.throwIfAborted()
    throw Error('Could not prepare FlashAttention. Check the CUDA 12.1 toolkit and C++ compiler, then retry setup.')
  })
  // Build the Python FFmpeg bridge without a bundled encoder. Use the system program above.
  await ctx.pip('--no-binary=imageio-ffmpeg', 'imageio-ffmpeg==0.6.0', 'imageio==2.37.0',
    'diffusers==0.33.1', 'transformers==4.51.3', 'tokenizers==0.21.1', 'accelerate==1.6.0',
    'huggingface-hub==0.30.2', 'sentencepiece==0.2.0', 'optimum-quanto==0.2.6',
    'opencv-python-headless==4.11.0.86', 'scikit-image==0.25.2', 'numpy==1.26.4',
    'easydict==1.13', 'ftfy==6.3.1', 'loguru==0.7.3', 'librosa==0.11.0',
    'pyloudnorm==0.1.1', 'soundfile==0.13.1', 'tqdm==4.67.1')
  ctx.progress('Checking the talking photo installation')
  await ctx.exec(ctx.python, [join(program, cli), '--help'], {env: {HF_HUB_OFFLINE: '1'}})
  const models = JSON.parse(await readFile(join(vendor, 'weights.json'), 'utf8'))
  for (const [folder, {repo, revision, files}] of Object.entries(models)) {
    for (const [name, digest] of Object.entries(files)) {
      ctx.progress('Preparing ' + repo.split('/')[1])
      const url = 'https://huggingface.co/' + repo + '/resolve/' + revision + '/' + name
      const target = join(ctx.dir, 'weights', folder, name)
      if (digest.length === 40 && name.endsWith('.json')) await config(ctx, url, target, digest)
      else await ctx.download(url, target, digest)
    }
  }
}

async function duration(ctx, file, stream) {
  let seconds
  await ctx.exec('ffprobe', ['-v', 'error', '-select_streams', stream, '-show_entries', 'stream=duration',
    '-of', 'default=noprint_wrappers=1:nokey=1', file], {onLine(line) { seconds = Number(line) }})
  if (!Number.isFinite(seconds) || seconds <= 0) throw Error('The clip length could not be read. Try another recording.')
  return seconds
}

async function animate(ctx, resolution, seconds) {
  const weights = join(ctx.dir, 'weights')
  const args = [
    join(ctx.dir, 'infinitetalk', cli),
    '--ckpt_dir', join(weights, 'wan'), '--wav2vec_dir', join(weights, 'wav2vec'),
    '--quant', 'fp8', '--quant_dir', join(weights, 'talk/quant_models/infinitetalk_single_fp8.safetensors'),
    '--input_json', 'scene.json', '--size', resolution === '720p' ? 'infinitetalk-720' : 'infinitetalk-480',
    '--sample_steps', '40', '--motion_frame', '9', '--num_persistent_param_in_dit', '0',
    '--mode', seconds <= 81 / 25 ? 'clip' : 'streaming', '--max_frame_num', '1000',
    '--audio_mode', 'localfile', '--save_file', 'animated',
  ]
  let issue, part = 1, previous = 0
  ctx.progress('Loading InfiniteTalk')
  try {
    await ctx.exec(ctx.python, args, {cwd: ctx.work, env: {IMAGEIO_FFMPEG_EXE: 'ffmpeg'}, onLine(line) {
      if (/out of memory|cudaErrorMemoryAllocation/i.test(line)) issue = 'Close other graphics apps, choose 480p and try a shorter scene.'
      else if (line.includes('Loading quantized T5')) ctx.progress('Loading movement directions')
      else if (line.includes('Loading Quantized MultiTalk')) ctx.progress('Loading the face animation model')
      else if (line.includes('No conversion needed.')) ctx.progress('Matching the face to the recording')
      else if (/Saving video/.test(line)) ctx.progress('Saving the moving portrait')
      else {
        const step = line.match(/\|\s*(\d+)\/(\d+)\s*\[/)
        if (!step) return
        if (Number(step[1]) < previous) part++
        previous = Number(step[1])
        ctx.progress('Animating part ' + part + ' · step ' + step[1] + ' of ' + step[2])
      }
    }})
  } catch {
    ctx.signal.throwIfAborted()
    throw Error(issue || 'InfiniteTalk stopped. Check the installation and try a shorter recording at 480p.')
  }
}

export async function run(ctx, input) {
  const {resolution, motionPrompt, durationSec, permitted} = input ?? {}
  if (permitted !== true || !ctx.files.photo || !ctx.files.audio || Object.keys(ctx.files).length !== 2)
    throw Error('Choose a photo and a recording approved for speech animation.')
  if (!['480p','720p'].includes(resolution) || typeof motionPrompt !== 'string' || motionPrompt.length > 500)
    throw Error('Choose 480p or 720p and describe the movement in up to 500 characters.')
  if (!Number.isFinite(durationSec) || durationSec <= 0 || durationSec > 40)
    throw Error('Choose a speech segment up to 40 seconds long.')

  const scratch = join(ctx.work, 'take')
  await mkdir(scratch, {mode: 0o700})
  const recording = join(scratch, 'recording.wav')
  ctx.progress('Preparing the portrait and recording')
  try {
    await ctx.exec('ffmpeg', [...ffmpeg, '-format_whitelist', 'png_pipe,jpeg_pipe,webp_pipe',
      '-i', ctx.files.photo, '-frames:v', '1', '-pix_fmt', 'rgb24', 'portrait.png'], {cwd: scratch})
    await ctx.exec('ffmpeg', [...ffmpeg, '-format_whitelist', 'wav,mp3,ogg,flac,aac,mov,mp4,m4a,3gp,3g2,mj2,matroska,webm,aiff',
      '-i', ctx.files.audio, '-vn', '-ar', '48000', '-t', '41', '-c:a', 'pcm_s16le', recording], {cwd: scratch})
  } catch {
    ctx.signal.throwIfAborted()
    throw Error('Could not read the portrait or recording. Try a PNG or JPEG and a WAV or MP3.')
  }
  const seconds = await duration(ctx, recording, 'a:0')
  if (Math.abs(seconds - durationSec) > 0.15 || seconds > 40.15)
    throw Error('The recording length changed during decoding. Try a WAV recording.')
  // The audio encoder requires more than 81 frames at 25 fps, even in clip mode.
  // Supply a little trailing silence to round up fractional frames. Keep the original audio for playback.
  await ctx.exec('ffmpeg', [...ffmpeg, '-i', recording, '-ac', '1', '-ar', '16000', '-af', 'apad=whole_dur=' + Math.max(3.5, durationSec + 0.08),
    'speech.wav'], {cwd: scratch})
  await writeFile(join(scratch, 'scene.json'), JSON.stringify({
    prompt: motionPrompt.trim() || 'One person speaks to the camera, with relaxed expressions and natural head movement.',
    cond_video: 'portrait.png', cond_audio: {person1: 'speech.wav'},
  }), {mode: 0o600})
  await animate({...ctx, work: scratch}, resolution, durationSec)
  const rendered = join(scratch, 'animated.mp4')
  ctx.progress('Checking timing and restoring the original voice')
  if (await duration(ctx, rendered, 'v:0') < durationSec - 0.05)
    throw Error('The animation ended before the recording. Try a shorter scene.')
  const file = join(ctx.work, 'portrait.mp4')
  await ctx.exec('ffmpeg', [...ffmpeg, '-i', rendered, '-i', recording, '-map', '0:v:0', '-map', '1:a:0',
    '-af', 'apad', '-t', String(durationSec), '-c:v', 'copy', '-c:a', 'aac', '-movflags', '+faststart', file], {cwd: scratch})
  const videoLength = await duration(ctx, file, 'v:0')
  const audioLength = await duration(ctx, file, 'a:0')
  if (videoLength < durationSec - 0.05 || Math.abs(audioLength - durationSec) > 0.05)
    throw Error('The saved take is missing part of the video or sound. Check free space and retry the scene.')
  await rm(scratch, {recursive: true, force: true})
  return {file, type: 'video/mp4'}
}

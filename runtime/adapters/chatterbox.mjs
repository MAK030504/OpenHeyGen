import { readFile, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

export const info = {
  name: 'Chatterbox · local voice cloning',
  size: '4.27 GB of voice models plus the speech tools',
  memory: 'Allow 12 GB of free memory, more for longer recordings.',
  requirements: 'Python 3.11, Git and internet for setup. Runs on the processor, Apple silicon or an NVIDIA graphics card.',
};
const source = new URL('../vendor/chatterbox/source-files.txt', import.meta.url);
const worker = fileURLToPath(new URL('./chatterbox-worker.py', import.meta.url));
const perth = 'https://github.com/resemble-ai/Perth/archive/ff1c8ac55a976971245cdd53c18d6131ca00d993.zip';

async function start(ctx, action) {
  const offline = action !== 'install';
  let problem;
  try {
    await ctx.exec(ctx.python, ['-u', worker, action, join(ctx.dir, 'weights')], {
      cwd: ctx.work,
      env: {
        ...ctx.env, HF_HUB_DISABLE_TELEMETRY: '1', HF_HUB_DISABLE_IMPLICIT_TOKEN: '1',
        HF_HUB_OFFLINE: offline ? '1' : '0', PYTORCH_ENABLE_MPS_FALLBACK: '1',
      },
      onLine(line) {
        if (line.startsWith('STEP ')) ctx.progress(line.slice(5));
        if (line.startsWith('ERROR ')) problem = line.slice(6);
      },
    });
  } catch (error) {
    ctx.signal.throwIfAborted();
    if (problem) throw Error(problem);
    throw error;
  }
}

export async function install(ctx) {
  ctx.progress('Preparing the local speech tools…');
  const build = await ctx.checkout('resemble-ai/chatterbox', 'cc812d31d4a9b05452a1b906b086f5417a4cbd4a', 'chatterbox', source);
  // Install upstream's inference dependencies only. Keep GPL pykakasi out and
  // replace the floating watermarker branch in the temporary build manifest.
  const manifest = join(build, 'pyproject.toml');
  const pkg = (await readFile(manifest, 'utf8'))
    .replace(/^\s*"(?:pykakasi|spacy-pkuseg|gradio)[^"]*",?$/gm, '')
    .replace('git+https://github.com/resemble-ai/Perth.git@master', perth)
    .replace('"s3tokenizer"', '"s3tokenizer==0.3.0"');
  await writeFile(manifest, pkg);
  try {
    await ctx.pip(build);
  } finally {
    await rm(build, { recursive: true, force: true });
  }
  await start(ctx, 'install');
}

export async function run(ctx, input) {
  if (input?.confirmedOwnVoice !== true || !ctx.files['voice.wav'])
    throw Error('Confirm that the voice sample is your own and you agree to its use.');
  const { action, text, language, expression, guidance } = input;
  if (action === 'speak') {
    if (typeof text !== 'string' || !text.trim() || text.length > 300)
      throw Error('Enter up to 300 characters to read aloud.');
    if (typeof language !== 'string' || !/^[a-z]{2}$/.test(language) || language === 'ja')
      throw Error('Choose a language available in local voices.');
    if (![expression, guidance].every(x => Number.isFinite(x) && x >= 0 && x <= 1))
      throw Error('Choose voice settings between 0 and 1.');
    // Never put the script on the command line.
    await writeFile(join(ctx.work, 'speech.json'), JSON.stringify({ text, language, expression, guidance }), { mode: 0o600 });
  } else if (action !== 'convert' || !ctx.files['source.wav'] || input.confirmedOwnRecording !== true) {
    throw Error('Choose your own recording and confirm that you agree to its conversion.');
  }
  try {
    await start(ctx, action);
  } finally {
    // A finished job can remain available for download. Retain only its audio.
    if (action === 'speak') await rm(join(ctx.work, 'speech.json'), { force: true });
  }
  return { file: join(ctx.work, 'result.wav'), type: 'audio/wav' };
}

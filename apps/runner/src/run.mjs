/** Runs one plugin. Knows nothing about jobs, queues or HTTP routes. */
import { spawn } from 'node:child_process';
import { createWriteStream } from 'node:fs';
import { open, readFile, rm, writeFile } from 'node:fs/promises';
import { request } from 'node:http';
import { delimiter, dirname, join, resolve } from 'node:path';
import { Transform } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import { RunnerError } from './errors.mjs';
import { identify } from './media.mjs';

const MAX_OUTPUT = 2 * 1024 ** 3;
/** What tools need to start. Anything else in the environment, such as API keys, is held back. */
const ENV = ['PATH', 'HOME', 'USER', 'LANG', 'LC_ALL', 'LD_LIBRARY_PATH', 'CUDA_VISIBLE_DEVICES', 'SystemRoot', 'PATHEXT', 'USERPROFILE', 'APPDATA', 'LOCALAPPDATA', 'ProgramData'];

/** One pass, so a value that itself contains "{output}" is left as plain text. */
function fill(template, values) {
  const filled = template.replace(/\{([A-Za-z]+)\}/g, (all, k) => Object.hasOwn(values, k) ? String(values[k]) : all);
  // A script that begins with "-" must not turn into an option of the program.
  return /^\{(text|prompt)\}/.test(template) && filled.startsWith('-') ? ` ${filled}` : filled;
}
export const buildArgs = (args, values) => args.map((a) => fill(a, values));

function fillBody(node, values) {
  if (typeof node === 'string') return node === '{speed}' ? values.speed : node.replace(/\{([A-Za-z]+)\}/g, (all, k) => Object.hasOwn(values, k) ? String(values[k]) : all);
  if (Array.isArray(node)) return node.map((n) => fillBody(n, values));
  if (node && typeof node === 'object') return Object.fromEntries(Object.entries(node).map(([k, v]) => [k, fillBody(v, values)]));
  return node;
}

/** Ends the program and any helpers it started. */
function kill(child, signal) {
  if (!child.pid) return;
  if (process.platform === 'win32') { spawn('taskkill', ['/pid', String(child.pid), '/T', '/F'], { stdio: 'ignore', windowsHide: true }).on('error', () => child.kill()); return; }
  try { process.kill(-child.pid, signal); } catch { /* already gone */ }
}

export function runCommand(run, values, { cwd, signal, capture = false, progress }) {
  signal.throwIfAborted();
  const command = run.command === 'node' ? process.execPath : /^\.\.?[\\/]/.test(run.command) ? resolve(values.pluginDir, run.command) : run.command;
  const env = Object.fromEntries([...ENV, ...(run.passEnv ?? [])].filter((k) => process.env[k] !== undefined).map((k) => [k, process.env[k]]));
  // Lets a plugin installed in a Python environment find its neighbours, such as ffmpeg.
  if (dirname(command) !== '.') env.PATH = `${dirname(command)}${delimiter}${env.PATH ?? ''}`;
  Object.assign(env, { TMPDIR: cwd, TEMP: cwd, TMP: cwd });
  return new Promise((done, fail) => {
    const child = spawn(command, buildArgs(run.args, values), {
      cwd, env, shell: false, windowsHide: true, detached: process.platform !== 'win32',
      stdio: ['ignore', capture ? 'pipe' : 'ignore', 'ignore', ...(run.progress ? ['ipc'] : [])],
    });
    // Only forward explicitly reported steps. Never expose stdout or stderr as progress.
    if (run.progress) child.on('message', note => {
      if (!signal.aborted && typeof note === 'string' && note.length <= 400 && !/[\x00-\x1f]/.test(note)) progress?.(note);
    });
    let printed = ''; let force;
    child.stdout?.setEncoding('utf8').on('data', (d) => { if (printed.length < 1_000_000) printed += d; });
    // Give the module time to stop its own Python and FFmpeg process groups.
    const stop = () => { kill(child, 'SIGTERM'); force = setTimeout(() => kill(child, 'SIGKILL'), run.progress ? 6000 : 3000); };
    signal.addEventListener('abort', stop, { once: true });
    const settle = (fn) => { clearTimeout(force); signal.removeEventListener('abort', stop); fn(); };
    child.on('error', () => settle(() => fail(new RunnerError(502, 'plugin-failed', `Could not start ${run.command}. Check that it is installed and that the path in plugin.json is right.`))));
    child.on('exit', () => kill(child, 'SIGKILL'));
    child.on('close', (code) => settle(() => {
      if (signal.aborted) return fail(signal.reason);
      // Only return a static manifest message. Child output can contain private inputs.
      if (code && Object.hasOwn(run.failureMessages ?? {}, code))
        return fail(new RunnerError(502, 'plugin-failed', run.failureMessages[code]));
      if (code !== 0) return fail(new RunnerError(502, 'plugin-failed', `The program stopped early (${code === null ? 'it was ended by the system' : `exit code ${code}`}). Run its command by hand in a terminal to see why.`));
      done(printed);
    }));
  });
}

/** Uses node:http because fetch gives up after five minutes without a reply, and models can be slower. */
async function runHttp(plugin, values, { signal, output }) {
  let body; let type = 'application/json';
  if (plugin.stage === 'voice') body = Buffer.from(JSON.stringify(fillBody(plugin.run.body, values)));
  else {
    const form = new FormData();
    for (const k of ['photo', 'audio']) form.set(k, new Blob([await readFile(values[k])]), values[k].split(/[\\/]/).at(-1));
    form.set('resolution', values.resolution); form.set('prompt', values.prompt);
    const packed = new Response(form);
    type = packed.headers.get('content-type'); body = Buffer.from(await packed.arrayBuffer());
  }
  const reply = await new Promise((done, fail) => {
    const req = request(plugin.run.url, { method: 'POST', signal, headers: { 'content-type': type, 'content-length': body.length } }, done);
    req.on('error', () => fail(signal.aborted ? signal.reason : new RunnerError(502, 'plugin-failed', `Nothing answered at ${new URL(plugin.run.url).origin}. Start ${plugin.name}, then try again.`)));
    req.end(body);
  });
  if (reply.statusCode !== 200) { reply.resume(); throw new RunnerError(502, 'plugin-failed', `${plugin.name} answered with error ${reply.statusCode}. Check its own window for the reason.`); }
  let size = 0;
  const cap = new Transform({ transform(chunk, _, next) { size += chunk.length; next(size > MAX_OUTPUT ? new RunnerError(502, 'plugin-failed', `${plugin.name} sent back too much data.`) : null, chunk); } });
  try { await pipeline(reply, cap, createWriteStream(output, { mode: 0o600 }), { signal }); }
  catch (e) { throw signal.aborted ? signal.reason : e instanceof RunnerError ? e : new RunnerError(502, 'plugin-failed', `${plugin.name} stopped replying part way through.`); }
}

/** Runs the plugin in dir and returns {path, mime} of what it made. */
export async function runPlugin(plugin, input, { dir, signal, progress }) {
  const kind = plugin.stage === 'voice' ? 'audio' : 'video';
  const output = join(dir, kind === 'audio' ? 'output.wav' : 'output.mp4');
  const values = { ...input, output, pluginDir: plugin.dir };
  if (plugin.run.type === 'http') await runHttp(plugin, values, { signal, output });
  else {
    if (input.text !== undefined) await writeFile(values.textFile = join(dir, 'text.txt'), input.text, { mode: 0o600 });
    if (plugin.requiresPermission) {
      const { permitted, durationSec, resolution, prompt: motionPrompt } = input;
      if (permitted !== true) throw new RunnerError(400, 'invalid-input', 'Confirm permission for the portrait and recording first.');
      await writeFile(values.animationFile = join(dir, 'animation.json'),
        JSON.stringify({ permitted, durationSec, resolution, motionPrompt }), { mode: 0o600 });
    }
    try { await runCommand(plugin.run, values, { cwd: dir, signal, progress }); }
    finally {
      if (plugin.requiresPermission) await Promise.all([input.photo, input.audio, values.animationFile]
        .filter(file => dirname(file) === dir).map(file => rm(file, { force: true })));
    }
  }
  const head = Buffer.alloc(16);
  try { const f = await open(output); try { await f.read(head, 0, 16, 0); } finally { await f.close(); } }
  catch { throw new RunnerError(502, 'plugin-failed', `${plugin.name} finished without making a file.`); }
  const found = identify(head, kind);
  if (!found) throw new RunnerError(502, 'plugin-failed', `${plugin.name} did not return ${kind} in a format this app can read.`);
  return { path: output, mime: found.mime };
}

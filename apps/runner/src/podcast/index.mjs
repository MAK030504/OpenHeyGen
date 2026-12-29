import { spawn } from 'node:child_process';
import { constants } from 'node:fs';
import { access, mkdir, mkdtemp, readdir, rm, writeFile } from 'node:fs/promises';
import { homedir } from 'node:os';
import { join, resolve } from 'node:path';
import { createInterface } from 'node:readline';
import { RunnerError } from '../errors.mjs';
import { runCommand } from '../run.mjs';

// Setup and generation share the existing single-model queue. No model,
// interpreter, source document or key is loaded when the runner starts.
const plugin = { stage: 'podcast', gpu: true, limits: { timeoutSec: 600 } };
const revision = '053b54a0917e-1';
const installer = resolve(import.meta.dirname, '../../../../vendor/podcastfy/runner.patch.py');
const adapter = join(import.meta.dirname, 'adapter.py');
const windows = process.platform === 'win32';
const executable = (env) => windows ? join(env, 'Scripts', 'python.exe') : join(env, 'bin', 'python');
const error = (message, status = 400) => new RunnerError(status, 'podcast', message);
const result = (dir) => ({ path: join(dir, 'result.json'), mime: 'application/json' });
const megabyte = 1024 * 1024;

// Planning allowances for the isolated Python environment and the text worker.
// They exclude the user's separate writer and its model.
const requirements = { diskMB: 32, memoryMB: 128, python: 'Python 3.11+' };

async function installed(root) {
  let entries;
  try { entries = await readdir(root, { withFileTypes: true }); }
  catch (e) { if (e.code === 'ENOENT') return null; throw e; }
  for (const entry of entries) {
    if (!entry.isDirectory() || !entry.name.startsWith('env-')) continue;
    const env = join(root, entry.name);
    try {
      await access(join(env, 'ready'));
      await access(executable(env), constants.X_OK);
      return executable(env);
    } catch { /* An interrupted installation has no ready marker. */ }
  }
  return null;
}

async function interpreter({ dir, signal }) {
  const candidates = windows ? ['python', 'py'] : ['python3', 'python3.14', 'python3.13', 'python3.12', 'python3.11', 'python'];
  for (const command of candidates) {
    try {
      const args = ['-I', '-B', '-c', 'import sys, venv; print(int(sys.version_info >= (3, 11)))'];
      const version = await runCommand({ command, args }, {}, { cwd: dir, signal, capture: true });
      if (version.trim() === '1') return command;
    } catch { signal.throwIfAborted(); }
  }
  throw error('Install Python 3.11 or newer with venv on the runner computer, restart the runner, then try setup again.', 409);
}

async function install(root, job, progress) {
  const { dir, signal } = job;
  progress('Checking the podcast installation…');
  if (!await installed(root)) {
    const command = await interpreter(job);
    let env;
    try {
      progress('Creating a private Python environment…');
      await mkdir(root, { recursive: true, mode: 0o700 });
      // Virtual environments contain absolute paths. Create in place and publish
      // only after the bundled generator and its notices have been installed.
      env = await mkdtemp(join(root, 'env-'));
      await runCommand({ command, args: ['-I', '-B', '-m', 'venv', '--without-pip', env] }, {}, { cwd: dir, signal });
      progress('Installing the bundled podcast writer…');
      await runCommand({ command: executable(env), args: ['-I', '-B', installer] }, {}, { cwd: dir, signal });
      signal.throwIfAborted();
      await writeFile(join(env, 'ready'), revision, { flag: 'wx', mode: 0o600 });
      signal.throwIfAborted();
    } catch {
      if (env) await rm(env, { recursive: true, force: true }).catch(() => {});
      signal.throwIfAborted();
      throw error('Podcast setup could not finish. Check free space, folder permissions and the bundled Podcastfy files, then try again.', 500);
    }
  }
  await writeFile(result(dir).path, JSON.stringify({ installed: true }), { mode: 0o600 });
  return result(dir);
}

function endpoint(raw, apiKey) {
  const invalid = () => error('Check the writer address in AI sources. Use HTTPS or a local HTTP address without a password, query or fragment.');
  if (typeof raw !== 'string' || raw.length > 2048 || !/^https?:\/\//i.test(raw) || /[\\?#\s]/.test(raw)) throw invalid();
  let url;
  try { url = new URL(raw); } catch { throw invalid(); }
  if (url.username || url.password || url.port === '0') throw invalid();
  const secure = url.protocol === 'https:';
  const local = ['127.0.0.1', 'localhost', '[::1]'].includes(url.hostname);
  if (!local && !secure) throw invalid();
  if (!local && !apiKey) throw error('Enter the key for this online writer in AI sources.');
  const host = !secure && url.hostname === 'localhost' ? '127.0.0.1' : url.hostname.replace(/^\[|\]$/g, '');
  const path = url.pathname.replace(/\/+$/, '') + '/chat/completions';
  return { host, secure, port: Number(url.port) || (secure ? 443 : 80), path };
}

async function settings(req, readBody) {
  if (!/^application\/json\b/i.test(req.headers['content-type'] ?? '')) throw error('Send the podcast settings as JSON.', 415);
  const raw = await readBody(req, megabyte);
  let body;
  try { body = JSON.parse(raw); } catch { throw error('The podcast settings could not be read.'); }
  const text = typeof body?.text === 'string' ? body.text.trim() : '';
  if (!text || text.length > 100_000) throw error('Enter a topic or source text up to 100,000 characters.');
  const { hostLanguage, guestLanguage, targetSeconds, apiKey = '', textModel } = body;
  if (![hostLanguage, guestLanguage].every((s) => typeof s === 'string' && /^[\p{L} ().'-]{1,64}$/u.test(s) && s.trim())) {
    throw error('Choose a language for each speaker.');
  }
  if (!Number.isInteger(targetSeconds) || targetSeconds < 30 || targetSeconds > 1200) throw error('Choose an episode length between 30 seconds and 20 minutes.');
  if (typeof textModel !== 'string' || !textModel.trim() || /[\x00-\x1f\x7f]/.test(textModel) || textModel.length > 256) {
    throw error('Choose a text model for your writer in AI sources.');
  }
  if (typeof apiKey !== 'string' || !/^[\x21-\x7e]{0,4096}$/.test(apiKey)) throw error('Check your writer key in AI sources.');
  return { endpoint: endpoint(body.baseUrl, apiKey), text, hostLanguage, guestLanguage, targetSeconds, textModel: textModel.trim(), apiKey };
}

const failures = {
  connection: 'Could not reach your writer. Check the address in AI sources and make sure the server is running.',
  key: 'The writer declined the request. Check the key and access to the selected model in AI sources.',
  balance: 'Your writer needs more credit. Check your account or choose a different writer.',
  model: 'Check the server address and text model in AI sources. This writer needs chat completions.',
  busy: 'Your writer has reached a usage limit. Wait and try again or choose another writer.',
  timeout: 'The writer took too long. Try a shorter source or a different writer.',
  request: 'The writer rejected this request. Try a shorter source or check the model in AI sources.',
  provider: 'The writer could not complete the request. Check the server address and try again.',
  dialogue: 'The writer did not return both speakers. Try again or choose a model that follows dialogue instructions.',
  size: 'This episode was too large. Shorten the source or reduce the episode length.',
  incomplete: 'The writer stopped before finishing. Try a shorter episode or reword the topic.',
};

function generate(python, input, { dir, signal }, progress) {
  signal.throwIfAborted();
  progress('Preparing the conversation…');
  return new Promise((done, fail) => {
    // Only our adapter runs here. The key never goes into argv, the environment,
    // a file or a progress message. Kill the worker to close even a stalled socket.
    const child = spawn(python, ['-I', '-B', '-X', 'utf8', adapter], {
      cwd: dir, env: windows ? { SystemRoot: process.env.SystemRoot } : {},
      windowsHide: true, stdio: ['pipe', 'pipe', 'ignore'],
    });
    const cancel = () => child.kill('SIGKILL');
    signal.addEventListener('abort', cancel, { once: true });
    let reason = 'Could not run the podcast writer. Check the runner’s Python installation and try again.';
    createInterface({ input: child.stdout }).on('line', (line) => {
      if (line === 'writing') progress('Writing the host and guest dialogue…');
      if (line === 'formatting') progress('Preparing speaker turns for review…');
      if (Object.hasOwn(failures, line)) reason = failures[line];
    });
    child.on('error', () => fail(error(reason, 500)));
    child.on('close', (code) => {
      signal.removeEventListener('abort', cancel);
      if (signal.aborted) fail(signal.reason);
      else if (code !== 0) fail(error(reason, 502));
      else done(result(dir));
    });
    child.stdin.on('error', () => { /* A failed or cancelled child closes the pipe. */ });
    child.stdin.end(JSON.stringify(input));
  });
}

export function podcastRoutes({ home = join(homedir(), '.openheygen'), jobs, json, readBody }) {
  const root = resolve(home, 'podcastfy', revision);
  const start = (res, work) => {
    if (jobs.isFull(plugin)) throw error('Too many jobs are waiting. Try again when one finishes.', 429);
    const id = jobs.start(plugin, (ctx) => work(ctx, (message) => { job.progress = message; }));
    const job = jobs.get(id);
    json(res, 202, { id });
  };
  return {
    'GET /v1/podcast': async (_req, res) => json(res, 200, { ...requirements, installed: Boolean(await installed(root)) }),
    'POST /v1/podcast/install': (_req, res) => start(res, (ctx, progress) => install(root, ctx, progress)),
    'POST /v1/podcast': async (req, res) => {
      const python = await installed(root);
      if (!python) throw error('Install the podcast writer on this computer first.', 409);
      const input = await settings(req, readBody);
      start(res, (ctx, progress) => generate(python, input, ctx, progress));
    },
  };
}

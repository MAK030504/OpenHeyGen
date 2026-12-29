// The legacy runner reuses the desktop install and adapter, including its timing checks.
import { readFile, rename } from 'node:fs/promises';
import { run } from '../../../../runtime/adapters/portrait.mjs';
import { localModules } from '../../../../runtime/local-modules.mjs';
import { createContext } from '../../../../runtime/module-environment.mjs';

const [action, photo, audio, inputFile, output] = process.argv.slice(2);
const controller = new AbortController();
const stop = () => controller.abort();
process.once('SIGTERM', stop);
process.once('SIGINT', stop);
process.once('disconnect', stop);

async function main() {
  const id = 'portrait';
  const modules = localModules(process.env, () => false);
  const setup = await modules.request({ id, action: 'inspect' });
  if (!setup.ready || process.platform !== 'linux' || process.arch !== 'x64') return 2;
  if (action === 'check') {
    process.stdout.write('ready\n');
    return 0;
  }
  if (action !== 'animate' || !photo || !audio || !inputFile || !output) return 3;
  const input = JSON.parse(await readFile(inputFile, 'utf8'));
  const job = { files: { photo, audio }, controller, work: process.cwd(), installing: false };
  const ctx = createContext(id, process.env, job, note => {
    if (process.connected) process.send(note);
  });
  try {
    const result = await run(ctx, input);
    controller.signal.throwIfAborted();
    await rename(result.file, output);
    return 0;
  } catch (error) {
    // Never log media paths, the direction text or raw child output.
    if (/recording length|ended before|saved take/.test(error.message)) return 5;
    if (/approved|characters|read the portrait|segment/.test(error.message)) return 3;
    return 4;
  }
}

process.exitCode = await main().catch(() => 2);
if (process.connected) process.disconnect();

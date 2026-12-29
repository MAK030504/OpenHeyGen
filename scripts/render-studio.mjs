import {fileURLToPath} from 'node:url';
import {chromium} from '@playwright/test';
import {runRender} from '../apps/runner/src/render.mjs';

const [input,destination,...rest]=process.argv.slice(2);
const root=fileURLToPath(new URL('../apps/web/dist/',import.meta.url));
const controller=new AbortController();
const stop=()=>controller.abort();
process.once('SIGINT',stop);
process.once('SIGTERM',stop);
try {
  if (!input || !destination || rest.length) throw Error('Usage: npm run render -- input.render.json output.mp4 | output.webm | --plan');
  const plan=await runRender({chromium,root,input,destination,signal:controller.signal,
    progress:n=>process.stderr.write('Rendering '+n+'%\r')});
  console.log(JSON.stringify(plan));
} catch (error) {
  console.error(controller.signal.aborted ? 'Render stopped.' : error.message);
  process.exitCode=1;
}

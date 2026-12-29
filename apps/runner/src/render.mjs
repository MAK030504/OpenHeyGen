/** A separate, local-only Studio renderer. The standard voice runner remains dependency free. */
import {constants} from 'node:fs';
import {copyFile,stat} from 'node:fs/promises';
import {dirname,extname,resolve} from 'node:path';
import {resolveStatic} from './static.mjs';

export async function validateRender(input, destination) {
  const mode=destination==='--plan' ? 'plan' : extname(destination).slice(1).toLowerCase();
  if (!['plan','mp4','webm'].includes(mode) || (mode==='plan' && destination!=='--plan'))
    throw Error('Choose an MP4 or WebM output file, or --plan.');
  const source=await stat(input).catch(()=>null);
  if (!source?.isFile() || source.size===0 || source.size>350*1024*1024)
    throw Error('Choose a readable Studio render file up to 350 MB.');
  if (mode!=='plan') {
    const directory=await stat(dirname(destination)).catch(()=>null);
    if (!directory?.isDirectory()) throw Error('Choose an existing output folder.');
    if (await stat(destination).catch(()=>null)) throw Error('The output already exists. Choose a new filename.');
  }
  return mode;
}

export async function runRender({chromium,root,input,destination,signal,progress=()=>{}}) {
  const mode=await validateRender(input,destination);
  const source=resolve(input);
  await resolveStatic(root,'/');
  signal.throwIfAborted();
  const browser=await chromium.launch({channel:process.env.PLAYWRIGHT_CHANNEL||'chrome',headless:true});
  const close=()=>void browser.close().catch(()=>{});
  signal.addEventListener('abort',close,{once:true});
  let plan;
  try {
    signal.throwIfAborted();
    const context=await browser.newContext({serviceWorkers:'block',acceptDownloads:true});
    const origin='http://127.0.0.1';
    // Virtual origin only. No server or listening port. Never follow a remote URL from a project.
    await context.route('**/*',async route=>{
      const req=route.request(), url=new URL(req.url());
      if (url.origin!==origin || req.method()!=='GET') return route.abort();
      try {
        const path=await resolveStatic(root,url.pathname);
        await route.fulfill({path});
      } catch { await route.abort(); }
    });
    const page=await context.newPage();
    await page.addInitScript(mode=>{ window.studioRenderMode=mode; },mode);
    let output, browserError;
    page.on('download',file=>{output=file;});
    page.on('pageerror',e=>{browserError=e;});
    await page.goto(origin+'/#/render');
    await page.locator('input[type=file]').setInputFiles(source,{timeout:30000});
    let last=-1;
    const start=Date.now();
    while (true) {
      signal.throwIfAborted();
      if (browserError) throw browserError;
      const state=await page.locator('output').evaluate(el=>({...el.dataset,error:el.textContent}));
      if (state.state==='failed') throw Error(state.error||'Studio could not render this file.');
      if (!plan && state.plan) plan=JSON.parse(state.plan);
      if (state.progress && Number(state.progress)>last) await progress(last=Number(state.progress));
      if (state.state==='done' && (mode==='plan' || output)) break;
      if (Date.now()-start>180000+Math.max(0,plan?.duration??0)*2000)
        throw Error('The renderer stopped making progress. Check media and available memory.');
      await page.waitForTimeout(200);
    }
    if (!plan) throw Error('Studio returned no render plan.');
    if (mode!=='plan') {
      const path=await output.path();
      if (!path || !(await stat(path)).size) throw Error('The renderer could not save a usable video.');
      signal.throwIfAborted();
      await copyFile(path,resolve(destination),constants.COPYFILE_EXCL);
    }
  } finally {
    signal.removeEventListener('abort',close);
    await browser.close();
  }
  // A caller may have closed the output pipe and cancelled during Chrome shutdown.
  signal.throwIfAborted();
  return plan;
}

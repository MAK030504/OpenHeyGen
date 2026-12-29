import {mkdir,realpath} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import {chromium} from '@playwright/test';
import lockfile from 'proper-lockfile';
import {batchStatus,runBatch} from '../apps/runner/src/batch.mjs';
import {runRender} from '../apps/runner/src/render.mjs';

const [source,folder,...rest]=process.argv.slice(2);
const controller=new AbortController(), {signal}=controller;
const stop=()=>controller.abort();
process.once('SIGINT',stop);
process.once('SIGTERM',stop);
const root=fileURLToPath(new URL('../apps/web/dist/',import.meta.url));
try{
  if(!source||!folder||rest.length)throw Error('Usage: npm run render:batch -- INPUT_FOLDER OUTPUT_FOLDER or --status OUTPUT_FOLDER');
  if(source==='--status'){
    const report=await batchStatus(folder);
    if(!report)throw Error('No batch found in this folder.');
    console.log(JSON.stringify({...report,active:await lockfile.check(folder,{stale:30000})},null,2));
  } else {
    await mkdir(folder,{recursive:true,mode:0o700});
    if(await realpath(folder)===await realpath(source))throw Error('Choose separate input and output folders.');
    const release=await lockfile.lock(folder,{stale:30000,onCompromised:stop});
    try{
      const report=await runBatch({source,folder,signal,
        render:args=>runRender({...args,root,chromium}),
        progress:(number,total,value)=>process.stderr.write('Video '+number+' of '+total+' · '+value+'%\r')});
      console.log(JSON.stringify(report,null,2));
      if(signal.aborted)process.exitCode=130;
      else if(report.failed)process.exitCode=2;
    }finally{await release();}
  }
}catch(error){
  console.error(error.code==='ELOCKED'?'Another batch is using this output folder.':error.message);
  process.exitCode=1;
}

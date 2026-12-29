#!/usr/bin/env node
import {Command} from 'commander';
import {serve} from '@hono/node-server';
import {mkdir, mkdtemp, readFile, rm, stat, writeFile} from 'node:fs/promises';
import {homedir} from 'node:os';
import {join} from 'node:path';
import {randomUUID} from 'node:crypto';
import {fileURLToPath} from 'node:url';
import {studioService} from './developer/service.mjs';
import {runRender} from '../apps/runner/src/render.mjs';

const cli=new Command().name('studio-api').description('Manage copies sent to the local Studio service. Client commands use STUDIO_DEV_TOKEN.');
const port=Number(process.env.STUDIO_DEV_PORT??5278);
if(!Number.isInteger(port)||port<0||port>65535)throw Error('Choose a valid local port.');
const base='http://127.0.0.1:'+port;
const folder=join(homedir(),'.openheygen','developer');
const output=process.env.PLAYWRIGHT_ISOLATE && /^\d{4,5}$/.test(process.env.PLAYWRIGHT_PORT??'') ? process.env.PLAYWRIGHT_PORT+'/' : '';
const root=fileURLToPath(new URL('../apps/web/dist/'+output,import.meta.url));
const print=value=>console.log(JSON.stringify(value,null,2));
const segment=id=>{
  if(!id || id==='.' || id==='..')throw Error('Use the ID printed by the service.');
  return encodeURIComponent(id);
};
const body=value=>({headers:{'Content-Type':'application/json'},body:JSON.stringify(value)});
async function inputFile(file,limit=100){
  const info=await stat(file);
  if(!info.isFile() || !info.size || info.size>limit*1024**2)throw Error('Choose a non-empty file up to '+limit+' MB.');
  return readFile(file);
}
async function request(path,method='GET',options={}){
  const token=process.env.STUDIO_DEV_TOKEN;
  if(!token)throw Error('Set STUDIO_DEV_TOKEN to a scoped key from Studio in this shell.');
  const response=await fetch(base+'/v1/'+path,{method,...options,signal:AbortSignal.timeout(90000),redirect:'error',
    headers:{...options.headers,Authorization:'Bearer '+token}})
    .catch(()=>{throw Error('Cannot reach the Studio service. Check STUDIO_DEV_PORT and start the service on this computer.');});
  if(!response.ok){
    const detail=await response.json().catch(()=>null);
    throw Error(detail?.error?.message || 'The local service returned HTTP '+response.status+'. Check the service and request.');
  }
  return response;
}
async function invoke(path,method,options){
  const response=await request(path,method,options);
  if(response.status!==204)print(await response.json());
}
async function download(path,file){
  const response=await request(path);
  await writeFile(file,new Uint8Array(await response.arrayBuffer()),{flag:'wx',mode:0o600});
}
async function render({content,format,signal,progress}){
  const {chromium}=await import('@playwright/test');
  const dir=await mkdtemp(join(folder,'job-'));
  try {
    const input=join(dir,'copy.render.json'),destination=join(dir,'output.'+format);
    await writeFile(input,content,{signal,mode:0o600});
    await runRender({chromium,root,input,destination,signal,progress});
    return await readFile(destination,{signal});
  }finally{await rm(dir,{recursive:true,force:true});}
}
cli.command('start').description('Run on this computer only. Stop with Ctrl+C.')
  .requiredOption('--origin <origin>','Exact Studio origin, for example http://127.0.0.1:5183')
  .action(async({origin})=>{
    const url=new URL(origin);
    if(origin!==url.origin || !(url.protocol==='https:' || (url.protocol==='http:' && ['127.0.0.1','localhost'].includes(url.hostname))))
      throw Error('Use an exact HTTPS or local Studio origin without a path.');
    process.umask(0o077);
    await mkdir(folder,{recursive:true,mode:0o700});
    // Open the database only after this process owns the port, so a second start cannot interrupt jobs.
    let api;
    const server=serve({hostname:'127.0.0.1',port,fetch:req=>api.app.fetch(req)},({port})=>{
      api=studioService({database:join(folder,'studio.sqlite'),origin,port,render});
      console.log('Studio service running at http://127.0.0.1:'+port+' for '+origin+'. Pair in Make videos from code.');
      console.log('Private session code (owner access, keep it local)\n'+api.ownerToken);
    });
    const shutdown=()=>{
      server.close(async()=>{if(api)await api.close();});
      server.closeAllConnections();
    };
    server.once('error',()=>{console.error('Could not start the local API. Check that port '+port+' is free.');process.exitCode=1;});
    process.once('SIGTERM',shutdown);
    process.once('SIGINT',shutdown);
  });
cli.command('issue').requiredOption('--name <name>').requiredOption('--scopes <list>','Comma-separated permissions')
  .option('--days <days>','Lifetime, from 1 to 90 days','7').action(({name,scopes,days})=>
    invoke('keys','POST',body({name,scopes:scopes.split(','),days:Number(days)})));
cli.command('revoke <key-id>').action(id=>invoke('keys/'+segment(id),'DELETE'));
cli.command('schema').description('Print JSON Schema for requests').action(()=>invoke('schema'));
cli.command('list <collection>').description('List projects, assets, models, jobs, keys or logs')
  .option('--offset <number>','Rows to skip','0').option('--limit <number>','Rows to return','20')
  .action((collection,{limit,offset})=>{
    if(!['projects','assets','models','jobs','keys','logs'].includes(collection))throw Error('Choose a listed collection.');
    return invoke(collection+'?'+new URLSearchParams({limit,offset}));
  });
cli.command('upload <file> <type>').description('Send a file with its media type, for example image/png')
  .action(async(file,type)=>invoke('assets','POST',{headers:{'Content-Type':type},body:await inputFile(file)}));
cli.command('download-asset <id> <file>').action((id,file)=>download('assets/'+segment(id)+'/file',file));
cli.command('delete-asset <id>').description('Delete the file and cancel requests that depend on it')
  .action(id=>invoke('assets/'+segment(id),'DELETE'));
cli.command('consent <id> <basis>').description('As the owner, confirm permission to edit and share this file. Use self, permission or synthetic.')
  .action((id,basis)=>invoke('assets/'+segment(id)+'/consent','PUT',body({basis})));
cli.command('withdraw <id>').description('As the owner, withdraw permission and stop work using this file')
  .action(id=>invoke('assets/'+segment(id)+'/consent','DELETE'));
cli.command('publish <file>').description('Add a Studio .render.json snapshot as the owner')
  .requiredOption('--allow-sharing','Confirm permission to share the project and all its media with connected apps')
  .option('--expires <time>','Earliest media permission expiry in ISO 8601 format')
  .action(async(file,{expires})=>{
    const snapshot=JSON.parse((await inputFile(file)).toString('utf8'));
    if(expires!==undefined){
      const deadline=Date.parse(expires);
      if(!Number.isFinite(deadline)||deadline<=Date.now())throw Error('Choose a future permission expiry.');
      snapshot.expiresAt=Math.min(snapshot.expiresAt??Infinity,deadline);
    }
    return invoke('projects','POST',body(snapshot));
  });
cli.command('project <id>').action(id=>invoke('projects/'+segment(id)));
cli.command('download-project <id> <file>').action((id,file)=>download('projects/'+segment(id)+'/file',file));
cli.command('delete-project <id> <revision>').description('Remove this service copy and cancel pending exports')
  .action((id,revision)=>invoke('projects/'+segment(id)+'?revision='+encodeURIComponent(revision),'DELETE'));
cli.command('edit <id> <scene> <revision>').option('--script <text>').option('--color <hex>').option('--image <asset>')
  .action((id,scene,revision,{script,color,image})=>invoke('projects/'+segment(id)+'/scenes/'+segment(scene),'PATCH',
    body({revision:Number(revision),script,color,imageAssetId:image})));
const submit=(path,data,key)=>{
  const options=body(data);
  options.headers['Idempotency-Key']=key||randomUUID();
  if(!/^[\w.-]{8,100}$/.test(options.headers['Idempotency-Key']))throw Error('Use 8 to 100 letters, numbers, dots, underscores or hyphens for the submission ID.');
  console.error('Submission ID for retries: '+options.headers['Idempotency-Key']);
  return invoke(path,'POST',options);
};
cli.command('render <id> <revision> <format>').option('--key <id>','Reuse the previous submission ID to retry safely')
  .action((id,revision,format,{key})=>submit('projects/'+segment(id)+'/render',{revision:Number(revision),format},key));
cli.command('submit <file>').description('Request one operation or a batch for approval in Studio').option('--key <id>')
  .action(async(file,{key})=>{
    const data=JSON.parse((await inputFile(file,1)).toString('utf8'));
    return submit(data?.operations?'bulk':'operations',data,key);
  });
cli.command('status <id>').action(id=>invoke('jobs/'+segment(id)));
cli.command('cancel <id>').action(id=>invoke('jobs/'+segment(id),'DELETE'));
cli.command('agent <id>').description('Read an agent session through this revision').action(id=>invoke('agents/'+segment(id)));
cli.command('download <id> <file>').action((id,file)=>download('jobs/'+segment(id)+'/result',file));
try{await cli.parseAsync();}
catch(error){
  console.error(error instanceof SyntaxError?'Check the JSON in your input file.':error.message);
  process.exitCode=1;
}

import {createHash,randomUUID} from 'node:crypto';
import {createReadStream} from 'node:fs';
import {link,lstat,mkdir,readFile,readdir,rename,unlink,writeFile} from 'node:fs/promises';
import {join} from 'node:path';

const FORMAT='openheygen-batch-1';
const REPORT='results.json';
const isInput=name=>typeof name==='string' && !/[\\/\0]/.test(name) && /\.render\.json$/i.test(name);
const info=async path=>lstat(path).catch(e=>{if(e.code!=='ENOENT')throw e;});
const fileName=(index,format)=>'video-'+String(index+1).padStart(4,'0')+'.'+format;
const stageName=(index,job)=>'.'+job.attempt+'-'+fileName(index,job.format);

async function digest(path,signal){
  const hash=createHash('sha256');
  for await(const data of createReadStream(path,{signal})) hash.update(data);
  return hash.digest('hex');
}

export async function batchStatus(folder){
  const path=join(folder,REPORT), stat=await info(path);
  if(!stat)return null;
  if(!stat.isFile() || stat.size>32*1024*1024)throw Error('Choose a valid results folder.');
  const data=JSON.parse(await readFile(path,'utf8'));
  if(data?.format!==FORMAT || !Array.isArray(data.jobs) || !data.jobs.length || data.jobs.some((job,i)=>
    !isInput(job?.input) || !['pending','running','stopped','prepared','failed','done'].includes(job.state) ||
    (['prepared','done'].includes(job.state) && (
      !['webm','mp4'].includes(job.format) || job.output!==fileName(i,job.format) ||
      !/^[a-f0-9-]{36}$/.test(job.attempt) || !/^[a-f0-9]{64}$/.test(job.sha256)
    )))) throw Error('This results file is not a usable Studio batch. Choose another folder.');
  return data;
}

async function snapshot(folder,jobs,fresh=false){
  const report={format:FORMAT,updated:new Date().toISOString(),
    saved:jobs.filter(job=>job.state==='done').length,failed:jobs.filter(job=>job.state==='failed').length,jobs};
  const temporary=join(folder,'.'+randomUUID()+'.tmp'), path=join(folder,REPORT);
  await writeFile(temporary,JSON.stringify(report,null,2)+'\n',{flag:'wx',mode:0o600,flush:true});
  try {
    if(fresh) await link(temporary,path);
    else await rename(temporary,path);
  } finally {await unlink(temporary).catch(()=>{});}
  return report;
}

/** Publish only the exact bytes logged at the end of a successful isolated render. */
async function finish(folder,index,job,signal){
  const target=join(folder,job.output);
  const stage=join(folder,stageName(index,job));
  const saved=await info(target);
  if(saved){
    if(!saved.isFile() || saved.size!==job.bytes || await digest(target,signal)!==job.sha256)
      throw Error('An existing output differs from this batch. Move it safely before retrying.');
  } else {
    if(job.state==='done') throw Error('A completed video is missing. Retry to render it again.');
    if(!(await info(stage))?.isFile() || await digest(stage,signal)!==job.sha256)
      throw Error('A prepared video is missing or changed. Retry to render it again.');
    await link(stage,target);
  }
  // A hard link makes the publication atomic and never replaces an unrelated file.
  const current=await info(target),source=await info(stage);
  if(source?.isFile() && current?.dev===source.dev && current.ino===source.ino) await unlink(stage);
  job.state='done';
  job.progress=100;
}

/** The CLI holds an inter-process lock for the destination while this function runs. */
export async function runBatch({source,folder,signal,render,progress=()=>{}}){
  await mkdir(folder,{recursive:true,mode:0o700});
  const prior=await batchStatus(folder);
  const jobs=prior?.jobs??(await readdir(source,{withFileTypes:true}))
    .filter(entry=>entry.isFile() && isInput(entry.name)).map(entry=>entry.name).sort()
    .map(input=>({input,state:'pending',progress:0}));
  if(!jobs.length)throw Error('Place at least one Studio .render.json file in the input folder.');
  if(!prior)await snapshot(folder,jobs,true);
  for(const [index,job] of jobs.entries()){
    if(signal.aborted)break;
    let unpublished;
    try {
      if(job.state==='done'||job.state==='prepared'){
        await finish(folder,index,job,signal);
        continue;
      }
      const input=join(source,job.input);
      const stat=await info(input);
      if(!stat?.isFile() || !stat.size || stat.size>350*1024*1024)
        throw Error('Choose a regular Studio render file up to 350 MB.');
      const format=await readFile(input,{encoding:'utf8',signal}).then(data=>{
        try{return JSON.parse(data)?.render?.plan?.format;}catch{return null;}
      });
      if(!['webm','mp4'].includes(format))throw Error('Prepare this file again in Studio. Its output format is missing or unsupported.');
      const output=fileName(index,format);
      if(await info(join(folder,output)))throw Error('Output already exists. Move it safely before retrying.');
      const startingHash=await digest(input,signal);
      for(const prop of Object.keys(job))if(prop!=='input')delete job[prop];
      Object.assign(job,{state:'running',attempt:randomUUID(),progress:0,format,output,inputSha256:startingHash});
      await snapshot(folder,jobs);
      const destination=join(folder,stageName(index,job));
      let savedAt=0;
      const plan=await render({input,destination,signal,progress:async value=>{
        progress(index+1,jobs.length,value);
        job.progress=value;
        if(value>=savedAt+10){
          await snapshot(folder,jobs);
          savedAt=value;
        }
      }});
      unpublished=destination;
      signal.throwIfAborted();
      if(startingHash!==await digest(input,signal))throw Error('The source changed during rendering. Check it before retrying.');
      const video=await info(destination);
      if(!video?.isFile() || !video.size || plan.format!==format)throw Error('The local renderer produced no usable video.');
      Object.assign(job,{state:'prepared',bytes:video.size,sha256:await digest(destination,signal),
        scenes:plan.sceneStarts.length,duration:plan.duration,width:plan.width,height:plan.height});
      await snapshot(folder,jobs);
      unpublished=undefined;
      await finish(folder,index,job,signal);
    } catch(error) {
      if(unpublished)await unlink(unpublished).catch(()=>{});
      if(signal.aborted){
        if(job.state==='running') job.state='stopped';
        break;
      }
      job.state='failed';
      job.error=error.message.slice(0,400);
    }
    await snapshot(folder,jobs);
  }
  return snapshot(folder,jobs);
}

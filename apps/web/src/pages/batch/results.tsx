import type { StudioStore } from '@openheygen/studio-core';
import { Button } from '@openheygen/ui-theme';
import { useApp, useCollection } from '../../services.tsx';
import { download, fileName } from '../common/format.ts';
import { extension, videoBlob } from '../videos/file.ts';
import type { BatchRow } from './state.ts';

async function downloadBatch(store: StudioStore, rows:BatchRow[], signal:AbortSignal) {
  const { Zip, ZipPassThrough, strToU8 }=await import('fflate');
  const chunks:BlobPart[]=[];
  const archive=new Zip((err,data)=>{
    if(err) throw err;
    chunks.push(new Uint8Array(data));
  });
  const add=(name:string)=>{
    const entry=new ZipPassThrough(name);
    archive.add(entry);
    return entry;
  };
  const files=[];
  let size=0;
  for(const [index,row] of rows.entries()){
    signal.throwIfAborted();
    const number=index+1;
    if(row.status!=='done'){
      files.push({number,status:row.status});
      continue;
    }
    const video=await store.exports.get(row.output);
    if(!video || video.projectId!==row.id) throw Error('Video '+number+' is missing. Download the remaining files individually from Exported Videos.');
    const blob=await videoBlob(store,video);
    size+=blob.size;
    if(size>350*1024*1024) throw Error('This batch exceeds the 350 MB archive limit. Download individual files from Exported Videos.');
    const name=number+'-'+fileName(video.title,extension(video.mimeType));
    const entry=add(name);
    for(let at=0;at<blob.size;at+=1024*1024){
      signal.throwIfAborted();
      entry.push(new Uint8Array(await blob.slice(at,at+1024*1024).arrayBuffer()));
    }
    entry.push(new Uint8Array(),true);
    files.push({number,status:row.status,name,duration:video.durationSec,bytes:blob.size});
  }
  add('results.json').push(strToU8(JSON.stringify(files,null,2)),true);
  archive.end();
  signal.throwIfAborted();
  download(new Blob(chunks,{type:'application/zip'}),'batch-videos.zip');
}

interface Props {
  rows:BatchRow[]; busy:boolean; retry:(id?:string)=>void; clear:()=>void;
  save:(work:(signal:AbortSignal)=>Promise<void>)=>void;
}
export function BatchResults({rows,busy,retry,clear,save}:Props){
  const {store}=useApp();
  const projects=useCollection('projects');
  const count=rows.filter(r=>r.status==='done').length;
  if(!rows.length) return null;
  return <section className="bt-card bt-results" aria-label="Batch results">
    <h2>{count} of {rows.length} videos saved</h2>
    {count<rows.length && <p>Keep this tab open during rendering. Stop and resume here at any time. Providers may charge for work already sent.</p>}
    <ol>{rows.map((row,index)=>{
      const project=projects?.find(p=>p.id===row.id);
      const title=project?.title||'Video '+(index+1);
      return <li key={row.id}>
        <b>{index+1}. {title}</b>
        <span>{row.status==='done'?'Saved':row.status==='failed'?'Failed':row.status==='paused'?'Paused':'Pending'}</span>
        {row.status==='done'?<a href={'#/watch/'+encodeURIComponent(row.output)}>Review video</a>:<>
          {project&&!project.trashedAt?<a href={'#/studio/'+encodeURIComponent(row.id)}>Edit project</a>:<a href="#/projects">Review projects</a>}
          <Button disabled={busy} onClick={()=>retry(row.id)}>{row.status==='failed'?'Retry':'Resume'} video {index+1}</Button>
        </>}
      </li>;
    })}</ol>
    <div className="pg-row">
      {count>0&&<Button disabled={busy} onClick={()=>save(signal=>downloadBatch(store,rows,signal))}>Download saved videos (.zip)</Button>}
      {count<rows.length&&<Button disabled={busy} onClick={()=>retry()}>Review and resume</Button>}
      <Button disabled={busy} onClick={clear}>Clear queue</Button>
    </div>
  </section>;
}

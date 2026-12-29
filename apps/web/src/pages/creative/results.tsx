import type {Asset} from '@openheygen/contracts';
import {Button,Notice} from '@openheygen/ui-theme';
import {ChevronDown,Download,FolderOpen} from 'lucide-react';
import {useState} from 'react';
import {openShot} from './local-video-result.tsx';
import {useApp,useAssetState,useCollection} from '../../services.tsx';
import {fileName} from '../common/format.ts';
import {draftProject,openNew} from '../common/projects.ts';
import {useTask} from '../common/use-task.ts';
import type {Kind} from './models.tsx';

function Result({asset}:{asset:Asset}) {
  const {store}=useApp();
  const {url,error}=useAssetState(asset.id);
  const task=useTask();
  const extension=asset.blob.type.split(/[;/]/)[1]?.replace('mpeg','mp3').replace('jpeg','jpg')||'bin';
  const reuse=()=>task.run(async({signal})=>{
    if(asset.kind==='video') return openShot(store,asset,signal);
    const ratio=(asset.width??1)/(asset.height??1);
    const aspect=asset.creative?.aspect ?? (ratio>1.3?'16:9':ratio<.78?'9:16':'1:1');
    const project=draftProject({aspect,title:asset.name});
    const scene=project.scenes[0]!;
    if(asset.kind==='image') scene.background={kind:'image',assetId:asset.id};
    else return;
    signal.throwIfAborted();
    await openNew(store,project);
  });
  return <div className="cr-recent-result">
    {error && <Notice tone="danger">{error==='missing' ? 'This file was removed. Choose another result.' : 'This file could not be opened. Reload and try again.'}</Notice>}
    {url && <>
      {asset.kind==='image' ? <img alt={asset.name} src={url}/> :
        asset.kind==='video' ? <video src={url} controls playsInline/> : <audio src={url} controls/>}
      <a href={url} download={fileName(asset.name,extension)}><Download size={14}/> Download saved file</a>
      {(asset.kind==='image' || asset.kind==='video') && <Button disabled={task.busy} onClick={()=>void reuse()}>Open in a new Studio project</Button>}
    </>}
    {task.error && <Notice tone="warn">{task.error}</Notice>}
  </div>;
}

/** The stored asset is the history entry. Removing a file removes it from this list. */
export function RecentResults({kind}:{kind:Kind}) {
  const [current,choose]=useState('');
  const recent=useCollection('assets')?.filter(asset=>asset.creative?.kind===kind)
    .sort((a,b)=>b.createdAt-a.createdAt).slice(0,8);
  if (!recent) return null;
  if (!recent.length) return <div className="cr-empty"><FolderOpen size={24}/>Your saved {kind==='image'?'pictures':kind==='video'?'clips':'voice takes'} will appear here.</div>;
  return <section className="cr-recent" aria-label="Recent results">
    <h2>Recent results</h2>
    {recent.map(asset=><div className="cr-recent-item" key={asset.id}>
      <button type="button" aria-expanded={current===asset.id} onClick={()=>choose(current===asset.id?'':asset.id)}>
        <span>{asset.name}</span><time dateTime={new Date(asset.createdAt).toISOString()}>{new Date(asset.createdAt).toLocaleTimeString([],{hour:'2-digit',minute:'2-digit'})}</time><ChevronDown size={15}/>
      </button>
      {current===asset.id && <Result asset={asset}/>}
    </div>)}
  </section>;
}

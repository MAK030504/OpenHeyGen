import { useEffect, useState } from 'react';
import { Button } from '@openheygen/ui-theme';
import { modelFiles, speechModel, spanishModel } from '../common/language-models.ts';
import type { LocalModel } from '../common/transcribe-model.ts';

const mb=(n:number)=>(n/1e6).toFixed(1)+' MB';
const tools=[speechModel,spanishModel];
const cache='openheygen-models-v1';

/** Inspect only the URL list. Reading model responses here would load the
 * weights into memory just to open the storage panel. */
export function ModelStorage({busy}:{busy:boolean}) {
  const [opened,open]=useState(false), [keys,set]=useState<Set<string>>();
  const [message,report]=useState('');
  const [refresh,reload]=useState(0);
  useEffect(()=>{
    if(!opened || busy) return;
    let active=true;
    void (async()=>{
      try {
        const list=await (await caches.open(cache)).keys();
        if(active) set(new Set(list.map(request=>request.url)));
      } catch { if(active) report('Browser storage is unavailable. The next run may need to download the tools again.'); }
    })();
    return ()=>{active=false;};
  },[opened,busy,refresh]);
  const remove=async (model:LocalModel)=>{
    if(!confirm('Remove '+model.label+' from this browser? Your drafts will stay. The next use will download it again.')) return;
    try {
      const store=await caches.open(cache);
      await Promise.all(modelFiles(model).map(({url})=>store.delete(url)));
      report('');
      reload(i=>i+1);
    } catch { report('Could not remove the saved files. Check browser storage and retry.'); }
  };
  return <details onToggle={e=>open(e.currentTarget.open)}>
    <summary>Language downloads and licenses</summary>
    <p className="small muted">Files are checked before each use. Private browsing can clear them when you close the tab.</p>
    {tools.map(model=>{
      const list=modelFiles(model), saved=list.filter(f=>keys?.has(f.url));
      const total=list.reduce((sum,f)=>sum+f.size,0);
      return <div className="pg-row" key={model.id}>
        <a href={'https://huggingface.co/'+model.id+'/tree/'+model.revision} target="_blank" rel="noreferrer">{model.label}</a>
        <small>Apache-2.0 · {mb(total)}{!busy && keys && ` · ${saved.length} of ${list.length} files saved`}</small>
        {saved.length>0 && <Button disabled={busy} aria-label={'Remove '+model.label} onClick={()=>void remove(model)}>Remove download</Button>}
      </div>;
    })}
    {message && <p role="status">{message}</p>}
  </details>;
}

import type { Aspect, Asset } from '@openheygen/contracts';
import { Button, Notice, Segmented } from '@openheygen/ui-theme';
import { useState } from 'react';
import { EditPicture } from './edit-picture.tsx';
import { automaticImage } from '../../lib/device.ts';
import { makeSprite } from '../../lib/pixel/client.js';
import { useApp, useAssetState } from '../../services.tsx';
import { download, fileName, money } from '../common/format.ts';
import { draftProject, openNew } from '../common/projects.ts';
import { DataNote } from '../common/sources.tsx';
import { useTabDraft } from '../common/tab-draft.ts';
import { progressText, useTask } from '../common/use-task.ts';

const sizes = {
  '1:1': { draft: [512,512], full: [768,768] },
  '16:9': { draft: [512,288], full: [1024,576] },
  '9:16': { draft: [288,512], full: [576,1024] },
} as const;
const shapes = (['16:9', '9:16', '1:1'] as const).map((value) => ({ value, label: value }));
const initialPicture = {quality:'draft' as 'draft'|'full',aspect:'16:9' as Aspect,seed:'42'};
interface Props { active:boolean; id:string; text:string; onText:(text:string)=>void; pixel:boolean; onPixel:(pixel:boolean)=>void }

/** Stays mounted during tab changes so an accepted generation can still finish. */
export function ImageCard({ active, id, text, onText, pixel, onPixel }:Props) {
  const app = useApp(); const source = app.bound('image'); const task = useTask();
  const {draft:{quality,aspect,seed},patch} = useTabDraft('creative-picture',initialPicture,
    d=>['draft','full'].includes(d.quality) && shapes.some(o=>o.value===d.aspect) && /^\d{0,9}$/.test(d.seed));
  const [editing,edit]=useState<'new'|'result'>();
  const [made, setMade] = useState<{ asset: Asset; aspect: Aspect; pixel:boolean }>();
  const { url, error } = useAssetState(made?.asset.id);
  const stage = source?.adapter.image;
  const calibrated = !pixel && !!source?.adapter.imageRunner && !source.adapter.imageRunner.keyVariable &&
    automaticImage(app.device?.recommendation) && source.credentials.model===app.device?.recommendation?.name;
  const full = calibrated && quality==='full';
  const size = sizes[aspect][quality];
  const make = () => task.run(async (ctx) => {
    const prompt = text.trim();
    let image:Blob;
    if(pixel){
      if(!/^\d{1,9}$/.test(seed)) throw Error('Choose a variation from 0 to 999999999.');
      if(prompt.split(/\s+/).length>12) throw Error('Describe one small object in up to 12 words.');
      image=await makeSprite({prompt,seed:Number(seed),signal:ctx.signal,
        onProgress:(percent,label)=>ctx.onProgress({phase:'running',note:label+' · '+percent+'%'})});
    }else{
      if(!source || !stage) throw Error('Set up an image source or choose Pixel art.');
      if (source.adapter.manifest.location==='remote' &&
          !window.confirm('Send this description to '+source.adapter.manifest.name+'? Your account may be charged. '+money(stage.estimate()))) return;
      image=(await stage.create({prompt,aspect,...(full && {quality:'full'})},{ credentials:source.credentials,...ctx })).image;
      if (full) {
        const result=await createImageBitmap(image);
        const {width,height}=result;
        result.close();
        // Check before saving. An older launcher may silently use draft resolution.
        if (width!==size[0] || height!==size[1])
          throw Error('This local app did not return the requested size. Update it and try again, or select Draft.');
      }
    }
    ctx.signal.throwIfAborted();
    const asset = await app.store.addAsset({ kind: 'image', name: prompt.slice(0, 60), blob: image, creative:{kind:'image',aspect:pixel?'1:1':aspect} });
    setMade({ asset, aspect:pixel?'1:1':aspect, pixel });
  });
  const usePicture = () => task.run(async () => {
    if (!made) return;
    const project = draftProject({ aspect: made.aspect, title: made.asset.name });
    project.scenes[0]!.background = { kind: 'image', assetId: made.asset.id };
    await openNew(app.store, project);
  });
  if (!active) return null;
  return <div className="cr-image">
    <div className="cr-card">
      <div className="cr-image-kind">
        <Button aria-pressed={pixel} variant={pixel?'primary':'default'} disabled={task.busy} onClick={()=>onPixel(true)}>Pixel art</Button>
        {stage ? <Button aria-pressed={!pixel} variant={pixel?'default':'primary'} disabled={task.busy} onClick={()=>onPixel(false)}>Full detail</Button>
          : <a href="#/settings?stage=image">Set up full detail</a>}
        <Button disabled={task.busy} onClick={()=>edit('new')}>Edit a reference</Button>
      </div>
      <label htmlFor={id}>Describe your image</label>
      <textarea id={id} maxLength={2000} value={text} onChange={(e) => onText(e.target.value)} placeholder={pixel?'A green apple with a leaf':'A quiet desk by a tall window, soft morning light, one green plant'} />
      {pixel?<p className="small muted">Free in this browser · 16 × 16 PNG. Describe one object in up to 12 English words. First use may download 36 MB. Your prompt stays here.</p>
        : <><DataNote stage="image" /><p className="small muted">{stage && money(stage.estimate())}</p></>}
      {calibrated && <div className="cr-image-quality">
        <Segmented label="Image resolution" value={quality} onChange={v=>{if(!task.busy) patch({quality:v});}}
          options={[{value:'draft',label:'Draft'},{value:'full',label:'Full resolution'}]}/>
        <span className="small muted" aria-live="polite">{size.join(' × ')} px · {full?'More detail, takes longer':'Faster preview'}</span>
      </div>}
      <div className="cr-foot">
        {pixel?<label className="cr-variant">Variation <input inputMode="numeric" disabled={task.busy} value={seed} onChange={e=>patch({seed:e.target.value})} maxLength={9}/></label>
          : <Segmented label={source?.adapter.imageRunner?.keyVariable ? 'Video shape' : 'Image shape'} value={aspect} options={shapes} onChange={v=>{if(!task.busy)patch({aspect:v});}} />}
        {task.busy ? <><span role="status">{progressText(task.progress, 'Working')}</span><Button onClick={task.cancel}>Stop waiting</Button></>
          : <button type="button" className="cr-go" disabled={!text.trim()||app.checking} onClick={() => void make()}>Generate</button>}
      </div>
    </div>
    {task.error ? <Notice tone="danger">{task.error}</Notice> : null}
    {task.warning ? <Notice tone="warn">{task.warning}</Notice> : null}
    {made && error && <Notice tone="warn">The saved picture could not be opened. <Button onClick={() => download(made.asset.blob, fileName(made.asset.name, made.asset.blob.type.split('/')[1] || 'png'))}>Download this copy</Button></Notice>}
    {made && url ? <figure><img className={made.pixel?'cr-pixel':undefined} src={url} alt={made.asset.name} /><figcaption>Saved in Media{made.pixel?' · 16 × 16 PNG':made.asset.width && made.asset.height ? ' · '+made.asset.width+' × '+made.asset.height+' px':''}
      <Button disabled={task.busy} onClick={()=>edit('result')}>Edit this picture</Button>
      <Button disabled={task.busy} onClick={() => void usePicture()}>Use as background in a new video</Button>
      <Button onClick={() => download(made.asset.blob, fileName(made.asset.name, made.asset.blob.type.split('/')[1] || 'png'))}>Download image</Button>
    </figcaption></figure> : null}
    {editing?<EditPicture initial={editing==='result'?made?.asset:undefined} close={()=>edit(undefined)} saved={asset=>{
      const ratio=(asset.width??1)/(asset.height??1);
      setMade({asset,aspect:ratio>1.3?'16:9':ratio<.78?'9:16':'1:1',pixel:asset.width===16});
    }}/> : null}
  </div>;
}

import { FRAME_SIZE, type SceneElement } from '@openheygen/contracts';
import { hasConsent, isGeneratedAsset } from '@openheygen/studio-core';
import { Plus } from 'lucide-react';
import { useApp, useAssetUrl, useCollection } from '../../services.tsx';
import { useTeam } from '../../pages/team/client.ts';
import { SceneGlossary } from '../../pages/glossary/scene.tsx';
import { applyRule, brandRule, policyIssue, presenterAllowed } from '../../pages/brand/policy.ts';
import { pinBrand } from '../../pages/brand/kits.ts';
import { LogoImage } from '../../pages/brand/logo-image.tsx';
import { useTask } from '../../pages/common/use-task.ts';
import { videoLayer } from '../video-layer.ts';
import {layers} from '../../pages/brand/presets.ts';
import { pictureBox, useEditor, usePanelHead } from '../context.tsx';
import { Dial, Fold, KitDots } from '../controls.tsx';

export default function BrandPanel() {
  const { state, scene, element, project, avatars, page, openTool } = useEditor(); const kits = useCollection('brandKits'); const assets = useCollection('assets'); const latest = kits?.find((k) => k.id === project.brandKitId); const kit = project.brandSnapshot ?? latest;
  const team = useTeam();
  const rule = brandRule(team,project.id);
  const issue = policyIssue(project,rule);
  const tab = page === 'assets' ? 'assets' : 'logos';
  const setTab = (tab: 'assets' | 'logos') => openTool('brand', tab === 'assets' ? tab : null);
  usePanelHead('Brand Element');
  const use = (brandKitId: string | null) => !rule.lock && state.update(p => pinBrand(p,kits?.find(k=>k.id===brandKitId) ?? null));
  const selected = kit ? [kit,...(kits ?? []).filter(k=>k.id!==project.brandKitId)] : kits ?? [];
  const presenters = avatars.filter(a => kit?.avatarIds?.includes(a.id) && hasConsent(a) && presenterAllowed(a.id,rule));
  const logos=(rule.lock ? (kit ? [kit] : []) : selected).flatMap(k=>[...(k.logoAssetId?[k.logoAssetId]:[]),...k.logoAssetIds??[]].map(id=>({id,name:k.logoAssetId===id?`${k.name} logo`:assets?.find(a=>a.id===id)?.name??k.name})));
  const clips=assets?.filter(a=>a.kind==='video'&&kit?.assetIds?.includes(a.id))??[];
  const photos = new Set([...avatars.map((a) => a.photoAssetId), ...logos.map((l) => l.id)]);
  const shown = tab === 'logos' ? logos : (assets ?? []).filter((a) => a.kind === 'image' && !photos.has(a.id) && !isGeneratedAsset(a)).sort((a,b)=>Number(!!kit?.assetIds?.includes(b.id))-Number(!!kit?.assetIds?.includes(a.id))).map(({ id, name }) => ({ id, name }));
  const add = (assetId: string, name: string) => { const size = assets?.find((a) => a.id === assetId) ?? {}; state.addElements(scene.id, [{ id: crypto.randomUUID(), type: 'image', name: name.slice(0, 40), assetId, from: 0, to: 1, ...pictureBox(project, size, tab === 'logos' ? 0.14 : 0.36), ...(tab === 'logos' ? { x: 0.82, y: 0.05 } : {}) }]); };
  return <>
    {team && <section className="ed-part">
      <h3>{team.name} · Brand rules</h3>
      {rule.lock && <p className="small muted">{rule.kit ? 'Required kit · ' + rule.kit.name : 'Only a team administrator can attach a kit.'}</p>}
      {rule.watermark && <p>Required watermark · {rule.watermark}</p>}
      {issue && <p role="alert">{issue}</p>}
      {(rule.kit || rule.lock || rule.watermark || project.brandWatermark) &&
        <button type="button" className="btn btn-block" onClick={()=>state.update(p=>applyRule(p,rule,true))}>Apply team defaults</button>}
    </section>}
    {kit && <section className="ed-part">
      <h3>{kit.name} · v{kit.revision ?? 1}</h3>
      {!rule.lock && latest && (latest.revision ?? 1)!==(kit.revision ?? 1) && <button type="button" className="btn btn-block" onClick={()=>use(latest.id)}>Use version {latest.revision ?? 1}</button>}
      {!!presenters.length && <h3>Brand presenters</h3>}
      {presenters.map(a=><button type="button" className="btn btn-block" key={a.id} onClick={()=>state.updateScene(scene.id,{avatarId:a.id})}>Use {a.name}</button>)}
    </section>}
    <SceneGlossary scene={scene} change={language=>state.updateScene(scene.id,{language})}/>
    <section className="ed-part ed-media" aria-label="Brand Media"><h3>Brand Media</h3>
      <div className="ed-tabs" role="tablist" aria-label="Brand Media">{(['logos', 'assets'] as const).map((t) => <button key={t} type="button" role="tab" aria-selected={t === tab} onClick={() => setTab(t)}>{t === 'logos' ? 'Logos' : 'Assets'}</button>)}</div>
      {shown.length || !kits ? null : <p className="small muted">{tab === 'logos' ? 'Add a logo to a brand system and it shows up here.' : 'Pictures that you upload in Media show up here.'}</p>}
      <div className="ed-logos">{shown.map((l) => <Logo key={l.id} id={l.id} name={l.name} onPick={() => add(l.id, l.name)} />)}<a className="icon-btn" href={latest?`#/brand/${latest.id}`:'#/brand'} aria-label="Manage brand media"><Plus size={20}/></a></div>{tab==='assets'?clips.map(clip=><Clip key={clip.id} id={clip.id} name={clip.name}/>):null}</section>
    {kit?.motions?.length?<section className="ed-part"><h3>Brand motion</h3>{kit.motions.map(m=><button type="button" key={m.id} className="btn btn-block" onClick={()=>state.addElements(scene.id,layers(kit,m))}>{m.kind} · {m.title}</button>)}</section>:null}
    <div className="ed-foldouts">
      {element ? <Place key={element.id} element={element} /> : null}
      {element ? <><Fold title="Opacity"><Dial label="Layer opacity" unit="%" max={100} value={100 * (element.opacity ?? 1)} onChange={(v) => state.updateElement(scene.id, element.id, { opacity: v / 100 }, { key: 'opacity:' + element.id })} /></Fold>
        <label className="ed-foldout ed-switchrow">Pan &amp; Zoom<input type="checkbox" role="switch" checked={!!element.zoom} onChange={(e) => state.updateElement(scene.id, element.id, { zoom: e.target.checked })} /></label></> : null}
      {!rule.lock && <Fold title="Brand System">{kits?.length ? <div className="ed-cards" role="group" aria-label="Brand system">
        <button type="button" className="ed-kitcard" aria-pressed={!kit} onClick={() => use(null)}><span>No brand system</span></button>
        {kits.map((k) => <button key={k.id} type="button" className="ed-kitcard" aria-pressed={k.id === project.brandKitId} onClick={() => use(k.id)}><KitDots kit={k} /><span>{k.name}</span></button>)}</div> : <p className="small muted">You have no brand systems yet. Save your colors and logo once, then use them in every video.</p>}
        {kit ? <p className="small muted">Its colors are in every color picker.</p> : null}
        <a className="btn btn-block" href="#/brand">{kits?.length ? 'Manage brand systems' : 'Create a brand system'}</a></Fold>}</div>
  </>;
}
function Clip({id,name}:{id:string;name:string}) {
  const { store } = useApp();
  const { state,scene,project } = useEditor();
  const task = useTask(), url=useAssetUrl(id);
  return url ? <div>
    <video style={{width:'100%'}} controls src={url}/>
    <button type="button" className="btn btn-block" disabled={task.busy} onClick={()=>void task.run(async ({signal})=>{
      const clip = await store.assets.get(id);
      if (!clip) throw Error('This clip was deleted. Choose a different one.');
      const layer = await videoLayer(store,project,name,clip.blob,id);
      if (signal.aborted || !state.getSnapshot().project.scenes.some(s=>s.id===scene.id)) {
        await store.assets.remove(layer.assetId); return;
      }
      state.addElements(scene.id,[layer]);
    })}>Add clip · {name}</button>
    {task.error && <p role="alert">{task.error}</p>}
    <a download={name} href={url}>Download {name}</a>
  </div> : null;
}
function Logo({ id, name, onPick }: { id: string; name: string; onPick: () => void }) {
  const url = useAssetUrl(id);
  return <button type="button" aria-label={`Add ${name}`} title={name} onClick={onPick}>{url ? <LogoImage src={url} alt="" /> : null}</button>;
}
/** Told in the pixels of a full HD frame, like the numbers on the canvas. */
function Place({ element: e }: { element: SceneElement }) {
  const { state, scene, project } = useEditor(); const frame = FRAME_SIZE[project.aspect]; const unit = 1080 / Math.min(frame.width, frame.height); const wide = frame.width * unit; const high = frame.height * unit;
  const set = (patch: Partial<SceneElement>) => state.updateElement(scene.id, e.id, patch, { key: `place:${e.id}:${Object.keys(patch)[0]}` });
  return <Fold title="Position & Size">
    <Dial label="Left" unit="px" max={Math.round(wide)} value={Math.max(0, e.x * wide)} onChange={(v) => set({ x: v / wide })} /><Dial label="Top" unit="px" max={Math.round(high)} value={Math.max(0, e.y * high)} onChange={(v) => set({ y: v / high })} />
    <Dial label="Width" unit="px" min={20} max={Math.round(wide)} value={e.w * wide} onChange={(v) => set(e.type === 'image' ? { w: v / wide, h: (e.h * v) / (e.w * wide) } : { w: v / wide })} />
    {e.type === 'image' ? null : <Dial label="Height" unit="px" min={2} max={Math.round(high)} value={e.h * high} onChange={(v) => set({ h: v / high })} />}</Fold>;
}

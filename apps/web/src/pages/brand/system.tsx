import type { BrandKit } from '@openheygen/contracts';
import {Fonts,Motion} from './identity.tsx';
import { BRAND, Button, EmptyState, IconButton, Notice } from '@openheygen/ui-theme';
import { ChevronDown, Palette, Plus, Shapes, Spline, Upload, X } from 'lucide-react';
import { useEffect, useRef, useState, type KeyboardEvent } from 'react';
import { go } from '../../router.ts';
import { useApp, useAssetUrl, useCollection } from '../../services.tsx';
import { cleanPicture, PICTURE_TYPES } from '../common/photo.ts';
import { draftProject, openNew, removeUnusedAssets } from '../common/projects.ts';
import { Loading, RenameForm } from '../common/ui.tsx';
import { useUndo } from '../common/undo.tsx';
import { useTask } from '../common/use-task.ts';
import { FrameArt, FRAMES } from './art.tsx';
import { LogoImage } from './logo-image.tsx';
import { BrandMedia } from './media.tsx';
import { Presenters } from './presenters.tsx';
import { download, fileName } from '../common/format.ts';
import { changeKit, copyKit } from './kits.ts';
import { MAX_COLORS, readable, ROLES } from './styles.ts';

const TABS = [['spec', 'Brand Spec'], ['assets', 'Assets'], ['logos', 'Logos'], ['motion', 'Motion'], ['avatars', 'Avatars']] as const;
type Tab = (typeof TABS)[number][0];
export function System({ id }: { id: string }) {
  const loaded = useCollection('brandKits'); const kit = loaded?.find(k => k.id === id);
  useEffect(() => { scrollTo(0, 0); }, []);
  if (!loaded) return <div className="pg"><Loading /></div>;
  if (!kit) return <div className="pg"><EmptyState icon={<Palette />} title="This brand system is not here" action={<a className="btn" href="#/brand">Go to brand systems</a>}>It may have been deleted, or made in another browser.</EmptyState></div>;
  return <Loaded kit={kit} />;
}
function Loaded({ kit }: { kit: BrandKit }) {
  const { store } = useApp(); const logo = useAssetUrl(kit.logoAssetId); const [tab, selectTab] = useState<Tab>(()=>TABS.find(([id])=>id===sessionStorage.getItem('brand-tab:' + kit.id))?.[0] ?? 'spec');
  const setTab = (value:Tab) => { selectTab(value); sessionStorage.setItem('brand-tab:' + kit.id, value); }; const [renaming, setRenaming] = useState(false);
  const task = useTask(); const undo = useUndo(); const tabs = useRef<HTMLDivElement>(null);
  useEffect(() => { document.title = `${kit.name} - ${BRAND.name}`; }, [kit.name]);
  /** Reads the system again first, so an undo that comes late changes its own part only. */
  const save = (patch: Partial<BrandKit> | ((now: BrandKit) => Partial<BrandKit>)) => changeKit(store,kit.id,patch);
  const step = (edit:'undo'|'redo') => void task.run(()=>changeKit(store,kit.id,edit));
  useEffect(()=>{
    const onKey = (e:globalThis.KeyboardEvent) => {
      if (!(e.ctrlKey || e.metaKey) || e.altKey || e.key.toLowerCase() !== 'z' || task.busy ||
        (e.target as HTMLElement)?.closest?.('input,textarea,select,[contenteditable],dialog')) return;
      e.preventDefault(); step(e.shiftKey ? 'redo' : 'undo');
    };
    addEventListener('keydown',onKey);
    return ()=>removeEventListener('keydown',onKey);
  });
  const setLogo = (file: File | undefined) => { if (file) void task.run(async () => {
    const made = await store.addAsset({ kind: 'image', name: `${kit.name} logo`, blob: await cleanPicture(file, { maxSide: 1024 }) }); const old = kit.logoAssetId;
    try { await save({ logoAssetId: made.id }); }
    catch(error) { await removeUnusedAssets(store,[made.id]); throw error; }
    if (old) await removeUnusedAssets(store, [old]);
  }); };
  const dropLogo = () => task.run(async () => { const old = kit.logoAssetId; await save({ logoAssetId: null }); undo.offer({ label: 'Removed the logo', key: 'logo', undo: async () => { const next = (await store.brandKits.get(kit.id))?.logoAssetId; await save({ logoAssetId: old }); if (next) await removeUnusedAssets(store, [next]); }, finish: () => removeUnusedAssets(store, old ? [old] : []) }); });
  const dropColor = (at: number) => task.run(async () => { const gone = kit.colors[at]!; await save((now) => ({ colors: now.colors.filter((_, i) => i !== at) })); undo.offer({ label: `Removed ${gone}`, key: `color-${at}`, undo: () => save((now) => ({ colors: now.colors.toSpliced(at, 0, gone) })) }); });
  const arrows = (e: KeyboardEvent) => {
    const step = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0; if (!step) return;
    const at = (TABS.findIndex(([t]) => t === tab) + step + TABS.length) % TABS.length; setTab(TABS[at]![0]); tabs.current?.querySelectorAll('button')[at]?.focus();
  };
  const upload = (label: string, small = false) => <label className={small ? 'by-small pg-file' : 'btn pg-file'}>{small ? null : <Upload size={15} aria-hidden="true" />}{label}<input type="file" className="sr-only" accept={PICTURE_TYPES.join(',')} disabled={task.busy} onChange={(e) => { setLogo(e.target.files?.[0]); e.target.value = ''; }} /></label>;

  return <div className="by"><header className="by-head"><span className="by-tile" style={{ background: kit.colors[0], color: readable(kit.colors[0] ?? '') }}>{logo ? <img src={logo} alt={`${kit.name} logo`} /> : <Shapes size={24} aria-hidden="true" />}</span>
    {renaming ? <RenameForm label="Name of the brand system" value={kit.name} back={() => document.querySelector<HTMLElement>('.by-head h1 button')} onSave={(name) => { setRenaming(false); void task.run(() => save({ name: name.slice(0, 80) })); }} onCancel={() => setRenaming(false)} /> : <h1><button type="button" title="Rename" aria-label={`${kit.name}, rename`} onClick={() => setRenaming(true)}>{kit.name}</button></h1>}
    <div className="by-end"><Button disabled={task.busy} onClick={() => void task.run(async () => { const copy = copyKit(kit); await store.brandKits.put(copy); go(`brand/${encodeURIComponent(copy.id)}`); })}>Make a copy</Button>
      <Button variant="primary" disabled={task.busy} title="Start a video with this system" onClick={() => void task.run(() => openNew(store, { ...draftProject({}), brandKitId: kit.id }))}>Use this System</Button></div></header>
    <p>Changes save automatically. Videos keep the version you chose until you update them in Studio.</p>
    <div className="by-history">
      <span role="status">Saved version {kit.revision ?? 1}</span>
      <Button disabled={task.busy || !kit.previous?.length} onClick={()=>step('undo')}>Undo edit</Button>
      <Button disabled={task.busy || !kit.following?.length} onClick={()=>step('redo')}>Redo edit</Button>
      <Button disabled={task.busy} onClick={()=>void task.run(async ({signal})=>{
        const { exportKit } = await import('./archive.ts');
        download(await exportKit(store,kit,signal),fileName(kit.name + '-v' + (kit.revision ?? 1), 'zip'));
      })}>Export kit ZIP</Button>
      <span className="small muted">Includes this version’s files and fonts. Portraits and permissions stay on this device.</span>
    </div>
    <div ref={tabs} className="by-tabs" role="tablist" aria-label="Parts of the system" onKeyDown={arrows}>{TABS.map(([value, label]) => <button key={value} type="button" role="tab" id={`by-${value}`} aria-selected={tab === value} aria-controls="by-panel" tabIndex={tab === value ? 0 : -1} onClick={() => setTab(value)}>{label}</button>)}</div>
    {task.error ? <Notice tone="danger">{task.error}</Notice> : null}
    <div id="by-panel" role="tabpanel" aria-labelledby={`by-${tab}`}>{tab === 'spec' ? <div className="by-body"><section className="by-spec" aria-label="Colors and fonts"><h2>Colors</h2>
      {kit.colors.map((c, i) => <Color key={`${i}-${kit.colors.length}`} itemKey={`color-${i}`} name={ROLES[i] ?? `Extra color ${i + 1 - ROLES.length}`} value={c} onSave={(next) => void task.run(() => save((now) => ({ colors: now.colors.map((x, j) => (j === i ? next : x)) })))} onRemove={kit.colors.length > 1 ? () => void dropColor(i) : undefined} />)}
      {kit.colors.length < MAX_COLORS ? <button type="button" className="by-color" onClick={() => void task.run(() => save((now) => ({ colors: [...now.colors, '#808080'] })))}><i><Plus size={15} aria-hidden="true" /></i><b>Add a new color</b></button> : null}
      <Fonts kit={kit} save={save}/></section>
      <section className="by-show" aria-label="Examples"><header><h2>Example frames</h2><span>01 · 16:9</span></header><ul>{FRAMES.map((f) => <li key={f.kind}><span className="by-frame"><FrameArt kind={f.kind} colors={kit.colors} logo={logo} /></span><p>{f.name}<span>{f.note}</span></p></li>)}</ul></section></div>
      : tab === 'assets' ? <BrandMedia key="assets" kit={kit}/>
        : tab === 'logos' ? <div className="by-pane"><h2>Primary Logo</h2><ul className="by-tiles"><li data-key="logo"><div className="by-pic">{logo ? <LogoImage src={logo} alt={`${kit.name} logo`} /> : upload('Upload')}</div><p>{logo ? 'Primary Logo' : 'PNG, JPEG or WebP. A see-through PNG works best.'}</p>
            {logo ? <div className="by-under">{upload('Replace logo', true)}<button type="button" className="by-small" disabled={task.busy} onClick={() => void dropLogo()}>Remove logo</button></div> : null}</li></ul>
          <h2>All Logos</h2><BrandMedia key="logos" kit={kit} logos/></div>
          : tab === 'avatars' ? <Presenters kit={kit} save={save}/>
          : <Motion kit={kit} save={save}/>}</div>
    {undo.bar}
  </div>;
}
/** Shows every step while the colour is being picked, and saves once when it is done. */
function Color({ itemKey, name, value, onSave, onRemove }: { itemKey: string; name: string; value: string; onSave: (c: string) => void; onRemove?: () => void }) {
  const [draft, setDraft] = useState(value); const input = useRef<HTMLInputElement>(null); const save = useRef(onSave); save.current = onSave;
  useEffect(() => setDraft(value), [value]);
  // React calls every step "change". The browser's own event comes once, when the picker is closed.
  useEffect(() => { const e = input.current; if (!e) return; const done = () => save.current(e.value); e.addEventListener('change', done); return () => e.removeEventListener('change', done); }, []);
  return <div data-key={itemKey} className="by-color"><i style={{ background: draft }} aria-hidden="true" /><span><b>{name}</b><small>{draft}</small></span><input ref={input} type="color" aria-label={`${name}, ${draft}`} value={draft} onChange={(e) => setDraft(e.target.value)} />{onRemove ? <IconButton label={`Remove ${name.toLowerCase()}`} onClick={onRemove}><X size={14} /></IconButton> : null}</div>;
}

import { LOGO_KINDS, type BrandKit, type BrandLogo, type LogoKind } from '@openheygen/contracts';
import { BRAND, Button, EmptyState, IconButton, Notice } from '@openheygen/ui-theme';
import { ChevronDown, Palette, Plus, Shapes, Sparkles, Star, Trash2, Upload, X } from 'lucide-react';
import { useEffect, useRef, useState, type KeyboardEvent } from 'react';
import { go } from '../../router.ts';
import { useApp, useAssetUrl, useCollection } from '../../services.tsx';
import { StubButton } from '../../stubs/ui.tsx';
import { inItem, useKeepFocus } from '../common/focus.ts';
import { cleanPicture, PICTURE_TYPES } from '../common/photo.ts';
import { draftProject, openNew, removeUnusedAssets } from '../common/projects.ts';
import { Loading, RenameForm } from '../common/ui.tsx';
import { useUndo } from '../common/undo.tsx';
import { useTask } from '../common/use-task.ts';
import { FrameArt, FRAMES } from './art.tsx';
import { copyKit, LOGOS } from './kits.ts';
import { MAX_COLORS, readable, ROLES } from './styles.ts';

const TABS = [['spec', 'Brand spec'], ['assets', 'Assets'], ['logos', 'Logos'], ['motion', 'Motion']] as const;
type Tab = (typeof TABS)[number][0];
export function System({ id }: { id: string }) {
  const kit = useCollection('brandKits')?.find((k) => k.id === id); const loaded = useCollection('brandKits');
  useEffect(() => { scrollTo(0, 0); }, []);
  if (!loaded) return <div className="pg"><Loading /></div>;
  if (!kit) return <div className="pg"><EmptyState icon={<Palette />} title="This brand system is not here" action={<a className="btn" href="#/brand">Go to brand systems</a>}>It may have been deleted, or made in another browser.</EmptyState></div>;
  return <Loaded kit={kit} />;
}
function Loaded({ kit }: { kit: BrandKit }) {
  const { store } = useApp(); const logo = useAssetUrl(kit.logos[0]?.assetId); const [tab, setTab] = useState<Tab>('spec'); const [renaming, setRenaming] = useState(false);
  const task = useTask(); const undo = useUndo(); const keep = useKeepFocus(); const tabs = useRef<HTMLDivElement>(null);
  useEffect(() => { document.title = `${kit.name} - ${BRAND.name}`; }, [kit.name]);
  /** Reads the system again first, so an undo that comes late changes its own part only. */
  const save = async (patch: Partial<BrandKit> | ((now: BrandKit) => Partial<BrandKit>)) => { const now = await store.brandKits.get(kit.id) ?? kit; await store.brandKits.put({ ...now, ...(typeof patch === 'function' ? patch(now) : patch) }); };
  const setLogo = (kind: LogoKind, file: File) => task.run(async () => {
    const { id: assetId } = await store.addAsset({ kind: 'image', name: `${kit.name} ${LOGOS[kind].name.toLowerCase()}`, blob: await cleanPicture(file, { maxSide: 1024 }) }); let old: BrandLogo | undefined;
    await save(({ logos }) => { old = logos.find((l) => l.kind === kind); return { logos: old ? logos.map((l) => (l === old ? { kind, assetId } : l)) : [...logos, { kind, assetId }] }; });
    keep(() => inItem(`logo-${kind}`)); if (old) await removeUnusedAssets(store, [old.assetId]);
  });
  const makeMain = (kind: LogoKind) => task.run(() => save(({ logos }) => ({ logos: logos.toSorted((a, b) => Number(b.kind === kind) - Number(a.kind === kind)) })));
  const dropLogo = (gone: BrandLogo) => task.run(async () => {
    const at = kit.logos.findIndex((l) => l.kind === gone.kind); await save(({ logos }) => ({ logos: logos.filter((l) => l.kind !== gone.kind) }));
    undo.offer({ label: `Removed the ${LOGOS[gone.kind].name.toLowerCase()}`, key: `logo-${gone.kind}`, finish: () => removeUnusedAssets(store, [gone.assetId]), undo: async () => {
      let next: BrandLogo | undefined; await save(({ logos }) => { next = logos.find((l) => l.kind === gone.kind); return { logos: logos.filter((l) => l !== next).toSpliced(at, 0, gone) }; });
      if (next) await removeUnusedAssets(store, [next.assetId]);
    } });
  });
  const dropColor = (at: number) => task.run(async () => { const gone = kit.colors[at]!; await save((now) => ({ colors: now.colors.filter((_, i) => i !== at) })); undo.offer({ label: `Removed ${gone}`, key: `color-${at}`, undo: () => save((now) => ({ colors: now.colors.toSpliced(at, 0, gone) })) }); });
  const arrows = (e: KeyboardEvent) => {
    const step = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0; if (!step) return;
    const at = (TABS.findIndex(([t]) => t === tab) + step + TABS.length) % TABS.length; setTab(TABS[at]![0]); tabs.current?.querySelectorAll('button')[at]?.focus();
  };

  return <div className="by"><header className="by-head"><span className="by-tile" style={{ background: kit.colors[0], color: readable(kit.colors[0] ?? '') }}>{logo ? <img src={logo} alt={`${kit.name} logo`} /> : <Shapes size={24} aria-hidden="true" />}</span>
    {renaming ? <RenameForm label="Name of the brand system" value={kit.name} back={() => document.querySelector<HTMLElement>('.by-head h1 button')} onSave={(name) => { setRenaming(false); void task.run(() => save({ name: name.slice(0, 80) })); }} onCancel={() => setRenaming(false)} /> : <h1><button type="button" title="Rename" aria-label={`${kit.name}, rename`} onClick={() => setRenaming(true)}>{kit.name}</button></h1>}
    <div className="by-end"><Button disabled={task.busy} onClick={() => void task.run(async () => { const copy = copyKit(kit); await store.brandKits.put(copy); go(`brand/${encodeURIComponent(copy.id)}`); })}>Make a copy</Button>
      <Button variant="primary" disabled={task.busy} title="Start a video with this system" onClick={() => void task.run(() => openNew(store, { ...draftProject({}), brandKitId: kit.id }))}>Use this system</Button></div></header>
    <p>Set the colours and the logos here once. The studio offers them in every video that uses this system.</p>
    <div ref={tabs} className="by-tabs" role="tablist" aria-label="Parts of the system" onKeyDown={arrows}>{TABS.map(([value, label]) => <button key={value} type="button" role="tab" id={`by-${value}`} aria-selected={tab === value} aria-controls="by-panel" tabIndex={tab === value ? 0 : -1} onClick={() => setTab(value)}>{label}</button>)}</div>
    {task.error ? <Notice tone="danger">{task.error}</Notice> : null}
    <div id="by-panel" role="tabpanel" aria-labelledby={`by-${tab}`}>{tab === 'spec' ? <div className="by-body"><section className="by-spec" aria-label="Colours and fonts"><h2>Colours</h2>
      {kit.colors.map((c, i) => <Color key={`${i}-${kit.colors.length}`} itemKey={`color-${i}`} name={ROLES[i] ?? `Extra colour ${i + 1 - ROLES.length}`} value={c} onSave={(next) => void task.run(() => save((now) => ({ colors: now.colors.map((x, j) => (j === i ? next : x)) })))} onRemove={kit.colors.length > 1 ? () => void dropColor(i) : undefined} />)}
      {kit.colors.length < MAX_COLORS ? <button type="button" className="by-color" onClick={() => void task.run(() => save((now) => ({ colors: [...now.colors, '#808080'] })))}><i><Plus size={15} aria-hidden="true" /></i><b>Add a new colour</b></button> : null}
      <h2>Fonts</h2>{['Body', 'Label', 'Title'].map((use) => <div key={use} className="by-font">{use}<StubButton stub="brand-fonts" aria-label={`Font for ${use.toLowerCase()} text`}>Figtree<ChevronDown size={14} aria-hidden="true" /></StubButton></div>)}</section>
      <section className="by-show" aria-label="Examples"><header><h2>Example frames</h2><span>16:9</span></header><ul>{FRAMES.map((f) => <li key={f.kind}><span className="by-frame"><FrameArt kind={f.kind} colors={kit.colors} logo={logo} /></span><p>{f.name}<span>{f.note}</span></p></li>)}</ul></section></div>
      : tab === 'assets' ? <ul className="by-tiles"><li><div className="by-pic"><StubButton stub="brand-assets" className="btn"><Plus size={15} aria-hidden="true" />Upload</StubButton></div></li></ul>
        : tab === 'logos' ? <div className="by-pane"><h2>Main logo</h2><ul className="by-tiles"><li><div className="by-pic" data-logo={kit.logos[0]?.kind}>{logo ? <img src={logo} alt={`${kit.name} logo`} /> : <LogoFile label="Upload logo" disabled={task.busy} onPick={(f) => void setLogo('standard', f)} />}</div><p>{kit.logos[0] ? LOGOS[kit.logos[0].kind].name : 'PNG, JPEG or WebP. A see-through PNG works best.'}</p></li></ul>
          <h2>All logos</h2><ul className="by-tiles">{LOGO_KINDS.map((kind) => { const at = kit.logos.findIndex((l) => l.kind === kind); const own = kit.logos[at]; return <LogoTile key={kind} kind={kind} logo={own} main={at === 0} busy={task.busy} onPick={(f) => void setLogo(kind, f)} onMain={() => void makeMain(kind)} onRemove={() => own && void dropLogo(own)} />; })}</ul></div>
          : <div className="by-empty"><div aria-hidden="true"><i><Sparkles size={26} /></i><i><Sparkles size={34} /></i><i><Sparkles size={26} /></i></div><p>Openings, endings and moving titles will be kept here.</p><StubButton stub="brand-motion" className="btn">What is missing</StubButton></div>}</div>
    {undo.bar}
  </div>;
}
function LogoFile({ label, icon, disabled, onPick }: { label: string; /** Only the picture, for a tight place. */ icon?: boolean; disabled: boolean; onPick: (file: File) => void }) {
  return <label className={`${icon ? 'icon-btn' : 'btn'} pg-file`} title={icon ? label : undefined}><Upload size={15} aria-hidden="true" />{icon ? null : 'Upload'}<input type="file" className="sr-only" aria-label={label} accept={PICTURE_TYPES.join(',')} disabled={disabled} onChange={(e) => { const file = e.target.files?.[0]; if (file) onPick(file); e.target.value = ''; }} /></label>;
}
function LogoTile({ kind, logo, main, busy, onPick, onMain, onRemove }: { kind: LogoKind; logo: BrandLogo | undefined; main: boolean; busy: boolean; onPick: (file: File) => void; onMain: () => void; onRemove: () => void }) {
  const url = useAssetUrl(logo?.assetId); const { name, note } = LOGOS[kind]; const lower = name.toLowerCase();
  return <li data-key={`logo-${kind}`}><div className="by-pic" data-logo={logo && kind}>{logo ? url ? <img src={url} alt={name} /> : null : <LogoFile label={`Upload ${lower}`} disabled={busy} onPick={onPick} />}</div><p><b>{name}</b><br />{note}</p>
    {logo ? <div className="by-acts"><IconButton label={main ? `${name} is the main logo` : `Make ${lower} the main logo`} aria-pressed={main} aria-disabled={busy} onClick={() => { if (!main && !busy) onMain(); }}><Star size={15} /></IconButton><LogoFile icon label={`Replace ${lower}`} disabled={busy} onPick={onPick} /><IconButton label={`Remove ${lower}`} disabled={busy} onClick={onRemove}><Trash2 size={15} /></IconButton></div> : null}</li>;
}
/** Shows every step while the colour is being picked, and saves once when it is done. */
function Color({ itemKey, name, value, onSave, onRemove }: { itemKey: string; name: string; value: string; onSave: (c: string) => void; onRemove?: () => void }) {
  const [draft, setDraft] = useState(value); const input = useRef<HTMLInputElement>(null); const save = useRef(onSave); save.current = onSave;
  useEffect(() => setDraft(value), [value]);
  // React calls every step "change". The browser's own event comes once, when the picker is closed.
  useEffect(() => { const e = input.current; if (!e) return; const done = () => save.current(e.value); e.addEventListener('change', done); return () => e.removeEventListener('change', done); }, []);
  return <div data-key={itemKey} className="by-color"><i style={{ background: draft }} aria-hidden="true" /><span><b>{name}</b><small>{draft}</small></span><input ref={input} type="color" aria-label={`${name}, ${draft}`} value={draft} onChange={(e) => setDraft(e.target.value)} />{onRemove ? <IconButton label={`Remove ${name.toLowerCase()}`} onClick={onRemove}><X size={14} /></IconButton> : null}</div>;
}

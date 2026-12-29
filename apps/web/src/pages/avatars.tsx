import { TwinStudio } from './avatars/twins/screen.tsx';
import { Permissions } from './avatars/permissions.tsx';
import type { Avatar } from '@openheygen/contracts';
import { checkPermission, hasConsent, permitted } from '@openheygen/studio-core';
import { AudioLines } from 'lucide-react';
import { Favorite, searchPeople, useFavorites } from './avatars/library.tsx';
import { VoiceDialog } from './voices/dialog.tsx';
import { Chip, EmptyState, Modal, Notice } from '@openheygen/ui-theme';
import { Camera, ArrowLeft, Clapperboard, LayoutGrid, List as ListIcon, SlidersHorizontal, ImagePlus, Pencil, Plus, ScanFace, Shirt, ShieldCheck, Sparkles, Trash2, Video } from 'lucide-react';
import { lazy, Suspense, useState } from 'react';
import { go, useRoute } from '../router.ts';
import { useApp, useCollection, useProjects } from '../services.tsx';
import { PublicAvatars } from './avatars/public.tsx';
import { identity } from './avatars/appearance.ts';
import { EditAppearance } from './avatars/edit-appearance.tsx';
import { Switch } from './creative/drop.tsx';
import { AvatarLook } from './avatars/looks.tsx';
import { Confirm, Photo } from './avatars/confirm.tsx';
import { BASIS } from './avatars/consent.tsx';
import { CreateAvatar, type FirstVideo } from './avatars/create-avatar.tsx';
import { Guide } from './avatars/guide.tsx';
import { Pop } from './avatars/pop.tsx';
import { PillTabs, Sheet, useTitle } from './avatars/sheet.tsx';
import { CardMenu } from './common/card-menu.tsx';
import { plural } from './common/format.ts';
import { draftProject, openNew, removeUnusedAssets } from './common/projects.ts';
import { parseScript } from './common/script-text.ts';
import { Loading, RenameForm, SearchBox } from './common/ui.tsx';
import { useUndo } from './common/undo.tsx';
import { useTask } from './common/use-task.ts';

export default function Avatars() {
  const { store } = useApp(); const avatars = useCollection('avatars'); const wanted = useRoute().query.get('new'); const undo = useUndo();
  if (wanted === 'twin') return <TwinStudio />;
  const start = (a: Avatar, { script, voice }: FirstVideo) => openNew(store, draftProject({ title: `Video with ${a.name}`, avatarId: a.id, voice:voice ?? a.voice, scripts: parseScript(script) }));
  return <>{!wanted && !avatars ? <Loading /> : wanted
    ? <Create key={wanted} startsVideo={wanted === 'video'} begin={wanted === 'generate' ? 'generate' : wanted === 'frame' || wanted === 'camera' ? wanted : 'first'} onSaved={(a, first) => { if (wanted === 'video' || first.script || first.voice) return start(a, first); go('avatars'); }} />
    : <List avatars={avatars!} onStart={(a) => start(a, { script: '', voice: null })} offerUndo={undo.offer} />}{undo.bar}</>;
}
function Create(rest: { startsVideo: boolean; begin: 'first' | 'generate' | 'frame' | 'camera'; onSaved: (a: Avatar, first: FirstVideo) => void | Promise<void> }) {
  useTitle('New avatar');
  return <div className="mk-page"><a className="mk-leave" href="#/avatars"><ArrowLeft size={16} aria-hidden="true" />Back to avatars</a><h1 className="sr-only">New avatar</h1><CreateAvatar withScript {...rest} /></div>;
}
const CompareLooks = lazy(() => import('./avatars/compare-looks.tsx'));
function List({ avatars, onStart, offerUndo }: { avatars: Avatar[]; onStart: (a: Avatar) => Promise<void>; offerUndo: ReturnType<typeof useUndo>['offer'] }) {
  const { store } = useApp(); const projects = useProjects(); const [look,setLook]=useState<Avatar|null>(null);
  const { id, query: params } = useRoute();
  const requested = params.get('tab');
  const tab = id ? 'mine' : requested === 'how' ? 'how' : requested === 'public' || (!avatars.length && !requested) ? 'public' : 'mine';
  const [query, setQuery] = useState('');
  const [view, setView] = useState<'Grid' | 'List'>('Grid');
  const [comparing, compare] = useState(false);
  const [editing, setEditing] = useState<Avatar | null>(null);
  const selected = avatars.find(a => a.id === id);
  const [voiceFor, setVoiceFor] = useState<Avatar | null>(null);
  const favorites = useFavorites();
  const [review, setReview] = useState(false);
  const groups = new Map<string, Avatar[]>();
  for (const avatar of avatars) {
    const key = identity(avatar);
    const group = groups.get(key) ?? [];
    if (avatar.id === key) group.unshift(avatar);
    else group.push(avatar);
    groups.set(key, group);
  }
  const saved = (a: Avatar) => { setQuery(''); go('avatars/' + encodeURIComponent(a.id)); };
  const [confirming, setConfirming] = useState<Avatar | null>(null); const [renaming, setRenaming] = useState<string | null>(null);
  const task = useTask(); const text = selected ? '' : query.trim().toLowerCase();
  const filtered = searchPeople(avatars, text).filter(favorites.matches);
  const shown = selected ? groups.get(identity(selected))! : text || favorites.only ? filtered : [...groups.values()].map(g => g[0]!);
  const verified = async (a: Avatar) => {
    const current = await store.avatars.get(a.id);
    if (!current || !hasConsent(current) || current.photoAssetId !== a.photoAssetId ||
        current.consent.attestedAt !== a.consent.attestedAt) throw Error('Permission changed. Reload and review the avatar.');
    await checkPermission(store,a);
    return current;
  };
  const pick = (a: Avatar) => { if (hasConsent(a)) void task.run(async () => onStart(await verified(a))); else setConfirming(a); };
  const edit = (a: Avatar, action: typeof setEditing) => {
    if (!permitted(a, 'derive')) {
      setReview(true);
      return;
    }
    void task.run(async () => {
      const current = await verified(a);
      await checkPermission(store, current, 'derive');
      action(current);
    });
  };
  const remove = (a: Avatar) => task.run(async () => {
    const uses = projects?.filter((p) => p.scenes.some((s) => s.avatarId === a.id)).length ?? 0;
    await store.avatars.remove(a.id);
    if (selected?.id === a.id) {
      const other = groups.get(identity(a))?.find(v => v.id !== a.id);
      if (other) saved(other);
      else go('avatars');
    }
    offerUndo({ label: `Deleted "${a.name}"${uses ? `. ${plural(uses, 'project')} used it and will need another avatar` : ''}`, key: a.id, undo: () => store.avatars.put(a), finish: () => removeUnusedAssets(store, [a.photoAssetId]) });
  });
  return <Sheet title={selected ? selected.name : 'Avatars'} intro={selected ? 'Switch looks, refine the portrait or start a video.' : 'Choose a presenter to start a new video.'}>
    {selected && comparing && <Suspense fallback={<p role="status">Opening comparison…</p>}>
      <CompareLooks key={selected.id} selected={selected} group={shown} close={() => compare(false)}
        edit={a => { compare(false); edit(a, setEditing); }}/>
    </Suspense>}
    {review && <Permissions close={() => setReview(false)} />}
    {selected ? <div className="ppl-details">
      <a href="#/avatars" className="ppl-pill"><ArrowLeft size={16} /> All avatars</a>
      {hasConsent(selected) && shown.some(a => a.id !== selected.id && hasConsent(a)) &&
        <button className="ppl-pill" onClick={() => compare(true)}>Compare looks</button>}
      {permitted(selected, 'derive') ? <>
        <button className="ppl-pill" onClick={() => edit(selected, setEditing)}><SlidersHorizontal size={15}/>Edit appearance</button>
        <button className="ppl-pill" onClick={() => edit(selected, setLook)}><Plus size={15}/>Add a look</button>
      </> : <button className="ppl-pill" onClick={() => setReview(true)}>Review permission to edit looks</button>}
      <button className="ppl-pill" onClick={() => hasConsent(selected) ? setVoiceFor(selected) : setConfirming(selected)}><AudioLines size={15}/>Default voice{selected.voice && ' · ' + selected.voice.name}</button>
      <button className="ppl-pill" onClick={() => setReview(true)}><ShieldCheck size={15}/>Permissions</button>
      <button className="btn btn-primary" onClick={() => pick(selected)}><Clapperboard size={15}/>Use in a video</button>
    </div> : <div className="ppl-bar"><PillTabs label="Show" value={tab} onChange={v => { setQuery(''); go('avatars?tab=' + v); }} options={[{ value: 'mine', label: 'My Avatars' }, { value: 'public', label: 'Public Avatars' }, { value: 'how', label: 'Portrait guide' }]} />
      {tab === 'mine' ? <SearchBox label="Search avatars" value={query} onChange={setQuery} /> : null}
      {tab === 'mine' && favorites.filter}
      {tab !== 'how' && <Switch label="View" className="dr-small" value={view} onChange={setView} options={[{ value:'Grid', label:'', name:'Grid', icon:LayoutGrid },{ value:'List', label:'', name:'List', icon:ListIcon }]} />}
      <button className="ppl-pill" onClick={() => setReview(true)}><ShieldCheck size={15}/>Permissions</button>
      <Pop label="New avatar" className="ppl-pill" trigger={<><Plus size={16} aria-hidden="true" />New avatar</>}>{() => <div className="ppl-menu">
        <a href="#/avatars?new=1"><ImagePlus size={18} aria-hidden="true" />Upload a photo</a><a href="#/avatars?new=generate"><Sparkles size={18} aria-hidden="true" />Generate a person</a>
        <a href="#/avatars?new=camera"><Camera size={18} aria-hidden="true" />Use webcam</a>
        <a href="#/avatars?new=frame"><Video size={18} aria-hidden="true" />Use a video frame</a>
        <a href="#/avatars?new=twin"><ScanFace size={18} aria-hidden="true" />Train a digital twin</a></div>}</Pop></div>}
    {task.error ? <Notice tone="danger">{task.error}</Notice> : null}
    {id && !selected && <Notice tone="warn">This avatar is unavailable in this browser.</Notice>}
    {tab === 'how' ? <Guide /> : tab === 'public' ?
      <div className="cw ppl-public"><PublicAvatars list={view === 'List'} onPick={id => go('avatars/' + encodeURIComponent(id))} /></div> :
      <ul className={'ppl-grid' + (!selected && view === 'List' ? ' ppl-list' : '')}>{text || favorites.only || selected ? null : <li className="ppl-new"><a href="#/avatars?new=1"><i><Plus size={24} aria-hidden="true" /></i><span>Add an avatar</span></a></li>}
      {(text || favorites.only) && !shown.length ? <li className="ppl-fill"><EmptyState icon={<ScanFace />} title="No avatars match">{favorites.only ? 'Star an avatar to keep it here.' : 'Try another name.'}</EmptyState></li> : shown.map((a) => { const confirmed = hasConsent(a); return <li key={a.id} data-key={a.id} className="ppl-card" aria-current={selected?.id === a.id || undefined}>
        <button type="button" className="ppl-photo" aria-label={confirmed ? `New video with ${a.name}` : `Confirm permission for ${a.name}`} onClick={() => pick(a)}><Photo avatar={a} /></button>
        <div className="ppl-name">{renaming === a.id ? <RenameForm label="Avatar name" value={a.name} onCancel={() => setRenaming(null)} onSave={(name) => void task.run(async () => { const current = await store.avatars.get(a.id); if (!current) throw Error('The avatar was removed.'); await store.avatars.put({ ...current, name }); setRenaming(null); })} /> : <b title={a.name}>{a.name}</b>}
          {confirmed ? <small>{BASIS[a.consent.basis].label}</small> : <Chip tone="warn">Needs confirmation</Chip>}</div>
        <Favorite person={a} />
        {selected?.id === a.id ? <span className="ppl-looks">Selected</span> :
          <a className="ppl-looks" href={'#/avatars/' + encodeURIComponent(a.id)} onClick={() => setQuery('')}>
            {selected ? 'Select look' : plural(groups.get(identity(a))!.length, 'look')}
          </a>}
        <CardMenu name={a.name} className="ppl-more" actions={[
          confirmed ? { label: 'New video', icon: Clapperboard, onSelect: () => pick(a) } : { label: 'Confirm permission', icon: ShieldCheck, onSelect: () => pick(a) },
          ...(permitted(a, 'derive') ? [
            { label: 'Edit appearance', icon: SlidersHorizontal, onSelect: () => edit(a, setEditing) },
            { label: 'Add a look', icon: Shirt, onSelect: () => edit(a, setLook) },
          ] : [{ label: 'Review edit permission', icon: ShieldCheck, onSelect: () => setReview(true) }]),
          { label: 'Rename', icon: Pencil, onSelect: () => setRenaming(a.id) },
          { label: 'Delete', icon: Trash2, danger: true, onSelect: () => void remove(a) },
        ]} />
      </li>; })}</ul>}
    {voiceFor && <VoiceDialog open value={voiceFor.voice ?? null} onClose={() => setVoiceFor(null)} onPick={voice => {
      setVoiceFor(null);
      void task.run(async () => store.avatars.put({ ...await verified(voiceFor), voice }));
    }} />}
    {editing && <EditAppearance avatar={editing} close={() => setEditing(null)} onSaved={saved}/>}
    {look&&<AvatarLook avatar={look} onSaved={saved} close={()=>setLook(null)}/>}
    <Modal title="Confirm permission" open={confirming !== null} onClose={() => setConfirming(null)} width={1012} bare>{confirming ? <Confirm key={confirming.id} avatar={confirming} onDone={() => setConfirming(null)} /> : null}</Modal>
  </Sheet>;
}

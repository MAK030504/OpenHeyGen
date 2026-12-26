import type { Aspect } from '@openheygen/contracts';
import { buildSrt } from '@openheygen/studio-core';
import { Button, IconButton, Modal, Notice } from '@openheygen/ui-theme';
import { ArrowLeft, Captions, ChevronDown, CloudAlert, CloudCheck, CloudUpload, Copy, Image, Languages, Menu, Palette, Pencil, Redo2, Sparkles, Trash2, Undo2 } from 'lucide-react';
import { CoverPicker } from './cover-picker.tsx';
import { useState } from 'react';
import { download, fileName } from '../pages/common/format.ts';
import { duplicateProject, openNew, projectAssetIds, removeUnusedAssets } from '../pages/common/projects.ts';
import { ASPECTS } from '../pages/common/ui.tsx';
import { messageOf } from '../pages/common/use-task.ts';
import { go } from '../router.ts';
import { useApp, useCollection } from '../services.tsx';
import { useEditor } from './context.tsx';
import type { Generator } from './generator.tsx';
import { MenuItem, Popover } from './menu.tsx';
import type { SaveStatus } from './state.ts';
import { PlayButton } from './strip.tsx';

const SAVED: Record<SaveStatus, { text: string; icon: typeof CloudCheck }> = {
  saved: { text: 'Saved', icon: CloudCheck }, unsaved: { text: 'Saving', icon: CloudUpload }, saving: { text: 'Saving', icon: CloudUpload }, failed: { text: 'Not saved', icon: CloudAlert },
};

export function TopBar({ generator, onGenerate }: { generator: Generator; onGenerate: () => void }) {
  const { state, snap, project, live, setView, player, sceneIndex } = useEditor(); const { store, toast } = useApp(); const kits = useCollection('brandKits');
  const [cover, setCover] = useState<{ index: number; time: number } | null>(null);
  const [deleting, setDeleting] = useState(false); const [leaving, setLeaving] = useState<string | null>(null);
  const aspect = ASPECTS.find((a) => a.value === project.aspect)!; const kit = kits?.find((k) => k.id === project.brandKitId);
  const { text, icon: SaveIcon } = snap.conflict ? SAVED.failed : SAVED[snap.save];
  const leave = (path: string) => (generator.busy ? setLeaving(path) : go(path));
  const rename = () => { setView('script'); requestAnimationFrame(() => { const el = document.querySelector<HTMLTextAreaElement>('#ed-title'); el?.focus(); el?.select(); }); };
  const duplicate = () => state.flush().then(() => openNew(store, duplicateProject(project))).catch((e: unknown) => toast(messageOf(e)));
  const captions = () => {
    const srt = buildSrt(live);
    if (!srt) { toast('There are no words to caption yet. Write a script first.'); return; }
    download(new Blob([srt], { type: 'application/x-subrip' }), fileName(project.title, 'srt'));
    if (live.scenes.some((s) => !s.take)) toast('Some scenes are not generated yet, so their caption timing is estimated.');
  };
  const remove = async () => {
    generator.cancel();
    try { await state.abandon(); await store.projects.remove(project.id); await removeUnusedAssets(store, projectAssetIds(project)); go('projects'); } catch (e) { toast(messageOf(e)); }
  };
  return <header className="ed-top">
    <IconButton label="Back to projects" onClick={() => leave('projects')}><ArrowLeft size={18} /></IconButton>
    <Popover menu label="Project menu" className="icon-btn" trigger={<Menu size={18} />}>{(close) => <>
      <MenuItem icon={<Pencil size={15} />} onClick={() => { close(); rename(); }}>Rename</MenuItem>
      <MenuItem icon={<Copy size={15} />} onClick={() => { close(); if (generator.busy) toast('Wait for the current work to finish, then duplicate.'); else void duplicate(); }}>Duplicate</MenuItem>
      <MenuItem icon={<Captions size={15} />} onClick={() => { close(); captions(); }}>Export captions (SRT)</MenuItem>
      <MenuItem icon={<Image size={15} />} onClick={() => {
        close();
        player.pause();
        setCover({ index: sceneIndex, time: player.getSnapshot().time });
      }}>Choose cover image</MenuItem>
      <MenuItem icon={<Trash2 size={15} />} danger onClick={() => { close(); setDeleting(true); }}>Delete project</MenuItem>
    </>}</Popover>
    <div className="ed-top-mid">
      <button type="button" className="ed-top-title" title="Rename project" onClick={rename}>{project.title || 'Untitled video'}</button>
      <i className="ed-rule" aria-hidden="true" />
      <Popover menu label={`Video shape: ${aspect.name}`} className="ed-drop" trigger={<><aspect.icon size={16} />{project.aspect}<ChevronDown size={14} /></>}>{(close) => <>{ASPECTS.map((a) =>
        <MenuItem key={a.value} icon={<a.icon size={15} />} checked={a.value === project.aspect} onClick={() => { state.update((p) => (p.aspect === a.value ? p : { ...p, aspect: a.value as Aspect })); close(); }}>{a.name} {a.value}</MenuItem>)}</>}</Popover>
      <Popover menu label={`Brand: ${kit?.name ?? 'none'}`} className="ed-drop" trigger={<><Palette size={16} /><span className="ed-drop-text">{kit?.name ?? 'Brand'}</span><ChevronDown size={14} /></>}>{(close) => <>
        <MenuItem checked={!kit} onClick={() => { state.update((p) => ({ ...p, brandKitId: null })); close(); }}>No brand kit</MenuItem>
        {kits?.map((k) => <MenuItem key={k.id} checked={k.id === kit?.id} icon={<span className="ed-kit">{k.colors.slice(0, 3).map((c, i) => <i key={i} style={{ background: c }} />)}</span>} onClick={() => { state.update((p) => ({ ...p, brandKitId: k.id })); close(); }}>{k.name}</MenuItem>)}
        <p className="ed-pop-note small muted">Adds your colours to every colour picker and your logo to Elements.</p>
        <MenuItem icon={<Pencil size={15} />} onClick={() => { close(); leave('brand'); }}>{kits?.length ? 'Manage brand kits' : 'Create a brand kit'}</MenuItem>
      </>}</Popover>
      <IconButton label="Make a translated copy" onClick={() => leave(`translate?project=${encodeURIComponent(project.id)}`)}><Languages size={17} /></IconButton>
      <span className={`ed-saved small ${snap.save === 'failed' || snap.conflict ? 'bad' : 'muted'}`} role="status"><SaveIcon size={15} aria-hidden="true" />{text}</span>
      {snap.save === 'failed' && !snap.conflict ? <Button onClick={() => void state.flush()}>Save again</Button> : null}
      <i className="ed-rule" aria-hidden="true" />
      <IconButton label="Undo" disabled={!snap.canUndo} onClick={() => state.undo()}><Undo2 size={17} /></IconButton>
      <IconButton label="Redo" disabled={!snap.canRedo} onClick={() => state.redo()}><Redo2 size={17} /></IconButton>
    </div>
    <div className="ed-top-end"><PlayButton className="icon-btn outlined" size={16} /><Button variant="primary" className="ed-gen-btn" onClick={onGenerate}><Sparkles size={15} />{generator.label ?? 'Generate'}</Button></div>

    <Modal title="Choose cover image" width={680} open={cover !== null} onClose={() => setCover(null)}>
      {cover && <CoverPicker project={project} initial={cover} />}
    </Modal>
    <Modal title="Delete this project?" open={deleting} onClose={() => setDeleting(false)}>
      <p>"{project.title}" and the voices and scenes made for it will be deleted from this browser. This cannot be undone. Videos you already exported are kept.</p>
      <div className="ed-row ed-end"><Button onClick={() => setDeleting(false)}>Keep it</Button><Button className="btn-danger" onClick={() => void remove()}>Delete project</Button></div>
    </Modal>
    <Modal title="Leave while work is running?" open={leaving !== null} onClose={() => setLeaving(null)}>
      <Notice tone="warn">Leaving stops the current scene or export. Finished scenes are kept. A scene that was already sent may still be charged by your AI source.</Notice>
      <div className="ed-row ed-end"><Button onClick={() => { generator.cancel(); go(leaving ?? 'projects'); }}>Stop and leave</Button><Button variant="primary" onClick={() => setLeaving(null)}>Stay here</Button></div>
    </Modal>
  </header>;
}

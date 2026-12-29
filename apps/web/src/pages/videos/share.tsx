import { checkShare } from '../watch/host.ts';
import { Published } from '../watch/published.tsx';
import type { ExportedVideo, Project } from '@openheygen/contracts';
import { Button, Modal, Notice } from '@openheygen/ui-theme';
import { useEffect, useMemo, useState } from 'react';
import { go } from '../../router.ts';
import { useApp, useCollection, useProjects } from '../../services.tsx';
import { download, fileName } from '../common/format.ts';
import { useTask } from '../common/use-task.ts';
import { exportProject, importProject, parseProjectFile } from '../projects/project-file.ts';
import { extension } from './file.ts';
import './sharing.css';

const limit = 1_000_000;
export async function portableLink(file: Blob, kind: 'clip' | 'copy', title: string, address: string) {
  if (!file.size || file.size > limit) throw Error('This file is too large for a link. Send the file instead.');
  const bytes = new Uint8Array(await file.arrayBuffer());
  let raw = '';
  for (let i = 0; i < bytes.length; i += 24576) raw += String.fromCharCode(...bytes.subarray(i, i + 24576));
  const payload = btoa(raw).replaceAll('+','-').replaceAll('/','_').replace(/=+$/, '');
  const url = new URL(address);
  url.username = ''; url.password = ''; url.search = '';
  url.hash = '#/' + (kind === 'copy' ? 'projects' : 'watch') + '?' + new URLSearchParams({
    [kind]: payload, title: title.slice(0, 150), type: file.type.split(';')[0]!
  });
  return url.href;
}
export function unpack(value: string, type: string) {
  if (!value.length || value.length > Math.ceil(limit * 4 / 3) || !/^[\w-]+$/.test(value)) throw Error('Invalid or incomplete share link.');
  if (!['video/mp4', 'video/webm', 'application/json'].includes(type)) throw Error('Unsupported shared format.');
  const raw = atob(value.replaceAll('-', '+').replaceAll('_', '/'));
  return new Blob([Uint8Array.from(raw, c => c.charCodeAt(0))], { type });
}

export function SharedCopy({ payload }: { payload: string }) {
  const { store, toast } = useApp();
  const task = useTask();
  return <div className="ov-stack">
    <strong>Someone sent an editable project</strong>
    <p>Only open projects from people you trust. This creates an independent copy in this browser.</p>
    <div className="pg-row">
      <Button variant="primary" disabled={task.busy} onClick={() => void task.run(async () => {
        const text = await unpack(payload, 'application/json').text();
        const { project } = parseProjectFile(text);
        if (!confirm('Import “' + project.title + '” and its media?')) return;
        const result = await importProject(store, text);
        if (result.unconfirmed.length) toast('Confirm permission for imported portraits under Avatars.');
        go('studio/' + result.project.id);
      })}>Import a copy</Button>
      <a href="#/projects">Dismiss</a>
    </div>
    {task.error && <Notice tone="danger">{task.error}</Notice>}
  </div>;
}

export function SharedClip({ payload, type, title }: { payload: string; type: string; title: string }) {
  const { store } = useApp(); const task = useTask();
  const [url, set] = useState('');
  const clip = useMemo(() => {
    try { if (type.startsWith('video/')) return unpack(payload, type); } catch { /* invalid payload */ }
  }, [payload, type]);
  useEffect(() => {
    if (!clip) return;
    const next = URL.createObjectURL(clip); set(next);
    return () => URL.revokeObjectURL(next);
  }, [clip]);
  const [duration, measure] = useState(0);
  if (!clip) return <Notice tone="danger">Invalid video link. Ask for the original file.</Notice>;
  return <div className="pg ov-stack"><h1>{title}</h1>
    <video src={url || undefined} style={{ width: '100%', maxHeight: '60vh' }} controls playsInline onLoadedMetadata={e => measure(e.currentTarget.duration)} />
    <div className="pg-row">
      <Button disabled={task.busy || !duration} onClick={() => void task.run(async () => {
        const asset = await store.addAsset({ kind: 'video', name: title, blob: clip });
        const id = crypto.randomUUID();
        try {
          await store.exports.put({ id, projectId: '', assetId: asset.id, title, createdAt: Date.now(), durationSec: Number.isFinite(duration) ? duration : 0, mimeType: type });
        } catch (e) { await store.assets.remove(asset.id); throw e; }
        go('watch/' + id);
      })}>Save and review locally</Button>
      <Button onClick={() => download(clip, fileName(title, extension(type)))}>Download</Button>
    </div>
    {task.error && <Notice tone="danger">{task.error}</Notice>}
  </div>;
}

export function Share({ project, video, close }: { project?: Project; video?: ExportedVideo; close: () => void }) {
  const { store, toast } = useApp(); const task = useTask();
  const list = useProjects(); const exports = useCollection('exports');
  const [id, select] = useState(project?.id ?? '');
  const chosen = project ?? list?.find(p => p.id === id) ?? list?.[0];
  const clip = video ?? exports?.filter(v => v.projectId === chosen?.id).sort((a,b) => b.createdAt-a.createdAt)[0];
  const [editable, edit] = useState(!video);
  const [hosted, host] = useState(false);
  const [file, prepare] = useState<File>();
  const [link, show] = useState('');
  const clear = () => { show(''); prepare(undefined); task.cancel(); host(false); };
  async function make() {
    clear();
    await task.run(async ({ signal }) => {
      const title = (editable ? chosen?.title : clip?.title) ?? 'Shared video';
      if (!editable && clip) await checkShare(store,clip);
      const blob = editable && chosen ? await exportProject(store, chosen, 'share') : clip && (await store.assets.get(clip.assetId))?.blob;
      if (!blob) throw Error('This file is no longer available.');
      signal.throwIfAborted();
      const type = editable ? 'application/json' : clip!.mimeType.split(';')[0]!;
      const ready = new File([blob], fileName(title, editable ? 'json' : extension(type)), { type });
      prepare(ready);
      if (ready.size <= limit) {
        const href = await portableLink(ready, editable ? 'copy' : 'clip', title, location.href);
        if (!signal.aborted) show(href);
      }
    });
  }
  return <Modal title={video ? 'Share a video' : 'Invite someone to a project'} open onClose={close} width={540}>
    <div className="ov-stack">
      {!video && !project && <select aria-label="Project to share" value={chosen?.id ?? ''} onChange={e => { select(e.target.value); clear(); }}>
        {list?.map(p => <option key={p.id} value={p.id}>{p.title}</option>)}
      </select>}
      {!video && <select aria-label="Access" value={editable ? 'copy' : 'clip'} onChange={e => { edit(e.target.value === 'copy'); clear(); }}>
        <option value="copy">Edit a separate copy</option><option value="clip">Watch the latest export</option>
      </select>}
      {!editable && clip && <div className="pg-row" role="group" aria-label="How to share">
        <Button aria-pressed={!hosted} onClick={()=>host(false)}>Send a copy</Button>
        <Button aria-pressed={hosted} onClick={()=>{ clear(); host(true); }}>Review link</Button>
      </div>}
      {hosted && !editable && clip ? <Published key={clip.id} video={clip} /> : <>
      <p>{editable ? 'The copy includes the script, notes, portraits and referenced media. Edits stay separate.' : 'Only the finished video is included.'} Share only with permission. Anyone with the link or file can keep a copy. It cannot be revoked.</p>
      {!chosen && !video ? <a href="#/projects" onClick={close}>Create a project first</a> : !editable && !clip ? <p>Export this project in Studio to share a watch link.</p> :
        <Button disabled={task.busy} onClick={() => void make()}>Prepare for sharing</Button>}
      {link && <>
        <input aria-label="Portable link" readOnly onFocus={e => e.target.select()} value={link} />
        <Button variant="primary" onClick={async () => { try { await navigator.clipboard.writeText(link); toast('Link copied'); } catch { toast('Select the link and copy it manually.'); } }}>Copy link</Button>
        <p className="small muted">The file is embedded in the link. Some apps truncate long links. Localhost links need the same local app address.</p>
      </>}
      {file && <>
        {file.size > limit && <p>Over the 1 MB link limit. Send the file directly.</p>}
        <div className="pg-row">
          <Button onClick={() => download(file, file.name)}>Download file</Button>
          {navigator.canShare?.({ files: [file] }) && <Button onClick={() => void navigator.share({ files: [file] }).catch(e => toast(e.message))}>Share file</Button>}
        </div>
      </>}
      {task.error && <Notice tone="danger">{task.error}</Notice>}
      </>}
    </div>
  </Modal>;
}

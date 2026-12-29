import { Button, Modal } from '@openheygen/ui-theme';
import type { ExportedVideo } from '@openheygen/contracts';
import { useState } from 'react';
import { useApp, useAssetUrl, useCollection } from '../../services.tsx';
import { items, line, key, localValue } from '../common/local.ts';
import { useSavedTrack } from './track.ts';
import { go } from '../../router.ts';
import './sharing.css';

interface Group { id: string; title: string; projects: string[]; videos: string[] }
const ids = (r: unknown) => Array.isArray(r) ? [...new Set(r.map(key).filter(Boolean))] : [];
export const collections = localValue<Group[]>('ov.video-collections', raw => items(raw).map(g => ({
  id: key(g.id), title: line(g.title, 100), projects: ids(g.projects), videos: ids(g.videos)
})).filter(g => g.id && g.title));
export const contains = (g: Group, v: ExportedVideo) => g.projects.includes(v.projectId) || g.videos.includes(v.id);
export function Collect({ projects = [], videos = [], close }: { projects?: string[]; videos?: string[]; close: () => void }) {
  const groups = collections.use();
  const [title, set] = useState('');
  const { toast } = useApp();
  function add(group?: Group) {
    const target = group ?? { id: crypto.randomUUID(), title: title.trim(), projects: [], videos: [] };
    try {
      collections.set([{ ...target, projects: ids([...target.projects, ...projects]), videos: ids([...target.videos, ...videos]) }, ...groups.filter(g => g.id !== target.id)]);
      close(); toast('Saved to ' + target.title);
    } catch (e) { toast((e as Error).message); }
  }
  return <Modal open title="Add to a collection" onClose={close} width={480}>
    <div className="ov-stack">
      {!!projects.length && <p>All current and future exports of these projects will appear together in Exported Videos.</p>}
      {groups.map(g => <Button key={g.id} onClick={() => add(g)}>{g.title}</Button>)}
      <form className="pg-row" onSubmit={e => { e.preventDefault(); if (title.trim()) add(); }}>
        <input aria-label="Collection name" value={title} onChange={e => set(e.target.value)} maxLength={100} placeholder="New collection" />
        <Button type="submit" disabled={!title.trim()} variant="primary">Create</Button>
      </form>
      <a href="#/videos" onClick={close}>View collections</a>
    </div>
  </Modal>;
}

export function CollectionPlayer({ id }: { id: string }) {
  const groups = collections.use();
  const group = groups.find(g => g.id === id);
  const list = useCollection('exports')?.filter(v => group && contains(group,v)).sort((a,b) => a.createdAt-b.createdAt);
  const projects = useCollection('projects');
  const [picked, pick] = useState('');
  const current = list?.find(v => v.id === picked) ?? list?.[0];
  const url = useAssetUrl(current?.assetId);
  const track = useSavedTrack(current?.subtitles?.vtt, current?.subtitles?.linePercent);
  if (!group) return <a href="#/videos">Return to collections</a>;
  const edit = (next?: Group) => collections.set(groups.flatMap(g => g.id !== id ? g : next ? [next] : []));
  return <section className="ov-stack">
    <div className="pg-row"><a href="#/videos">All videos</a><h2>{group.title}</h2>
      <Button onClick={() => { if (confirm('Delete this collection? Videos and projects will stay.')) { edit(); go('videos'); } }}>Delete collection</Button>
    </div>
    {current && url && <video key={current.id} style={{ width: '100%', maxHeight: '55vh', background: 'black' }} aria-label={current.title} src={url} controls playsInline onEnded={() => {
      const next = list?.[list.indexOf(current) + 1]; if (next) pick(next.id);
    }} autoPlay={picked === current.id}>
      {track && <track kind="captions" label="Captions" src={track}/>}
    </video>}
    {list?.length === 0 && <p>Export a selected project to play it here.</p>}
    {list?.map(v => <div className="pg-row" key={v.id}>
      <Button aria-pressed={v.id === current?.id} onClick={() => pick(v.id)}>{v.title}</Button>
      <a href={'#/watch/' + encodeURIComponent(v.id)}>Review</a>
      {group.videos.includes(v.id) && <Button onClick={() => edit({ ...group, videos: group.videos.filter(x => x !== v.id) })}>Remove video</Button>}
    </div>)}
    {group.projects.map(pid => <div className="pg-row" key={pid}>
      <span>{projects?.find(p => p.id === pid)?.title ?? 'Unavailable project'}</span>
      <Button onClick={() => edit({ ...group, projects: group.projects.filter(x => x !== pid) })}>Remove project</Button>
    </div>)}
  </section>;
}

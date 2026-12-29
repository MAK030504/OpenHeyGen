import { useT } from '../../shell/language.ts';
import { Clapperboard, Plus, Search } from 'lucide-react';
import { useState } from 'react';
import { useCollection, useProjects } from '../../services.tsx';
import { useFrame } from '../../shell/frame.ts';
import { clock, relativeTime } from '../common/format.ts';
import { Poster } from '../videos.tsx';
import { VideoCard } from './video-card.tsx';

export function RecentCreations() {
  const t = useT();
  const { openCreate } = useFrame();
  const projects = useProjects() ?? []; const exports = useCollection('exports') ?? [];
  const [videos, setVideos] = useState(false); const [query, setQuery] = useState('');
  const match = (item: { title: string }) => item.title.toLowerCase().includes(query.trim().toLowerCase());
  const drafts = projects.filter(match).sort((a, b) => b.updatedAt - a.updatedAt).slice(0, 7);
  const results = exports.filter(match).sort((a,b) => b.createdAt - a.createdAt).slice(0, 8);
  return <section className="hm-recent" aria-label={t('Recent creations')}>
    <header><h2>{t('Recent creations')}</h2>
      <div role="group" aria-label={t('Recent creation type')}>{['Projects','Exports'].map((label, i) => <button type="button" key={label} aria-pressed={videos === !!i} onClick={() => setVideos(!!i)}>{t(label)}</button>)}</div>
      <label><Search size={14} /><input type="search" aria-label={t('Find a recent creation')} placeholder={t('Search')} value={query} onChange={(e) => setQuery(e.target.value)} /></label>
      <a href={videos ? '#/videos' : '#/projects'}>{t('See all')}</a></header>
    <ul className="hm-cards">{videos ? results.map((v) => <li className="hm-card" key={v.id}><a className="hm-video" href={'#/watch/' + encodeURIComponent(v.id)}>
      <span className="hm-frame"><Poster assetId={v.assetId} /></span>
      <span className="hm-caption"><b>{v.title}</b><small>{clock(v.durationSec)} · {relativeTime(v.createdAt)}</small></span></a></li>) : <>
      <li className="hm-card"><button type="button" className="hm-new" aria-haspopup="dialog" onClick={(e) => openCreate(e.currentTarget)}><Plus size={32} /><span><Clapperboard size={16} />{t('Create new video')}</span></button></li>
      {drafts.map((p) => <VideoCard key={p.id} project={p} />)}</>}
    </ul>
    {!(videos ? results.length : drafts.length) && (videos || query) ? <p className="muted" role="status">{t(query ? 'No matching creations.' : 'Your exported videos will appear here.')}</p> : null}
  </section>;
}

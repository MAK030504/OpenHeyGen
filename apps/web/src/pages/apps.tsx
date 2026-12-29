import { BRAND, Notice } from '@openheygen/ui-theme';
import { ArrowRight, Workflow } from 'lucide-react';
import { useEffect, useState, type CSSProperties, type ReactNode } from 'react';
import { useApp } from '../services.tsx';
import { PHONE, useMedia } from '../shell/use-media.ts';
import { apps, featured, groups, type Group } from './apps/apps-data.ts';
import { Art, BannerArt, FeaturedArt, type ArtKind } from './apps/art.tsx';
import { draftProject, openNew } from './common/projects.ts';
import { useTask } from './common/use-task.ts';
import './apps/apps.css';

/** The measured widths of the filter. */
const TABS: Record<Group | 'all', number> = { all: 77.5, create: 67.6, enhance: 80.1, edit: 50.7, interactive: 93.3 };
export default function Apps() {
  const { store } = useApp(); const task = useTask(); const narrow = useMedia(PHONE);
  const [shown, setShown] = useState<Group | 'all'>('all');
  useEffect(() => { document.title = `Apps - ${BRAND.name}`; }, []);
  const opener = (id: ArtKind, className: string, children: ReactNode, label?: string) => apps[id].href
    ? <a className={className} href={apps[id].href} aria-label={label}>{children}</a>
    : <button type="button" className={className} aria-label={label} disabled={task.busy} onClick={() => void task.run(() => openNew(store, draftProject({})))}>{children}</button>;
  const cards = (ids: ArtKind[]) => <ul>{ids.filter((id) => !narrow || !apps[id].wide).map((id) => { const a = apps[id]; return <li key={id}><Art kind={id} />{a.isNew ? <span className="ap-new">New</span> : null}<div><div><h3 title={a.title}>{a.title.slice(0, a.title.lastIndexOf(' '))}<span className="ap-last">{a.title.slice(a.title.lastIndexOf(' '))}</span></h3><p>{a.text}</p></div>{opener(id, 'ap-go', <ArrowRight size={16} aria-hidden="true" />, `Try ${a.title}`)}</div></li>; })}</ul>;
  const only = groups.find((g) => g.id === shown);
  return <div className="ap">
    <h1>App Library</h1>
    <a className="ap-workflows" href="#/workflows"><Workflow size={16} />Workflows<ArrowRight size={15} /></a>
    <section className="ap-banner"><div><h2>From a brief to a storyboard</h2><p>Say what the video is about, who watches it and how it feels.{' '}<br />The agent writes a plan, a script and scenes that you can change.</p><a className="ap-glass" href="#/agent">Sketch the scenes<ArrowRight size={16} aria-hidden="true" /></a></div><BannerArt /></section>
    <div className="ap-filter" role="group" aria-label="Show">{[{ id: 'all' as const, label: 'All Apps' }, ...groups].map((g) => <button key={g.id} type="button" style={{ '--w': `${TABS[g.id]}px` } as CSSProperties} aria-pressed={shown === g.id} onClick={() => setShown(g.id)}>{g.label}</button>)}</div>
    {task.error ? <Notice tone="danger">{task.error}</Notice> : null}
    {only ? <section className="ap-group ap-alone"><h2 className="sr-only">{only.label}</h2>{cards(only.alone)}</section> : <>
      <ul className="ap-featured">{featured.map((id) => <li key={id}><FeaturedArt kind={id} /><h2>{apps[id].title}</h2>{opener(id, 'ap-glass', <>Try {apps[id].title}<ArrowRight size={16} aria-hidden="true" /></>)}</li>)}</ul>
      {groups.filter((g) => g.all.length).map((g) => <section key={g.id} className={`ap-group ap-${g.id}`}><h2>{g.heading[0]}<em>{g.heading[1]}</em>{g.heading[2]}<br />{g.heading[3]}</h2>{cards(g.all)}</section>)}</>}
  </div>;
}

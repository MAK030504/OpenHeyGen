import { BRAND, Notice } from '@openheygen/ui-theme';
import { ChevronRight, CircleUserRound, Video } from 'lucide-react';
import { useApp } from '../../services.tsx';
import { useFrame } from '../../shell/frame.ts';
import { openNew } from '../common/projects.ts';
import { useTask } from '../common/use-task.ts';
import { projectFromTemplate } from '../templates/build.ts';
import { templates } from '../templates-data.ts';
import { Composer } from './composer.tsx';
import { RecentCreations } from './recent.tsx';
import { Art, type ArtKind } from './art.tsx';

const PICTURES: ArtKind[] = ['tiles', 'slides', 'lesson', 'face', 'film', 'talk'];
export function PhoneHome() {
  const { store } = useApp(); const { openCreate } = useFrame(); const task = useTask();
  return <div className="hm-phone"><h1 className="sr-only">Welcome to {BRAND.name}</h1>
    <div className="hm-two"><a href="#/avatars?new=1"><i className="hm-first"><CircleUserRound size={24} aria-hidden="true" /></i>Create Avatar</a>
      <button type="button" aria-haspopup="dialog" onClick={(e) => openCreate(e.currentTarget)}><i><svg width={24} height={24} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M10.5 18.7 6.6 20.9A1 1 0 0 1 5 20V4a1 1 0 0 1 1.5-.9l13.5 7.6a1 1 0 0 1 .5 1.3M17 14.5v6M14 17.5h6" /></svg></i>Create Video</button></div>
    {task.error ? <Notice tone="danger">{task.error}</Notice> : null}
    <details className="hm-phone-compose"><summary>Write a script or brief</summary><Composer initialMode="agent"/></details>
    <RecentCreations />
    <header><h2><Video size={14} aria-hidden="true" />Video Prompts</h2><a href="#/templates?tab=recommended" aria-label="See them all, templates">See them all</a></header>
    <ul className="hm-ideas">{templates.slice(0, PICTURES.length).map((t, i) => <li key={t.id} className="hm-art"><Art kind={PICTURES[i]!} fade /><h3>{t.name}</h3><button type="button" aria-label={`Create Now, ${t.name}`} disabled={task.busy} onClick={() => void task.run(() => openNew(store, projectFromTemplate(t)))}>Create Now<ChevronRight size={14} aria-hidden="true" /></button></li>)}</ul>
  </div>;
}

import { useT } from '../shell/language.ts';
import { BRAND, Notice } from '@openheygen/ui-theme';
import { Languages, LayoutGrid, ScrollText, WandSparkles } from 'lucide-react';
import { useEffect } from 'react';
import { useApp } from '../services.tsx';
import { Composer } from './home/composer.tsx';
import { RecentCreations } from './home/recent.tsx';
import { PHONE, useMedia } from '../shell/use-media.ts';
import { draftProject, openNew } from './common/projects.ts';
import { useTask } from './common/use-task.ts';
import { PhoneHome } from './home/phone.tsx';
import { useProgress } from './home/progress.ts';
import { StartHome } from './home/start.tsx';
import { Steps } from './home/steps.tsx';

import './home/home.css';


const APPS = [
  { label: 'Plan from a brief', text: 'Describe it, check the plan, then make it', href: '#/agent', Icon: WandSparkles },
  { label: 'Narrated slides', text: 'Give a presentation a voice and a face', href: '#/slides', Icon: ScrollText },
  { label: 'Make a translation', text: 'The same video in another language', href: '#/translate', Icon: Languages },
];
export default function Home() {
  const narrow = useMedia(PHONE); const progress = useProgress();
  useEffect(() => { document.title = BRAND.name; }, []);
  if (narrow) return <PhoneHome />;
  if (!progress) return <div className="hm hm-soon" aria-busy="true"><h1>Welcome to {BRAND.name}</h1><div className="hm-steps hm-wait" aria-hidden="true" /></div>;
  return progress.done ? <StartHome /> : <FirstHome />;
}
/** Until there is an avatar, a voice and a video. */
function FirstHome() {
  const t = useT();
  const { store } = useApp(); const task = useTask();
  return <div className="hm hm-dashboard">
    <h1>{t('What should happen in the first scene?')}</h1>
    <p className="hm-line">{t('Create and edit narrated videos from your script, slides or photos.')} <a className="hm-setup" href="#/settings">{t('Set up AI')} ↗</a></p>
    <Composer initialMode="agent" />
    {task.error ? <Notice tone="danger">{task.error}</Notice> : null}
    <RecentCreations />
    <Steps busy={task.busy} onCreate={() => void task.run(() => openNew(store, draftProject({})))} />
    <section><header className="hm-plain"><h2><LayoutGrid size={18} aria-hidden="true" />{t('Apps')}</h2></header>
      <ul className="hm-apps">{APPS.map(({ label, text, href, Icon }) => <li key={label}><a href={href}><i><Icon size={24} aria-hidden="true" /></i><span><b>{t(label)}</b><small><span>{t(text)}</span></small></span></a></li>)}</ul>
      <a className="hm-all" href="#/apps">{t('See all apps')}</a></section>
  </div>;
}

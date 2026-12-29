import { BRAND, Notice } from '@openheygen/ui-theme';
import Fuse from 'fuse.js';
import { ArrowRight, Workflow } from 'lucide-react';
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { parseRoute } from '../router.ts';
import { useApp } from '../services.tsx';
import { useT } from '../shell/language.ts';
import { apps, featured, groups, type Group } from './apps/apps-data.ts';
import { Art, BannerArt, FeaturedArt, type ArtKind } from './apps/art.tsx';
import { draftProject, openNew } from './common/projects.ts';
import { useTask } from './common/use-task.ts';
import './apps/apps.css';

type Selection = { group: Group | 'all'; query: string; tile?: string };
function restore(): Selection {
  let saved = history.state?.catalog;
  if (!saved && parseRoute(location.hash).query.has('return')) {
    try { saved = JSON.parse(sessionStorage.getItem('ov.catalog') ?? 'null'); }
    catch { /* A blocked tab store should never prevent browsing apps. */ }
  }
  return {
    group: groups.find(g => g.id === saved?.group)?.id ?? 'all',
    query: typeof saved?.query === 'string' ? saved.query : '',
    tile: saved?.tile,
  };
}

export default function Apps() {
  const { store } = useApp();
  const task = useTask();
  const t = useT();
  const [selection, setSelection] = useState(restore);
  const library = useRef<HTMLDivElement>(null);
  const { group, query } = selection;
  const only = groups.find(g => g.id === group);
  const ids = only?.alone ?? Array.from(new Set(groups.flatMap(g => g.all)));
  const search = useMemo(() => new Fuse(ids.map(id => ({
    id, title: t(apps[id].title), text: t(apps[id].text), original: apps[id].title,
  })), { keys: ['title', 'text', 'original'], threshold: .3, ignoreLocation: true }), [only, t]);
  const results = query.trim() ? search.search(query.trim()).map(r => r.item.id) : ids;
  function choose(next: Selection) {
    history.replaceState({ ...history.state, catalog:next }, '');
    setSelection(next);
  }
  useEffect(() => { document.title = t('Apps') + ' - ' + BRAND.name; }, [t]);
  useEffect(() => {
    // Restore the exact tile, including duplicates in different sections, on browser Back.
    const tile = restore().tile;
    if (!tile) return;
    const frame = requestAnimationFrame(() => {
      const item = Array.from(library.current?.querySelectorAll<HTMLElement>('[data-tile]') ?? [])
        .find(el => el.dataset.tile === tile);
      item?.focus({ preventScroll:true });
      item?.scrollIntoView({ block:'nearest' });
    });
    return () => cancelAnimationFrame(frame);
  }, []);
  function opener(id: ArtKind, section: string, children: ReactNode) {
    const tile = section + '-' + id;
    const props = {
      'data-tile':tile, 'aria-label':t('Try') + ' ' + t(apps[id].title),
      className: section === 'featured' ? 'ap-glass' : 'ap-go',
    };
    const remember = () => {
      const next = { group, query, tile };
      choose(next);
      try { sessionStorage.setItem('ov.catalog', JSON.stringify(next)); } catch { /* History still works. */ }
    };
    return apps[id].href
      ? <a {...props} href={apps[id].href} onClick={remember}>{children}</a>
      : <button {...props} type="button" disabled={task.busy} onClick={() => {
          remember(); void task.run(() => openNew(store, draftProject({})));
        }}>{children}</button>;
  }
  const cards = (items: ArtKind[], section: string) => <ul>{items.map(id => {
    const a = apps[id];
    return <li key={id}><Art kind={id} />{a.isNew && <span className="ap-new">{t('New')}</span>}
      <div><div><h3 title={t(a.title)}>{t(a.title)}</h3><p>{t(a.text)}</p></div>
        {opener(id, section, <ArrowRight size={16} aria-hidden="true" />)}
      </div>
    </li>;
  })}</ul>;
  return <div ref={library} className="ap">
    <h1>{t('App Library')}</h1>
    <a className="ap-workflows" href="#/workflows"><Workflow size={16} />{t('Workflows')}<ArrowRight size={15} /></a>
    <section className="ap-banner"><div><h2>{t('From a brief to a storyboard')}</h2>
      <p>{t('Say what the video is about, who watches it and how it feels.')} <br />{t('The agent writes a plan, a script and scenes that you can change.')}</p>
      <a className="ap-glass" href="#/agent">{t('Sketch the scenes')}<ArrowRight size={16} aria-hidden="true" /></a>
    </div><BannerArt /></section>
    <div className="ap-tools">
      <div className="ap-filter" role="group" aria-label={t('Show')}>
        {[{ id: 'all' as const, label: 'All Apps' }, ...groups].map(g =>
          <button key={g.id} type="button" aria-pressed={group === g.id} onClick={() => choose({group:g.id, query})}>{t(g.label)}</button>)}
      </div>
      <input className="input" type="search" aria-label={t('Search apps')} placeholder={t('Search apps')}
        value={query} onChange={e => choose({group,query:e.target.value})} />
    </div>
    {task.error && <Notice tone="danger">{task.error}</Notice>}
    <p className={results.length ? 'sr-only' : 'ap-empty'} role="status">
      {results.length ? t('Apps') + ' · ' + results.length : t('No apps found. Try another category or search.')}
    </p>
    {only || query.trim() ? <section className="ap-group ap-alone">
      <h2 className="sr-only">{t(only?.label ?? 'All Apps')}</h2>{cards(results, group)}
    </section> : <>
      <ul className="ap-featured">{featured.map(id => <li key={id}>
        <FeaturedArt kind={id} /><h2>{t(apps[id].title)}</h2>
        {opener(id, 'featured', <>{t('Try')} {t(apps[id].title)}<ArrowRight size={16} aria-hidden="true" /></>)}
      </li>)}</ul>
      {groups.filter(g => g.all.length).map(g => <section key={g.id} className={`ap-group ap-${g.id}`}>
        <h2>{t(g.heading[0])}<em>{t(g.heading[1])}</em>{t(g.heading[2])}<br />{t(g.heading[3])}</h2>{cards(g.all, g.id)}
      </section>)}
    </>}
  </div>;
}

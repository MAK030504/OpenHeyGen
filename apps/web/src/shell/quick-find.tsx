import { useT } from './language.ts';
import { Modal } from '@openheygen/ui-theme';
import Fuse from 'fuse.js';
import { FileVideo, Film, Globe, Search, type LucideIcon } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { features } from '../features.ts';
import { screens, screenPath } from '../pages/platform/routes.ts';
import { go } from '../router.ts';
import { useCollection, useProjects } from '../services.tsx';
import './quick-find.css';

type Item = { path: string; label: string; group: string; icon: LucideIcon };
const pages: Item[] = features
  .filter((f) => f.page !== 'watch')
  .map(({ page, label, icon }) => ({
    path: page,
    label: page === 'apps' ? 'App Library' : page === 'avatar' ? 'Avatar Shots' : label,
    group: 'Page',
    icon,
  }));

/** Share the keyboard action without bypassing Studio's guards around saving and rendering. */
export function useQuickFind(navigate: (path: string) => void = go) {
  const t = useT();
  const [open, show] = useState(false);
  useEffect(() => {
    function key(e: KeyboardEvent) {
      if (
        e.defaultPrevented ||
        !(e.metaKey || e.ctrlKey) ||
        e.altKey ||
        e.shiftKey ||
        e.key.toLowerCase() !== 'k' ||
        document.querySelector('dialog[open]')
      )
        return;
      e.preventDefault();
      show(true);
    }
    addEventListener('keydown', key);
    return () => removeEventListener('keydown', key);
  }, []);
  return {
    show: () => show(true),
    dialog: open ? (
      <Modal open title={t('Search workspace')} width={560} onClose={() => show(false)}>
        <Results
          choose={(path) => {
            show(false);
            navigate(path);
          }}
        />
      </Modal>
    ) : null,
  };
}
export function QuickFind() {
  const t = useT();
  const find = useQuickFind();
  return (
    <>
      <button
        type="button"
        className="icon-btn"
        aria-label={t('Search workspace')}
        title={t('Search workspace') + ' (Ctrl / Cmd + K)'}
        aria-keyshortcuts="Control+k Meta+k"
        aria-haspopup="dialog"
        onClick={find.show}
      >
        <Search size={19} />
      </button>
      {find.dialog}
    </>
  );
}
function Results({ choose }: { choose: (path: string) => void }) {
  const t = useT();
  const projects = useProjects(),
    videos = useCollection('exports');
  const [query, set] = useState(''),
    [current, select] = useState(0);
  const [group, filter] = useState('All');
  const index = useMemo(() => {
    const rows: Item[] = [
      ...(projects ?? [])
        .toSorted((a, b) => b.updatedAt - a.updatedAt)
        .map((p) => ({
          path: 'studio/' + encodeURIComponent(p.id),
          label: p.title || 'Untitled Video',
          group: 'Project',
          icon: FileVideo,
        })),
      ...(videos ?? [])
        .toSorted((a, b) => b.createdAt - a.createdAt)
        .map((v) => ({ path: 'watch/' + encodeURIComponent(v.id), label: v.title, group: 'Export', icon: Film })),
      ...pages.map(item => ({...item,label:t(item.label)})),
      ...(['ai-speech-cleanup','talking-avatar','audio-to-video-converter','image-to-video','ai-captions','text-to-video'] as const)
        .map(id => ({ path:screenPath(id).slice(2), label:t(screens[id]), group:'Video tools', icon:Globe })),
    ].filter((r) => group === 'All' || r.group === group);
    return { rows, engine: new Fuse(rows, { keys: ['label'], threshold: 0.32, ignoreLocation: true }) };
  }, [projects, videos, group, t]);
  const hits = query.trim() ? index.engine.search(query.trim()).map((r) => r.item) : index.rows;
  const at = hits[current] ? current : 0;
  return (
    <div className="qf">
      <input
        type="search"
        className="input"
        aria-label={t('Find a page, project or video')}
        data-focus
        placeholder={t('Find a page, project or video')}
        value={query}
        onChange={(e) => {
          set(e.target.value);
          select(0);
        }}
        onKeyDown={(e) => {
          if (!hits.length || e.nativeEvent.isComposing) return;
          if (e.key === 'Enter') {
            e.preventDefault();
            choose(hits[at]!.path);
          }
          if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
            e.preventDefault();
            const next = (at + (e.key === 'ArrowDown' ? 1 : -1) + hits.length) % hits.length;
            select(next);
            document.getElementById('qf-' + next)?.scrollIntoView({ block: 'nearest' });
          }
        }}
      />
      <div>
        {['All', 'Page', 'Project', 'Export', 'Video tools'].map((g) => (
          <button
            key={g}
            aria-pressed={g === group}
            onClick={() => {
              filter(g);
              select(0);
            }}
          >
            {t(g === 'All' || g === 'Video tools' ? g : g + 's')}
          </button>
        ))}
      </div>
      <p className="sr-only" role="status">
        {hits.length} {t('results')}. {hits[at]?.label}
      </p>
      <ul>
        {hits.map(({ label, group, path, icon: Icon }, i) => (
          <li key={path}>
            <button id={'qf-' + i} data-current={at === i} type="button" onClick={() => choose(path)}>
              <Icon size={17} />
              <span>{label}</span>
              <small>{t(group)}</small>
            </button>
          </li>
        ))}
      </ul>
      {!hits.length && <p>{t('No matches. Try a different search or category.')}</p>}
    </div>
  );
}

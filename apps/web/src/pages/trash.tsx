import type { Project } from '@openheygen/contracts';
import { Button, EmptyState, IconButton, Modal, Notice } from '@openheygen/ui-theme';
import { Download, RotateCcw, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { useApp, useCollection } from '../services.tsx';
import { download, fileName, plural, relativeTime } from './common/format.ts';
import { inItem, useKeepFocus } from './common/focus.ts';
import { SceneThumb } from './common/scene-thumb.tsx';
import { exportProject } from './projects/project-file.ts';
import './projects/trash.css';
import { deleteForEver, patchProjects } from './common/projects.ts';
import { Loading, Page, SearchBox } from './common/ui.tsx';
import { useTask } from './common/use-task.ts';

export default function Trash() {
  const { store, toast } = useApp(); const task = useTask(); const keep = useKeepFocus(); const [query, setQuery] = useState(''); const [asking, setAsking] = useState<Project[] | null>(null);
  const trashed = useCollection('projects')?.filter((p) => p.trashedAt).sort((a, b) => b.trashedAt! - a.trashedAt!);
  const shown = trashed?.filter((p) => p.title.toLowerCase().includes(query.trim().toLowerCase()));
  // The card after the one that goes, or the last one, or what an empty page offers.
  const onward = (gone: Project[]) => { const list = shown ?? []; const left = list.filter((p) => !gone.includes(p)); const next = left[Math.min(list.findIndex((p) => gone.includes(p)), left.length - 1)]; keep(() => (next ? inItem(next.id) : null), () => document.querySelector<HTMLElement>('main .empty a, main input')); };
  const save = (p: Project) => task.run(async () => download(await exportProject(store, p), fileName(p.title, 'json')));
  const restore = (p: Project) => task.run(async () => { onward([p]); await patchProjects(store, [p.id], { trashedAt: null }); toast(`Restored "${p.title}"`); });
  const remove = (list: Project[]) => task.run(async () => { setAsking(null); onward(list); await deleteForEver(store, list.map((p) => p.id)); toast(`Deleted ${plural(list.length, 'project')}`); });
  return <Page title="Trash" className="pg-lib pg-wide" back={{ href: '#/projects', label: 'Back to projects' }}
    beside={trashed?.length ? <><SearchBox label="Search the trash" value={query} onChange={setQuery} /><Button variant="danger" disabled={task.busy} onClick={() => setAsking(trashed)}><Trash2 size={16} aria-hidden="true" />Empty the trash</Button></> : undefined}>
    {task.error ? <Notice tone="danger">{task.error}</Notice> : null}
    {!shown || !trashed ? <Loading /> : !trashed.length ? <EmptyState icon={<Trash2 />} title="The trash is empty" action={<a className="btn" href="#/projects">Go to projects</a>}>Projects you move to the trash wait here until you delete them yourself.</EmptyState>
      : !shown.length ? <EmptyState icon={<Trash2 />} title="Nothing matches">Try a different name.</EmptyState>
        : <div className="pr-trash">
          <div className="pr-trash-row pr-trash-head" aria-hidden="true"><span>Video</span><span>Language</span><span>Scenes</span><span>Moved to trash</span><span>Actions</span></div>
          <ul className="lc-grid">{shown.map(p => <li className="pr-trash-row" key={p.id} data-key={p.id}>
            <div className="pr-trash-name"><span><SceneThumb project={p} cropped={false}/></span><b title={p.title}>{p.title}</b></div>
            <span>{[...new Set(p.scenes.map(s => s.language).filter(Boolean))].join(', ') || '—'}</span>
            <span>{plural(p.scenes.length, 'scene')}</span><span>{relativeTime(p.trashedAt!)}</span>
            <div className="pr-trash-actions">
              <IconButton disabled={task.busy} label={`Download backup of ${p.title}`} onClick={() => void save(p)}><Download size={17}/></IconButton>
              <IconButton disabled={task.busy} label={`Restore ${p.title}`} onClick={() => void restore(p)}><RotateCcw size={17}/></IconButton>
              <IconButton disabled={task.busy} label={`Delete ${p.title} for ever`} onClick={() => setAsking([p])}><Trash2 size={17}/></IconButton>
            </div>
          </li>)}</ul>
        </div>}
    <Modal title="Delete for ever?" open={asking !== null} onClose={() => setAsking(null)} width={460}>{asking ? <>
      <p>{asking.length === 1 ? `"${asking[0]!.title}"` : `All ${plural(asking.length, 'project')} in the trash`} and the voices, scenes and pictures that nothing else uses will be deleted from this browser. This cannot be undone.</p><p className="muted">Videos you exported stay in Exported Videos.</p>
      <div className="pg-row"><Button variant="danger" onClick={() => void remove(asking)}>Delete for ever</Button><Button onClick={() => setAsking(null)}>Keep</Button></div></> : null}</Modal>
  </Page>;
}

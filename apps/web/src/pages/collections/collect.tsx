/** Adds the newest video of the chosen projects to a collection. */
import { Button, Modal, Notice } from '@openheygen/ui-theme';
import { useState } from 'react';
import { go } from '../../router.ts';
import { useCollection } from '../../services.tsx';
import { plural } from '../common/format.ts';
import { addVideos, latestExports, loadCollections, saveCollections } from './data.ts';
import './collections.css';

export function CollectDialog({ projectIds, onClose }: { projectIds: string[] | null; onClose: () => void }) {
  return <Modal title="Add to a collection" open={projectIds !== null} onClose={onClose} width={440}>{projectIds ? <Choose projectIds={projectIds} /> : null}</Modal>;
}
function Choose({ projectIds }: { projectIds: string[] }) {
  const videos = useCollection('exports'); const [all] = useState(loadCollections); const [to, setTo] = useState(all[0]?.id ?? ''); const [name, setName] = useState('');
  if (!videos) return null;
  const found = latestExports(videos, projectIds); const without = projectIds.length - found.length;
  if (!found.length) return <Notice tone="hint">A collection holds finished videos, and none of these projects has been exported yet. Open one, press Generate, then Export video.</Notice>;
  return <form className="pg-form" onSubmit={(e) => { e.preventDefault(); const made = addVideos(all, to ? { id: to } : { name }, found); saveCollections(made.all); go(`collections/${made.id}`); }}>
    <label>Collection<select className="input" value={to} onChange={(e) => setTo(e.target.value)}>{all.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}<option value="">New collection</option></select></label>
    {to ? null : <label>Name<input className="input" maxLength={80} placeholder="My collection" value={name} onChange={(e) => setName(e.target.value)} /></label>}
    {without ? <p className="small muted">{plural(without, 'project')} without an exported video will be left out.</p> : null}
    <Button type="submit" variant="primary">Add {plural(found.length, 'video')}</Button>
  </form>;
}

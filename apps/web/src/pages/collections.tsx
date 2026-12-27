/** Finished videos gathered on one page, which can be downloaded and shown to somebody. */
import { Button, EmptyState, IconButton, Notice } from '@openheygen/ui-theme';
import { ArrowDown, ArrowUp, FileDown, LibraryBig, Trash2, X } from 'lucide-react';
import { useState } from 'react';
import { go, useRoute } from '../router.ts';
import { useApp, useAssetUrl, useCollection } from '../services.tsx';
import { addVideos, galleryPage, loadCollections, move, saveCollections, type Collection } from './collections/data.ts';
import { download, fileName, plural } from './common/format.ts';
import { Loading, Page } from './common/ui.tsx';
import { useTask } from './common/use-task.ts';
import './collections/collections.css';

const MAX_BYTES = 200 * 1024 * 1024;

export default function Collections() {
  const { id } = useRoute(); const { store } = useApp(); const videos = useCollection('exports'); const task = useTask();
  const [all, setAll] = useState(loadCollections); const [name, setName] = useState(''); const [asking, setAsking] = useState(false);
  const save = (next: Collection[]) => { saveCollections(next); setAll(next); };
  const one = all.find((c) => c.id === id);
  if (!videos) return <Page title="Collections"><Loading /></Page>;
  if (!one) return <Page title="Collections" intro="Put finished videos on one page that you can show to somebody.">
    <form className="co-new" onSubmit={(e) => { e.preventDefault(); const made = addVideos(all, { name }, []); save(made.all); setName(''); go(`collections/${made.id}`); }}>
      <input className="input" aria-label="Name of the new collection" placeholder="Name of the new collection" maxLength={80} value={name} onChange={(e) => setName(e.target.value)} />
      <Button type="submit" variant="primary" disabled={!name.trim()}>Create collection</Button></form>
    {all.length ? <ul className="co-list">{all.map((c) => <li key={c.id}><a href={`#/collections/${encodeURIComponent(c.id)}`}><LibraryBig size={20} aria-hidden="true" /><b>{c.name}</b><small>{plural(c.videoIds.filter((v) => videos.some((x) => x.id === v)).length, 'video')}</small></a></li>)}</ul>
      : <EmptyState icon={<LibraryBig />} title="No collections yet">Name one above, then add videos you have exported.</EmptyState>}
  </Page>;

  const shown = one.videoIds.flatMap((v) => videos.find((x) => x.id === v) ?? []);
  const change = (videoIds: string[]) => save(all.map((c) => (c === one ? { ...c, videoIds } : c)));
  const rest = videos.filter((v) => !one.videoIds.includes(v.id));
  const share = () => task.run(async () => {
    let size = 0; const items = [];
    for (const v of shown) {
      const asset = await store.assets.get(v.assetId);
      if (!asset) throw new Error(`The file of "${v.title}" is missing. Remove it, or export it again.`);
      size += asset.blob.size;
      if (size > MAX_BYTES) throw new Error('These videos are over 200 MB together. Take some out.');
      const data = await new Promise<string>((done, fail) => { const r = new FileReader(); r.onload = () => done(r.result as string); r.onerror = () => fail(new Error('A video could not be read.')); r.readAsDataURL(asset.blob); });
      items.push({ title: v.title, data });
    }
    download(new Blob([galleryPage(one.name, items)], { type: 'text/html' }), fileName(one.name, 'html'));
  });
  return <Page title={one.name} back={{ href: '#/collections', label: 'Back to all collections' }}>
    <div className="co-bar">
      <select className="input" aria-label="Add a video" value="" onChange={(e) => { if (e.target.value) change([...one.videoIds, e.target.value]); }}><option value="">{rest.length ? 'Add an exported video' : videos.length ? 'Every exported video is here' : 'Export a video first'}</option>{rest.map((v) => <option key={v.id} value={v.id}>{v.title}</option>)}</select>
      <Button variant="primary" disabled={!shown.length || task.busy} onClick={() => void share()}><FileDown size={16} aria-hidden="true" />Download web page</Button>
      <Button variant="danger" onClick={() => { if (!asking) { setAsking(true); return; } save(all.filter((c) => c !== one)); go('collections'); }}><Trash2 size={16} aria-hidden="true" />{asking ? 'Press again to delete' : 'Delete collection'}</Button>
    </div>
    {task.error ? <Notice tone="danger">{task.error}</Notice> : null}
    <p className="small muted">The download is one HTML file with the videos inside. Nothing is uploaded: send the file, or put it on your own web host.</p>
    {shown.length ? <ol className="co-videos">{shown.map((v, i) => <li key={v.id}><Video assetId={v.assetId} title={v.title} /><div><b>{v.title}</b>
      <IconButton label={`Move ${v.title} earlier`} disabled={i === 0} onClick={() => change(move(shown.map((x) => x.id), i, -1))}><ArrowUp size={16} /></IconButton>
      <IconButton label={`Move ${v.title} later`} disabled={i === shown.length - 1} onClick={() => change(move(shown.map((x) => x.id), i, 1))}><ArrowDown size={16} /></IconButton>
      <IconButton label={`Take ${v.title} out`} onClick={() => change(one.videoIds.filter((x) => x !== v.id))}><X size={16} /></IconButton></div></li>)}</ol>
      : <EmptyState icon={<LibraryBig />} title="Nothing in this collection yet">Add an exported video above.</EmptyState>}
  </Page>;
}
function Video({ assetId, title }: { assetId: string; title: string }) {
  const url = useAssetUrl(assetId);
  return url ? <video src={url} controls playsInline preload="metadata" aria-label={title} /> : null;
}

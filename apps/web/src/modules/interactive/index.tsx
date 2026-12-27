/** Interactive video: exported videos joined by buttons, downloaded as one web page. */
import { Button, IconButton, Modal, Notice } from '@openheygen/ui-theme';
import { Plus, Trash2, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import { download, fileName } from '../../pages/common/format.ts';
import { useTask } from '../../pages/common/use-task.ts';
import { useApp, useCollection } from '../../services.tsx';
import { loadDraft, problem, removeScreen, saveDraft, type Draft, type DraftScreen } from './draft.ts';
import { playerPage, type Screen } from './page.ts';
import { Preview } from './preview.tsx';
import './interactive.css';

const MAX_BYTES = 200 * 1024 * 1024;
const dataUrl = (blob: Blob) => new Promise<string>((done, fail) => {
  const reader = new FileReader(); reader.onload = () => done(reader.result as string); reader.onerror = () => fail(new Error('A video could not be read.')); reader.readAsDataURL(blob);
});

export default function Interactive() {
  const { store } = useApp(); const videos = useCollection('exports'); const task = useTask();
  const [draft, setDraft] = useState<Draft>(loadDraft); const [preview, setPreview] = useState<Screen[] | null>(null);
  useEffect(() => saveDraft(draft), [draft]);
  const change = (key: string, patch: Partial<DraftScreen>) => setDraft((d) => ({ ...d, screens: d.screens.map((s) => (s.key === key ? { ...s, ...patch } : s)) }));
  const add = (exportId: string) => { const video = videos!.find((v) => v.id === exportId)!; setDraft((d) => ({ ...d, screens: [...d.screens, { key: crypto.randomUUID(), exportId, name: video.title, choices: [] }] })); };
  const title = draft.title.trim() || 'Interactive video';
  const wrong = videos ? problem(draft, new Set(videos.map((v) => v.id))) : null;
  const build = async () => {
    let size = 0; const screens: Screen[] = [];
    for (const s of draft.screens) {
      const video = videos!.find((v) => v.id === s.exportId)!; const asset = await store.assets.get(video.assetId);
      if (!asset) throw new Error(`The file of "${s.name}" is missing. Export that video again.`);
      size += asset.blob.size;
      if (size > MAX_BYTES) throw new Error('These videos are over 200 MB together. Use fewer or shorter videos.');
      screens.push({ name: s.name, video: await dataUrl(asset.blob), choices: s.choices.map((c) => ({ label: c.label.trim(), to: draft.screens.findIndex((x) => x.key === c.to) })) });
    }
    return screens;
  };
  if (!videos) return <p className="muted" role="status">Loading</p>;
  if (!videos.length && !draft.screens.length) return <Notice tone="hint">Interactive video joins videos you have exported, and there are none yet. Make a project, press Generate, then Export video. <a href="#/projects">Open my projects</a>.</Notice>;
  return <div className="iv">
    <label className="iv-title">Title<input className="input" maxLength={80} placeholder="Interactive video" value={draft.title} onChange={(e) => setDraft({ ...draft, title: e.target.value })} /></label>
    <ol>{draft.screens.map((s, i) => <li key={s.key} className="iv-screen">
      <div className="iv-head"><b>{i === 0 ? 'Starts with' : `Screen ${i + 1}`}: {s.name}</b><IconButton label={`Remove screen ${i + 1}`} onClick={() => setDraft(removeScreen(draft, s.key))}><Trash2 size={15} /></IconButton></div>
      {s.choices.map((c, at) => { const set = (patch: Partial<typeof c>) => change(s.key, { choices: s.choices.map((x, j) => (j === at ? { ...x, ...patch } : x)) }); return <div key={at} className="iv-choice">
        <input className="input" aria-label={`Label of button ${at + 1} on screen ${i + 1}`} placeholder="Button label" maxLength={40} value={c.label} onChange={(e) => set({ label: e.target.value })} />
        <select className="input" aria-label={`Where button ${at + 1} on screen ${i + 1} leads`} value={c.to} onChange={(e) => set({ to: e.target.value })}>{draft.screens.map((x, j) => <option key={x.key} value={x.key}>{j + 1}. {x.name}</option>)}</select>
        <IconButton label={`Remove button ${at + 1} on screen ${i + 1}`} onClick={() => change(s.key, { choices: s.choices.filter((_, j) => j !== at) })}><X size={15} /></IconButton></div>; })}
      <Button disabled={draft.screens.length < 2 || s.choices.length >= 4} onClick={() => change(s.key, { choices: [...s.choices, { label: '', to: draft.screens[(i + 1) % draft.screens.length]!.key }] })}><Plus size={15} />Add a button to screen {i + 1}</Button>
    </li>)}</ol>
    <label className="iv-title">Add an exported video<select className="input" value="" onChange={(e) => { if (e.target.value) add(e.target.value); }}><option value="">Choose a video</option>{videos.map((v) => <option key={v.id} value={v.id}>{v.title}</option>)}</select></label>
    {wrong ? <p className="muted" role="status">{wrong}</p> : null}
    {task.error ? <Notice tone="danger">{task.error}</Notice> : null}
    <div className="iv-foot"><Button disabled={Boolean(wrong) || task.busy} onClick={() => void task.run(async () => setPreview(await build()))}>Preview</Button>
      <Button variant="primary" disabled={Boolean(wrong) || task.busy} onClick={() => void task.run(async () => download(new Blob([playerPage(title, await build())], { type: 'text/html' }), fileName(title, 'html')))}>Download web page</Button></div>
    <p className="small muted">The download is one HTML file with the videos inside. Open it in a browser, or put it on your own web host. Nothing is uploaded from here, and viewers' choices are not recorded.</p>
    <Modal title="Preview" open={preview !== null} onClose={() => setPreview(null)} width={820}>{preview !== null ? <Preview screens={preview} /> : null}</Modal>
  </div>;
}

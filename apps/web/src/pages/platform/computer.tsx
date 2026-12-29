import { Bot, ArrowRight, Terminal, Copy, Download, MessageSquare, FileJson } from 'lucide-react';
import { useState } from 'react';
import { hasConsent } from '@openheygen/studio-core';
import { useApp, useCollection } from '../../services.tsx';
import { download, fileName } from '../common/format.ts';
import { openNew } from '../common/projects.ts';
import { useTask } from '../common/use-task.ts';
import { useTabDraft } from '../common/tab-draft.ts';
import { Page } from '../common/ui.tsx';
import { SceneThumb } from '../common/scene-thumb.tsx';
import { readStoryboard, samplePlan, storyboardProject } from './storyboard.ts';
import { McpSetup } from './mcp-setup.tsx';

const initial = { raw: '', brief: '', aspect: '16:9' };
const clients = [
  ['ChatGPT', MessageSquare],
  ['Claude', Bot],
  ['Cursor', Terminal],
  ['Codex', Terminal],
  ['Another assistant', Bot],
] as const;
const columns = {
  display: 'grid',
  gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 22rem), 1fr))',
  gap: 18,
  marginTop: 0,
  overflowWrap: 'anywhere',
} as const;
const panel = { background: 'var(--surface)', borderColor: 'var(--line)', alignContent: 'start' } as const;

export function Computer() {
  const app = useApp();
  const task = useTask();
  const avatars = useCollection('avatars')?.filter(hasConsent) ?? [];
  const [client, setClient] = useState('ChatGPT');
  const { draft, patch, clear } = useTabDraft('agent-exchange', initial);
  const [avatar, setAvatar] = useState('');
  const [status, report] = useState('');
  const [index, pick] = useState(0);
  const [project, preview] = useState<ReturnType<typeof storyboardProject>>();
  const prompt = `Make an editable ${draft.aspect} storyboard for OpenHeyGen. ${draft.brief.trim() || 'Explain life in the deep ocean.'} Return only JSON with title (up to 120 characters), aspect ("${draft.aspect}") and scenes (1–60 objects, each with heading of up to 100 characters and spoken script of up to 4000 characters). If available use make_storyboard and return its full result.`;
  const copy = async (value: string) => {
    try {
      await navigator.clipboard.writeText(value);
      report('Copied to clipboard.');
    } catch {
      report('Clipboard access is blocked. Select the text and copy it manually.');
    }
  };
  const update = (raw: string) => {
    preview(undefined);
    patch({ raw });
    task.cancel();
  };
  const check = (raw: string) => {
    const plan = readStoryboard(raw);
    pick(0);
    preview(storyboardProject(plan, avatar || null));
  };
  const load = (file?: File) =>
    void task.run(async ({ signal }) => {
      preview(undefined);
      if (file && file.size > 1_000_000) throw Error('Choose a storyboard under 1 MB.');
      const raw = file ? await file.text() : JSON.stringify(samplePlan, null, 2);
      signal.throwIfAborted();
      patch({ raw });
      check(raw);
    });
  return (
    <Page
      title="Agent tools"
      intro="Turn a plan from your chat into editable video scenes, or load an example to try it offline."
      toolbar={
        <nav className="pg-row" aria-label="Agent client">
          {clients.map(([name, Icon]) => (
            <button
              key={name}
              className={client === name ? 'btn btn-primary' : 'btn'}
              aria-pressed={client === name}
              onClick={() => { setClient(name); report(''); }}
            >
              <Icon size={16} />{name}
            </button>
          ))}
        </nav>
      }
      actions={<button className="btn" disabled={task.busy} onClick={() => load()}>Load example</button>}
    >
      <div className="hx-columns" style={columns}>
        <section className="card pg-panel" style={panel}>
          <h2>1. Ask {client} for a plan</h2>
          <label className="field">
            <span>Video brief</span>
            <textarea
              className="input"
              rows={5}
              style={{ background: 'var(--surface)' }}
              placeholder="Explain life in the deep ocean."
              value={draft.brief}
              maxLength={6000}
              onChange={(e) => { patch({ brief: e.target.value }); report(''); }}
            />
          </label>
          <label className="field">
            <span>Frame</span>
            <select
              className="input"
              style={{ background: 'var(--surface)' }}
              value={draft.aspect}
              onChange={(e) => { patch({ aspect: e.target.value }); report(''); }}
            >
              <option value="16:9">Landscape · 16:9</option>
              <option value="9:16">Portrait · 9:16</option>
              <option value="1:1">Square · 1:1</option>
            </select>
          </label>
          <button className="btn" onClick={() => void copy(prompt)}>
            <Copy size={16} />Copy prompt for {client}
          </button>
          <small className="muted">Paste it into your chat. Only share details you want that service to receive.</small>
          <details>
            <summary>View prompt</summary>
            <div dir="auto">{prompt}</div>
          </details>
          <small role="status">{status}</small>
        </section>
        <section className="card pg-panel" style={panel}>
          <h2>2. Review the reply</h2>
          <label className="field">
            <span>Storyboard JSON</span>
            <textarea
              className="input"
              rows={7}
              style={{ background: 'var(--surface)' }}
              placeholder="Paste the full reply here"
              value={draft.raw}
              onChange={(e) => update(e.target.value)}
            />
          </label>
          <label className="field">
            <span>Presenter</span>
            <select
              className="input"
              style={{ background: 'var(--surface)' }}
              value={avatar}
              disabled={task.busy}
              onChange={(e) => { setAvatar(e.target.value); preview(undefined); }}
            >
              <option value="">Text only</option>
              {avatars.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
            </select>
          </label>
          <div className="pg-row">
            <label className="btn pg-file" style={{ display: 'inline-flex' }}>
              <FileJson size={16} />Import JSON
              <input
                className="sr-only"
                type="file"
                accept=".json,application/json"
                disabled={task.busy}
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  e.target.value = '';
                  if (file) load(file);
                }}
              />
            </label>
            <button
              className={project ? 'btn' : 'btn btn-primary'}
              disabled={!draft.raw.trim() || task.busy}
              onClick={() => void task.run(async () => check(draft.raw))}
            >
              Preview scenes <ArrowRight size={16} />
            </button>
          </div>
          {task.error && <div role="alert">{task.error}</div>}
        </section>
      </div>
      {project && (
        <section className="hx-preview card pg-panel" style={{ ...columns, ...panel, alignItems: 'center' }}>
          <div className="pg-thumb">
            <SceneThumb project={project} scene={index} />
          </div>
          <div className="pg-stack">
            <h2 dir="auto">{project.title}</h2>
            <small>Scene {index + 1} of {project.scenes.length} · {project.aspect}</small>
            <p dir="auto">{project.scenes[index]!.script}</p>
            <div className="pg-row">
              {project.scenes.map((s, i) => (
                <button
                  className={i === index ? 'btn btn-primary' : 'btn'}
                  key={s.id}
                  aria-label={'Show scene ' + (i + 1)}
                  aria-pressed={i === index}
                  onClick={() => pick(i)}
                >
                  {i + 1}
                </button>
              ))}
            </div>
            <div className="pg-row">
              <button
                className="btn btn-primary"
                disabled={task.busy}
                onClick={() =>
                  void task.run(async () => {
                    if (avatar) {
                      const selected = await app.store.avatars.get(avatar);
                      if (!selected || !hasConsent(selected)) throw Error('Select a presenter with confirmed consent.');
                    }
                    await openNew(app.store, project);
                    clear();
                  })
                }
              >
                Open in Studio <ArrowRight size={16} />
              </button>
              <button
                className="btn"
                onClick={() =>
                  download(
                    new Blob([JSON.stringify(readStoryboard(draft.raw), null, 2)], { type: 'application/json' }),
                    fileName(project.title, 'json'),
                  )
                }
              >
                <Download size={16} />Save JSON
              </button>
            </div>
          </div>
        </section>
      )}
      <McpSetup client={client} />
    </Page>
  );
}

export default Computer;

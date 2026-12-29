import { Bot, ArrowRight, Terminal, Copy, Download, MessageSquare, FileJson } from 'lucide-react';
import { useRef, useState } from 'react';
import { hasConsent } from '@openheygen/studio-core';
import { useApp, useCollection } from '../../services.tsx';
import { download, fileName } from '../common/format.ts';
import { openNew } from '../common/projects.ts';
import { useTask } from '../common/use-task.ts';
import { useTabDraft } from '../common/tab-draft.ts';
import { readStoryboard, samplePlan, storyboardProject } from './storyboard.ts';
import { SceneThumb } from '../common/scene-thumb.tsx';
const initial = { raw: '', brief: '', aspect: '16:9' };
const clients = [
  ['ChatGPT', MessageSquare],
  ['Claude', Bot],
  ['Cursor', Terminal],
  ['Codex', Terminal],
  ['Another assistant', Bot],
] as const;
export function Computer() {
  const app = useApp(),
    task = useTask(),
    avatars = useCollection('avatars')?.filter(hasConsent) ?? [];
  const [client, setClient] = useState('ChatGPT');
  const { draft, patch, clear } = useTabDraft('agent-exchange', initial);
  const setup = useRef<HTMLElement>(null);
  const [avatar, setAvatar] = useState('');
  const [path, setPath] = useState('/absolute/path/to/openheygen-mcp.mjs');
  const [status, report] = useState('');
  const [index, pick] = useState(0);
  const [project, preview] = useState<ReturnType<typeof storyboardProject>>();
  const local = ['Cursor', 'Codex', 'Claude', 'Another assistant'].includes(client);
  const config =
    client === 'Codex'
      ? `[mcp_servers.openheygen]\ncommand = "node"\nargs = [${JSON.stringify(path)}]`
      : JSON.stringify({ mcpServers: { openheygen: { command: 'node', args: [path] } } }, null, 2);
  const prompt = `Make an editable ${draft.aspect} storyboard for OpenHeyGen. ${draft.brief || 'Explain life in the deep ocean.'} Return only JSON with title (up to 120 characters), aspect ("${draft.aspect}") and scenes (1–60 objects, each with heading of up to 100 characters and spoken script of up to 4000 characters). ${local ? 'If available use make_storyboard and return its full result.' : ''}`;
  const copy = (value: string) =>
    void task.run(async () => {
      await navigator.clipboard.writeText(value);
      report('Copied to clipboard.');
    });
  const update = (raw: string) => {
    preview(undefined);
    patch({ raw });
    task.cancel();
    report('');
  };
  const check = (raw: string) =>
    void task.run(async () => {
      const plan = readStoryboard(raw);
      pick(0);
      preview(storyboardProject(plan, avatar || null));
    });
  return (
    <>
      <section className="hx-dark">
        <div className="hg-banner">Plan scenes with an agent. Edit and render in your browser.</div>
        <nav aria-label="Agent client">
          {clients.map(([name, Icon]) => (
            <button
              key={name}
              aria-pressed={client === name}
              onClick={() => {
                setClient(name);
                report('');
              }}
            >
              <Icon size={16} />
              {name}
            </button>
          ))}
        </nav>
        <h1>Give your agent a video studio</h1>
        <p>
          Turn a conversation into a storyboard with editable scenes, titles and narration. Use a local MCP tool or
          paste the plan from your chat.
        </p>
        <button className="hg-btn-cyan" onClick={() => setup.current?.scrollIntoView({ block: 'start' })}>
          <Bot size={20} />
          Use {client} with Studio
        </button>
      </section>
      <section className="hx-setup" ref={setup}>
        <h2>From {client} to Studio</h2>
        <div className="hx-columns">
          <section>
            <h3>1. Prepare your request</h3>
            {local && (
              <details>
                <summary>Set up a local MCP server</summary>
                <p>
                  For desktop clients that run local commands, download the standalone script. Use Node.js 22 or later.
                  Enter the saved file’s full path, add this server to your client’s configuration and restart it.
                </p>
                <a href="./openheygen-mcp.mjs" download="openheygen-mcp.mjs" className="hg-btn-soft">
                  <Download size={16} />
                  Download server
                </a>
                <label>
                  Server file path
                  <input className="input" value={path} onChange={(e) => setPath(e.target.value)} />
                </label>
                <pre>{config}</pre>
                <button className="hg-btn-soft" onClick={() => copy(config)}>
                  <Copy size={16} />
                  Copy configuration
                </button>
                <p>
                  The tool validates the plan over standard input and output. It cannot access your projects, render
                  media or write files.
                </p>
              </details>
            )}
            <label>
              Video brief
              <textarea
                className="input"
                placeholder="Explain life in the deep ocean."
                value={draft.brief}
                maxLength={6000}
                onChange={(e) => patch({ brief: e.target.value })}
              />
            </label>
            <label>
              Frame
              <select className="input" value={draft.aspect} onChange={(e) => patch({ aspect: e.target.value })}>
                {['16:9', '9:16', '1:1'].map((v) => (
                  <option key={v}>{v}</option>
                ))}
              </select>
            </label>
            <button className="hg-btn-soft" onClick={() => copy(prompt)}>
              <Copy size={16} />
              Copy prompt for {client}
            </button>
            <details>
              <summary>View prompt</summary>
              <p>{prompt}</p>
            </details>
            <small role="status">{status}</small>
            <p>
              Paste the prompt into your chat. Only share information you want that service to receive. To try Studio
              offline, load the example.
            </p>
          </section>
          <section>
            <h3>2. Review a storyboard</h3>
            <label>
              Storyboard JSON
              <textarea
                className="input"
                rows={6}
                placeholder="Paste the full JSON response here"
                value={draft.raw}
                onChange={(e) => update(e.target.value)}
              />
            </label>
            <div>
              <button
                className="hg-btn-soft"
                onClick={() => {
                  const raw = JSON.stringify(samplePlan, null, 2);
                  update(raw);
                  check(raw);
                }}
              >
                Load example
              </button>
              <label className="hg-btn-soft">
                <FileJson size={16} />
                Import JSON
                <input
                  className="sr-only"
                  type="file"
                  accept=".json,application/json"
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    e.target.value = '';
                    if (file)
                      void task.run(async () => {
                        if (file.size > 1_000_000) throw Error('Choose a storyboard under 1 MB.');
                        const raw = await file.text();
                        update(raw);
                        check(raw);
                      });
                  }}
                />
              </label>
            </div>
            <label>
              Presenter
              <select
                className="input"
                value={avatar}
                onChange={(e) => {
                  setAvatar(e.target.value);
                  preview(undefined);
                }}
              >
                <option value="">Text only</option>
                {avatars.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.name}
                  </option>
                ))}
              </select>
            </label>
            <button className="hg-btn-cyan" disabled={!draft.raw.trim() || task.busy} onClick={() => check(draft.raw)}>
              Preview scenes <ArrowRight size={16} />
            </button>
            {task.error && <p role="alert">{task.error}</p>}
          </section>
        </div>
        {project && (
          <section className="hx-preview">
            <SceneThumb project={project} scene={index} />
            <div>
              <h3>{project.title}</h3>
              <p dir="auto">{project.scenes[index]!.script}</p>
              <div className="hx-scenes">
                {project.scenes.map((s, i) => (
                  <button
                    className="hg-btn-soft"
                    key={s.id}
                    aria-label={'Show scene ' + (i + 1)}
                    aria-pressed={i === index}
                    onClick={() => pick(i)}
                  >
                    {i + 1}
                  </button>
                ))}
              </div>
              <button
                className="hg-btn-cyan"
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
                className="hg-btn-soft"
                onClick={() =>
                  download(
                    new Blob([JSON.stringify(readStoryboard(draft.raw), null, 2)], { type: 'application/json' }),
                    fileName(project.title, 'json'),
                  )
                }
              >
                Save JSON
              </button>
            </div>
          </section>
        )}
      </section>
    </>
  );
}

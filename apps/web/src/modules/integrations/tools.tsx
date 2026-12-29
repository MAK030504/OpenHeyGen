import Papa from 'papaparse';
import { Modal, Button, Notice } from '@openheygen/ui-theme';
import { useApp, useCollection } from '../../services.tsx';
import { useTask } from '../../pages/common/use-task.ts';
import { draftProject, openNew } from '../../pages/common/projects.ts';
import { readDocument } from '../../pages/common/draft-text.ts';
import { useUrl } from '../common/files.tsx';
import { useState } from 'react';
export const supports = ['Spreadsheets', 'Documents', 'Calendar', 'Cloud Storage', 'Team Chat', 'Email'];

export function parseRows(tool: string, text: string) {
  if (tool === 'Calendar') {
    const events = text
      .replace(/\r?\n[ \t]/g, '')
      .split('BEGIN:VEVENT')
      .slice(1);
    return events.map((event) => {
      const title = event.match(/^SUMMARY[^:]*:(.+)$/m)?.[1]?.trim() ?? 'Meeting';
      const date = event.match(/^DTSTART[^:]*:(\d{4})(\d\d)(\d\d)/m);
      return { title, scripts: [`Welcome to ${title}${date ? ' on ' + date.slice(1).join('-') : ''}.`] };
    });
  }
  if (tool === 'Documents') return [{ title: text.slice(0, 50), scripts: text.split(/\n\s*\n/) }];
  const parsed = Papa.parse<Record<string, string>>(text, {
    header: true,
    transformHeader: (name) => name.trim().toLowerCase(),
    skipEmptyLines: 'greedy',
  });
  if (parsed.errors.length || !parsed.meta.fields?.includes('script'))
    throw Error('Use a CSV file with a script column and an optional title column.');
  return parsed.data
    .filter((r) => r.script?.trim())
    .map((r) => ({ title: r.title?.trim() || r.script!.slice(0, 50), scripts: r.script!.split(/\n\s*\n/) }));
}
export function Connect({ name, close }: { name: string; close: () => void }) {
  const app = useApp(),
    task = useTask();
  const [rows, set] = useState<ReturnType<typeof parseRows>>([]);
  const read = (file: File) =>
    task.run(async () => {
      set([]);
      if (file.size > 1024 * 1024) throw Error('Choose a file under 1 MB.');
      const result = parseRows(name, name === 'Documents' ? await readDocument(file) : await file.text());
      if (!result.length || result.length > 100) throw Error('Use a file with 1 to 100 entries.');
      set(result);
    });
  const create = () =>
    task.run(async () => {
      if (rows.length === 1) return openNew(app.store, draftProject(rows[0]!));
      const saved: string[] = [];
      try {
        for (const row of rows) {
          const project = draftProject(row);
          await app.store.projects.put(project);
          saved.push(project.id);
        }
      } catch (error) {
        await Promise.allSettled(saved.map((id) => app.store.projects.remove(id)));
        throw error;
      }
      app.toast(`Saved ${rows.length} drafts in Projects`);
      close();
    });
  const format = name === 'Documents' ? '.txt,.md,.vtt,.srt' : name === 'Calendar' ? '.ics' : '.csv';
  return (
    <Modal open title={name} onClose={close}>
      <div className="pg-stack">
        {supports.indexOf(name) < 3 ? (
          <>
            <p>
              {format === '.csv'
                ? 'Choose a CSV with script and optional title columns.'
                : format === '.ics'
                  ? 'Import calendar events as greeting drafts.'
                  : 'Choose a local script or transcript.'}{' '}
              This is a one-time import.
            </p>
            <input
              type="file"
              accept={format}
              disabled={task.busy}
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) void read(f);
              }}
            />
            {rows.length ? (
              <>
                <ol style={{ maxHeight: '30vh', overflow: 'auto' }}>
                  {rows.map((r, i) => (
                    <li key={i}>{r.title}</li>
                  ))}
                </ol>
                <Button variant="primary" disabled={task.busy} onClick={() => void create()}>
                  Create {rows.length} {rows.length === 1 ? 'draft' : 'drafts'}
                </Button>
              </>
            ) : null}
          </>
        ) : (
          <Transfer />
        )}
        {task.error ? <Notice tone="danger">{task.error}</Notice> : null}
      </div>
    </Modal>
  );
}
function Transfer() {
  const videos = useCollection('exports') ?? [],
    assets = useCollection('assets') ?? [];
  const [id, set] = useState(''),
    video = videos.find((v) => v.id === id),
    file = assets.find((a) => a.id === video?.assetId),
    url = useUrl(file?.blob),
    task = useTask();
  const files = file ? [new File([file.blob], file.name, { type: file.blob.type })] : [];
  return (
    <>
      <p>Download a copy into a synced folder, or use your system share menu to choose a recipient and app.</p>
      <select className="input" value={id} onChange={(e) => set(e.target.value)}>
        <option value="">Select a finished video</option>
        {videos.map((v) => (
          <option value={v.id} key={v.id}>
            {v.title}
          </option>
        ))}
      </select>
      {!videos.length ? <a href="#/projects">Open Projects to export a video</a> : null}
      {url && file ? (
        <>
          <a className="btn" download={file.name} href={url}>
            Download video
          </a>
          {navigator.canShare?.({ files }) ? (
            <Button onClick={() => void task.run(async () => navigator.share({ title: video?.title, files }))}>Share with…</Button>
          ) : null}
        </>
      ) : null}
      {task.error ? <Notice tone="danger">{task.error}</Notice> : null}
    </>
  );
}

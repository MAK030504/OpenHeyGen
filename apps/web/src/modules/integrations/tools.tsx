import { Modal, Button, Notice } from '@openheygen/ui-theme';
import { useApp, useCollection } from '../../services.tsx';
import { useTask } from '../../pages/common/use-task.ts';
import { draftProject, openNew } from '../../pages/common/projects.ts';
import { readDocument } from '../../pages/common/draft-text.ts';
import { download } from '../../pages/common/format.ts';
import { go } from '../../router.ts';
import { useUrl } from '../common/files.tsx';
import { useMemo, useState } from 'react';
import { readSheet, sheetDrafts, starterCSV, type Sheet } from './spreadsheet.ts';
import './spreadsheet.css';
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
  const sheet = readSheet(text);
  if (sheet.script < 0)
    throw Error('Use a CSV file with a script column and an optional title column.');
  return sheetDrafts(sheet);
}
export function Connect({ name, close, sample = false }: { name: string; close: () => void; sample?: boolean }) {
  const app = useApp(),
    task = useTask();
  const csv = name === 'Spreadsheets';
  const [sheet, map] = useState<Sheet | null>(() => sample && csv ? readSheet(starterCSV) : null);
  const [label, describe] = useState(sample ? 'Example spreadsheet' : '');
  const [entries, set] = useState<ReturnType<typeof parseRows>>([]);
  const rows = useMemo(() => sheet ? sheetDrafts(sheet) : entries, [sheet, entries]);
  const [index, preview] = useState(0);
  const current = rows[index];
  const read = (file: File) =>
    task.run(async ({signal}) => {
      set([]);
      map(null);
      preview(0);
      describe('');
      if (file.size > 1024 * 1024) throw Error('Choose a file under 1 MB.');
      const text = name === 'Documents' ? await readDocument(file) : await file.text();
      signal.throwIfAborted();
      describe(file.name);
      if (csv) {
        map(readSheet(text));
        return;
      }
      const result = parseRows(name, text);
      if (!result.length || result.length > 100) throw Error('Use a file with 1 to 100 entries.');
      set(result);
    });
  const create = (all: boolean) =>
    task.run(async ({signal}) => {
      if (!current) return;
      if (!all) return openNew(app.store, draftProject(current));
      const saved: string[] = [];
      try {
        for (const row of rows) {
          signal.throwIfAborted();
          const project = draftProject(row);
          await app.store.projects.put(project);
          saved.push(project.id);
        }
        signal.throwIfAborted();
      } catch (error) {
        await Promise.allSettled(saved.map((id) => app.store.projects.remove(id)));
        throw error;
      }
      app.toast(`Saved ${rows.length} drafts in Projects`);
      close();
      go('projects');
    });
  const format = name === 'Documents' ? '.txt,.md,.vtt,.srt' : name === 'Calendar' ? '.ics' : '.csv';
  return (
    <Modal open title={name} onClose={close}>
      <div className="pg-stack sheet-intake">
        {supports.slice(0, 3).includes(name) ? (
          <>
            <p>
              {format === '.csv'
                ? 'Choose a spreadsheet saved as CSV, up to 1 MB and 100 entries. A blank line inside a script starts a new scene.'
                : format === '.ics'
                  ? 'Import calendar events as greeting drafts.'
                  : 'Choose a local script or transcript.'}{' '}
              This is a one-time import.
            </p>
            <input
              type="file"
              aria-label={csv ? 'Import CSV' : 'Import ' + name}
              accept={format}
              disabled={task.busy}
              onChange={(e) => {
                const f = e.target.files?.[0];
                e.target.value = '';
                if (f) void read(f);
              }}
            />
            {csv && <div className="sheet-actions">
              <Button disabled={task.busy} onClick={() => {
                task.cancel();
                describe('Example spreadsheet');
                preview(0);
                map(readSheet(starterCSV));
              }}>Use example CSV</Button>
              <Button onClick={() => download(new Blob([starterCSV], { type: 'text/csv;charset=utf-8' }), 'video-scripts.csv')}>
                Download example CSV
              </Button>
            </div>}
            {sheet && <>
              <strong>{label}</strong>
              <div className="sheet-columns">
                {(['script', 'title'] as const).map(key => (
                  <label key={key}>{key === 'script' ? 'Script column' : 'Title column'}
                    <select disabled={task.busy} className="input" value={sheet[key]} onChange={e => {
                      const column = Number(e.target.value);
                      preview(0);
                      map({ ...sheet, [key]: column });
                    }}>
                      <option value="-1">{key === 'title' ? 'Use the first words' : 'Choose a column'}</option>
                      {sheet.headers.map((header, i) => <option key={i} value={i}>{header}</option>)}
                    </select>
                  </label>
                ))}
              </div>
              {sheet.script < 0 ? <Notice>Choose the column that contains the words to say.</Notice>
                : sheet.script === sheet.title ? <Notice tone="warn">Choose different columns for the script and title.</Notice>
                : !rows.length ? <Notice tone="warn">That column has no scripts. Choose a different column.</Notice>
                : rows.length < sheet.data.length && <Notice tone="warn">Skipped {sheet.data.length - rows.length} entries without a script.</Notice>}
            </>}
            {current ? (
              <>
                {rows.length > 1 ? <label>Draft to preview
                  <select value={index} className="input" disabled={task.busy} onChange={e => preview(Number(e.target.value))}>
                    {rows.map((row, i) => <option key={i} value={i}>{i + 1}. {row.title}</option>)}
                  </select>
                </label> : <strong>{current.title}</strong>}
                <ol aria-label="Scene preview">
                  {current.scripts.map((script, i) => <li key={i} dir="auto">{script}</li>)}
                </ol>
                <div className="sheet-actions">
                  <Button variant="primary" disabled={task.busy} onClick={() => void create(false)}>Open in Studio</Button>
                  {rows.length > 1 && <Button disabled={task.busy} onClick={() => void create(true)}>Create {rows.length} drafts</Button>}
                </div>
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

import type { VoiceChoice } from '@openheygen/contracts';
import { Button, IconButton, MenuItem, Modal, Popover } from '@openheygen/ui-theme';
import { ArrowDown, ArrowUp, Trash2 } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { images, useFile, useUrl } from '../../modules/common/files.tsx';
import { movePanel, splitPanel } from '../common/storyboard.ts';
import { showcase } from '../landing/showcase.ts';
import { sceneSeconds, type Row, type Storyboard } from './board.ts';

export function Picture({ row }: { row: Row }) {
  const url = useUrl(row.picture);
  if (row.picture) return url ? <img width={130} src={url} alt={row.generated ? 'Generated background' : 'Scene background'} /> : null;
  return row.example ? <img width={130} src={showcase(row.example)?.image} alt="Example background" /> : null;
}

interface Props {
  board: Storyboard;
  voice: VoiceChoice | null;
  change: (rows: Row[], focus?: string, field?: string) => void;
  fail: (message: string) => void;
  picture: (row: Row, file: Blob) => void;
  illustrate?: (rows: Row[]) => void;
  rewrite?: (row: Row, request: string) => void;
}

export function Scenes({ board, voice, change, fail, picture, illustrate, rewrite }: Props) {
  const { rows } = board;
  const library = useFile(images);
  const picking = useRef('');
  const [editing, select] = useState<Row>();
  const [request, write] = useState('');
  const attachments = board.files.filter(file => 'picture' in file);
  useEffect(() => {
    if (!library.media) return;
    const row = rows.find(r => r.id === picking.current);
    if (row) picture(row, library.media.blob);
    library.reset();
  }, [library.media]);

  const update = (row: Row, patch: Partial<Row>, field?: string) =>
    change(rows.map(r => r === row ? { ...r, ...patch } : r), undefined, field);
  const split = (row: Row, index: number) => {
    const cursor = (document.getElementById(row.id) as HTMLTextAreaElement | null)?.selectionStart ?? 0;
    const result = splitPanel(rows, index, cursor);
    if (result === rows) fail('Place the cursor between two words to split the scene.');
    else change(result, result[index + 1]!.id);
  };
  return <>
    {library.input}
    <ol>{rows.map((r, i) => <li key={r.id}>
      <div>
        <b>Scene {i + 1} <small>· {sceneSeconds(r, voice)}s</small></b>
        <Popover menu label={`Actions for scene ${i + 1}`} className="btn btn-quiet" trigger="•••">
          {close => <>
            <MenuItem onClick={() => { close(); split(r, i); }}>Split at cursor</MenuItem>
            <MenuItem onClick={() => {
              close();
              const copy = { ...r, id: crypto.randomUUID() };
              change(rows.toSpliced(i + 1, 0, copy), copy.id);
            }}>Duplicate scene</MenuItem>
            <MenuItem onClick={() => { close(); picking.current = r.id; library.library(); }}>Choose a library picture</MenuItem>
            {rewrite && <MenuItem onClick={() => { close(); write(''); select(r); }}>Rewrite this scene</MenuItem>}
          </>}
        </Popover>
        <IconButton label={`Move scene ${i + 1} up`} disabled={!i} onClick={() => change(movePanel(rows, i, -1), r.id)}><ArrowUp size={16} /></IconButton>
        <IconButton label={`Move scene ${i + 1} down`} disabled={i === rows.length - 1} onClick={() => change(movePanel(rows, i, 1), r.id)}><ArrowDown size={16} /></IconButton>
        <IconButton label={`Remove scene ${i + 1}`} disabled={rows.length === 1} onClick={() => change(rows.toSpliced(i, 1), (rows[i + 1] ?? rows[i - 1])!.id)}><Trash2 size={16} /></IconButton>
      </div>
      <label className="field"><span>Scene title</span>
        <input className="input" maxLength={100} placeholder="Optional" value={r.heading ?? ''}
          onChange={e => update(r, { heading: e.target.value }, 'heading' + r.id)} />
      </label>
      <textarea id={r.id} className="input" rows={3} maxLength={20_000} aria-label={`Script of scene ${i + 1}`} value={r.text}
        onChange={e => update(r, { text: e.target.value }, r.id)} />
      {(r.picture || r.example) && <div className="ag-picture">
        <Picture row={r} />
        <Button onClick={() => update(r, { picture: undefined, generated: undefined, example: undefined, attachmentId: undefined })}>Remove picture</Button>
      </div>}
      <div className="ag-picture">
        <label className="field"><span>Use my picture</span><input type="file" accept={images} onChange={e => {
          const file = e.target.files?.[0];
          e.target.value = '';
          if (file) picture(r, file);
        }} /></label>
        {!!attachments.length && <label className="field"><span>Attached picture</span>
          <select className="input" value={r.attachmentId ?? ''} onChange={event => {
            const file = attachments.find(f => f.id === event.target.value);
            if (file) update(r, { picture: file.picture, generated: false, attachmentId: file.id, example: undefined });
          }}>
            <option value="" disabled>Choose a picture</option>
            {attachments.map(file => <option key={file.id} value={file.id}>{file.name}</option>)}
          </select>
        </label>}
      </div>
      {(illustrate || r.visual !== undefined) && <label className="field"><span>Picture description</span>
        <input className="input" placeholder="Use the scene script" maxLength={1500} value={r.visual ?? ''}
          onChange={e => update(r, { visual: e.target.value }, 'visual' + r.id)} />
      </label>}
      {illustrate && <Button disabled={!r.visual?.trim() && !r.text.trim()} onClick={() => illustrate([r])}>
        {r.picture || r.example ? 'Replace picture' : 'Illustrate scene'}
      </Button>}
    </li>)}</ol>
    <Modal open={!!editing} onClose={() => select(undefined)} title="Rewrite this scene">
      <p>Only the script of this scene will change. Its picture and title stay in place.</p>
      <p className="ag-original">{editing?.text}</p>
      <label className="field"><span>What should the writer change?</span>
        <textarea className="input" rows={3} maxLength={1000} data-focus="" value={request}
          placeholder="Make this shorter and finish with a question." onChange={e => write(e.target.value)} />
      </label>
      <Button variant="primary" disabled={!request.trim() || !rewrite} onClick={() => {
        if (editing) rewrite?.(editing, request.trim());
        select(undefined);
      }}>Rewrite scene</Button>
    </Modal>
  </>;
}

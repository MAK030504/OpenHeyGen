import { FRAME_SIZE, type ExportedVideo } from '@openheygen/contracts';
import { buildTimeline, checkReferences, exportFormats, references, renderProblems, renderProject } from '@openheygen/studio-core';
import { Button, Notice } from '@openheygen/ui-theme';
import { useEffect, useRef, useState } from 'react';
import { clock } from '../pages/common/format.ts';
import { messageOf, useTask } from '../pages/common/use-task.ts';
import { checkBrand } from '../pages/projects/developer/permissions.ts';
import { storeVideo } from '../pages/videos/file.ts';
import { useApp } from '../services.tsx';
import { useEditor } from './context.tsx';
import './timeline.css';

type Cut = { id: string; name: string; updatedAt: number; permissions: NonNullable<ExportedVideo['permissions']> };
type Props = { close: () => void; generate: () => void };

// vendor/freecut builds as a separate same-origin document. Opening the tool
// is the first request for its scripts, media engine or stylesheet.
export default function FreeCutAdapter({ close, generate }: Props) {
  const { store } = useApp();
  const { state, project, timeline } = useEditor();
  const modal = useRef<HTMLDialogElement>(null);
  const frame = useRef<HTMLIFrameElement>(null);
  const active = useRef<Pick<Cut, 'name' | 'permissions'> | null>(null);
  const writing = useRef(false);
  const [cuts, setCuts] = useState<Cut[]>();
  const [name, setName] = useState(project.title + ' · Cut');
  const [issue, setIssue] = useState<string>();
  const [removing, setRemoving] = useState<string>();
  const [pending, setPending] = useState('Opening the timeline…');
  const [editing, setEditing] = useState(false);
  const formats = exportFormats();
  const [format, setFormat] = useState(formats[0]);
  const task = useTask();
  const supported = 'showOpenFilePicker' in window && 'VideoDecoder' in window && 'VideoEncoder' in window && !!navigator.storage?.getDirectory;
  const busy = task.busy || !!pending;
  const projectId = project.id;
  const post = (type: string, payload: object = {}) =>
    frame.current?.contentWindow?.postMessage({ type: 'timeline:' + type, projectId, ...payload }, location.origin);

  useEffect(() => {
    const dialog = modal.current!;
    dialog.showModal();
    return () => dialog.close();
  }, []);

  useEffect(() => {
    let live = true;
    renderProblems(project, store).then(problems => {
      if (live) setIssue(problems[0] ?? '');
    }, error => { if (live) setIssue(messageOf(error)); });
    return () => { live = false; };
  }, [project, store]);

  useEffect(() => {
    if (!supported) return;
    const timeout = setTimeout(() => {
      setPending('');
      task.fail('The timeline did not open. Reload Studio and try again.');
    }, 30000);
    const receive = (event: MessageEvent) => {
      if (event.origin !== location.origin || event.source !== frame.current?.contentWindow || !event.data) return;
      const data = event.data;
      switch (data.type) {
        case 'timeline:ready':
          clearTimeout(timeout);
          post('list');
          break;
        case 'timeline:cuts':
          setCuts(data.cuts);
          setPending('');
          setRemoving(undefined);
          break;
        case 'timeline:editing':
          active.current = { name: data.name, permissions: data.permissions };
          setEditing(true);
          setPending('');
          frame.current?.focus();
          break;
        case 'timeline:error':
          clearTimeout(timeout);
          setPending('');
          setEditing(false);
          task.fail(data.message);
          break;
        case 'timeline:close':
          close();
          break;
        case 'timeline:video': {
          const cut = active.current;
          if (writing.current || !cut || !(data.blob instanceof Blob) || data.blob.size === 0) return;
          writing.current = true;
          void (async () => {
            await checkReferences(store, cut.permissions, 'derive');
            if (!Number.isFinite(data.duration) || data.duration <= 0 || !/^video\//.test(data.mimeType))
              throw Error('The exported movie could not be read. Try a different format.');
            const source = state.getSnapshot().project;
            // Keep the cut's original permissions. Its timing can now differ
            // completely from the script and caption track of the source.
            await storeVideo(store, { ...source, title: cut.name }, {
              blob: data.blob, durationSec: data.duration, mimeType: data.mimeType,
            }, crypto.randomUUID(), cut.permissions);
            post('saved');
          })().catch(error => post('failed', { message: messageOf(error) + ' You can still download this movie.' }))
            .finally(() => { writing.current = false; });
        }
      }
    };
    addEventListener('message', receive);
    return () => { clearTimeout(timeout); removeEventListener('message', receive); };
  }, [projectId, store, state, supported, task.fail, close]);

  const start = (scenes: boolean) => task.run(async ({ signal, onProgress }) => {
    await state.flush();
    const current = state.getSnapshot();
    if (current.conflict || current.save !== 'saved') throw Error('Save your Studio changes before starting a cut.');
    const source = current.project;
    if (scenes) await checkBrand(store, source);
    const permissions = scenes ? references(source) : { avatars: [], recordings: [] };
    await checkReferences(store, permissions, 'derive');
    signal.throwIfAborted();
    const rendered = scenes ? await renderProject({
      store, project: source, format, signal, onProgress: fraction => onProgress({ phase: 'running', fraction }),
    }) : undefined;
    signal.throwIfAborted();
    const plan = buildTimeline(source);
    setPending('Saving the new timeline…');
    post('new', { seed: {
      ...FRAME_SIZE[source.aspect], name: name.trim(), permissions, blob: rendered?.blob,
      starts: scenes ? plan.sceneStarts : [], duration: scenes ? plan.duration : 0,
    } });
  });

  const open = (cut: Cut) => task.run(async ({ signal }) => {
    await checkReferences(store, cut.permissions, 'derive');
    signal.throwIfAborted();
    setPending('Opening your saved cut…');
    post('open', { id: cut.id });
  });

  return <dialog className="studio-timeline" aria-label="Video timeline" ref={modal} onCancel={event => {
    event.preventDefault();
    if (!editing && (!pending || !cuts)) close();
  }}>
    {supported && <iframe ref={frame} title="Studio multitrack editor" hidden={!editing} src="./timeline/index.html" />}
    {!editing && <div className="cut-picker">
      <div className="cut-row"><h2>Video timeline</h2>
        <Button disabled={!!cuts && !!pending} onClick={close}>Back to Studio</Button>
      </div>
      <p>Trim and rearrange scenes, mix sound and add effects without changing the script or original scenes.</p>
      {!supported ? <Notice tone="hint">Open Studio in a recent desktop Chrome or Edge browser to edit video files locally.</Notice> : <>
        {task.error && <Notice tone="danger">{task.error}</Notice>}
        {pending && <p role="status">{pending}</p>}
        {cuts && <>
          {cuts.length > 0 && <section>
            <h3>Saved in this browser</h3>
            {cuts.map(cut => <div className="cut-row" key={cut.id}>
              {removing === cut.id ? <>
                <span>Delete “{cut.name}” and its local timeline media?</span>
                <Button disabled={busy} onClick={() => setRemoving(undefined)}>Keep</Button>
                <Button variant="danger" disabled={busy} onClick={() => { setPending('Removing this cut…'); post('remove', { id: cut.id }); }}>Delete cut</Button>
              </> : <>
                <span>{cut.name}<small>{new Date(cut.updatedAt).toLocaleString()}</small></span>
                <Button disabled={busy} onClick={() => setRemoving(cut.id)}>Delete</Button>
                <Button variant="primary" disabled={busy} onClick={() => void open(cut)}>Reopen</Button>
              </>}
            </div>)}
          </section>}
          <section>
            <h3>New cut</h3>
            <label>Cut name <input disabled={busy} value={name} maxLength={140} onChange={e => setName(e.target.value)} /></label>
            {issue ? <><Notice tone="hint">{issue}</Notice>
              <Button disabled={busy} onClick={generate}>Review scenes</Button></> :
              !format ? <Notice tone="hint">This browser cannot record your scenes. You can still edit imported files.</Notice> : <>
                <p>Keep this tab visible while Studio records {project.scenes.length} {project.scenes.length === 1 ? 'scene' : 'scenes'} ({clock(timeline.duration)}). Each scene becomes a clip.</p>
                {formats.length > 1 && <label>Recording format <select value={format} disabled={busy} onChange={e => setFormat(e.target.value === 'webm' ? 'webm' : 'mp4')}>
                  {formats.map(f => <option key={f} value={f}>{f.toUpperCase()}</option>)}
                </select></label>}
                <Button disabled={busy || !name.trim() || issue === undefined} variant="primary" onClick={() => void start(true)}>Start with scenes</Button>
              </>}
            <Button disabled={busy || !name.trim()} onClick={() => void start(false)}>Start with my files</Button>
            {task.busy && <div role="status" className="cut-row">
              <progress max={1} value={task.progress?.fraction} aria-label="Preparing the timeline" />
              <Button onClick={task.cancel}>Cancel</Button>
            </div>}
          </section>
        </>}
      </>}
    </div>}
  </dialog>;
}

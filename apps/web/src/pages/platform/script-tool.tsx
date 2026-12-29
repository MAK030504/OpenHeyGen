import { useEffect, useMemo, useRef, useState } from 'react';
import { Button, Notice } from '@openheygen/ui-theme';
import { loadFrameFonts } from '@openheygen/studio-core';
import { images, useRender } from '../../modules/common/files.tsx';
import { DraftBar, useVideoInput } from '../../modules/common/media-draft.tsx';
import { useApp } from '../../services.tsx';
import { useToolDraft } from '../common/tool-draft.ts';
import { useTask } from '../common/use-task.ts';
import { handBrief } from '../agent/brief.ts';
import { dimensions } from './quick-video.ts';
import { editScript, renderScript, scriptFrames, scriptProject, type ScriptDraft } from './script-movie.ts';
import { AspectSelect, Heading } from './tools.tsx';

const examples = [
  ['Product launch', 'hero-commercial', 'Meet our new espresso machine.\n\nChoose your beans and grind them fresh.\n\nEnjoy your first cup.'],
  ['Team update', 'hero-studio', 'Welcome to our weekly update.\n\nThis week we shipped our new design.\n\nThank you for testing it with us.'],
  ['Science lesson', 'hero-ocean', 'Where does sunlight disappear in the ocean?\n\nBelow a thousand meters, almost no sunlight remains.\n\nSome animals produce their own light.'],
] as const;
const initial: ScriptDraft = { text: examples[0][2], example: 0, aspect: '16:9', style: 'Marker', time: 0, seconds: 0 };

export function TextTool() {
  const { store } = useApp();
  const draft = useToolDraft('script-video', initial);
  const { text, aspect, style, example, picture, time, seconds } = draft.value;
  const change = (patch: Partial<ScriptDraft>) => draft.set(old => ({ ...old, ...patch }));
  const input = useVideoInput(media => change({ picture: media }), images);
  const task = useTask(), job = useRender('Last script export');
  const busy = task.busy || job.busy || draft.saving || !draft.ready;
  const sample = examples[example]!;
  const project = useMemo(() => scriptProject({ text, aspect, style, seconds, example, time: 0 }), [text, aspect, style, seconds, example]);
  const canvas = useRef<HTMLCanvasElement>(null);
  const [loaded, show] = useState<{ image: ImageBitmap; blob: Blob; source: string | Blob }>();
  const [error, fail] = useState('');
  const source = picture?.blob ?? './showcase/' + sample[1] + '.jpg';
  useEffect(() => {
    let image: ImageBitmap | undefined;
    const abort = new AbortController();
    fail('');
    const load = async () => {
      let blob: Blob;
      if (typeof source === 'string') {
        const response = await fetch(source, { signal: abort.signal });
        if (!response.ok) throw Error();
        blob = await response.blob();
      } else blob = source;
      image = await createImageBitmap(blob);
      if (abort.signal.aborted) image.close();
      else show({ image, blob, source });
    };
    void load().catch(() => {
      if (!abort.signal.aborted) fail('Could not open the background. Choose another example or upload a picture.');
    });
    return () => { abort.abort(); image?.close(); };
  }, [source]);
  const active = loaded?.source === source ? loaded : undefined;
  const frames = useMemo(() => project && active ? scriptFrames(project, active.image) : null, [project, active]);
  useEffect(() => {
    let live = true;
    const context = canvas.current?.getContext('2d');
    if (context && frames) void loadFrameFonts(text).then(() => {
      if (live) frames.paint(context, time);
    }).catch(() => { if (live) fail('The preview could not be drawn. Reload and try again.'); });
    return () => { live = false; };
  }, [frames, time, text]);

  return <section className="hp-split ht-split">
    <div>
      <Heading title="Scripted scenes">Make a silent, captioned video from your words and a picture. No setup needed.</Heading>
      <h2>1. Choose an example or add your picture</h2>
      <div className="ht-examples">
        {examples.map(([name, photo, script], i) => <button
          key={name} disabled={busy} aria-pressed={!picture && example === i}
          onClick={() => change({ example: i, text: script, picture: undefined, time: 0 })}>
          <img src={'./showcase/' + photo + '.jpg'} alt=""/>{name}
        </button>)}
      </div>
      {input.input}
      <div className="ht-actions">
        <Button disabled={busy} onClick={input.choose} {...input.drop}>{picture ? 'Replace picture' : 'Upload picture'}</Button>
        <Button disabled={busy} onClick={input.library}>Media library</Button>
        {picture && <Button disabled={busy} onClick={() => change({ picture: undefined })}>Use example picture</Button>}
      </div>
      {error && <Notice tone="danger">{error}</Notice>}
      {frames && <div className="ht-preview">
        <canvas ref={canvas} {...dimensions(aspect)} aria-label="Caption preview"/>
        <label>Preview · {Math.min(time, frames.duration).toFixed(1)} of {frames.duration}s
          <input type="range" min={0} max={frames.duration} step={.05} value={Math.min(time, frames.duration)}
            onChange={event => draft.replace({ ...draft.value, time: Number(event.target.value) })}/>
        </label>
      </div>}
    </div>
    <div className="hp-box ht-card">
      <fieldset disabled={busy}>
        <h2>2. Edit your script</h2>
        <label>Leave a blank line between scenes.
          <textarea aria-label="Video script" value={text} maxLength={20000} rows={6}
            onChange={e => change({ text: e.target.value, time: 0 })}/>
        </label>
        {!project && <Notice tone="warn">Write between 1 and 1,000 scenes to make a video.</Notice>}
        <div className="ht-pair">
          <AspectSelect value={aspect} onChange={aspect => change({ aspect })}/>
          <label>Captions
            <select value={style} onChange={e => change({ style: e.target.value })}>
              {['Marker', 'Paper', 'Bottom line', 'Two colors', 'Highlighted words', 'Large and centered'].map(s => <option key={s}>{s}</option>)}
            </select>
          </label>
          <label>Scene length
            <select value={seconds} onChange={e => change({ seconds: Number(e.target.value), time: 0 })}>
              <option value={0}>Fit to words</option>
              {[3, 5, 10, 15].map(n => <option key={n} value={n}>{n}s each</option>)}
            </select>
          </label>
        </div>
        <h2>3. Export or add narration in Studio</h2>
        <div className="ht-actions">
          {[false, true].map(mp4 => <button key={String(mp4)} className={mp4 ? 'hg-btn-soft' : 'hg-btn-cyan'}
            disabled={!project || !active} onClick={() => project && active && void job.render((signal, tick) =>
              renderScript(project, active.blob, mp4, signal, tick))}>
            Export {mp4 ? 'MP4' : 'WebM'}
          </button>)}
          <Button disabled={!project || !active} onClick={() => project && active && void task.run(({ signal }) =>
            editScript(store, project, active.blob, picture?.name ?? sample[0] + '.jpg', signal))}>
            Edit {project?.scenes.length ?? 0} {project?.scenes.length === 1 ? 'scene' : 'scenes'} in Studio
          </Button>
          <Button disabled={!text.trim()} onClick={() => handBrief({ text, aspect })}>Plan with Agent</Button>
        </div>
        <small>After export, choose Download below the player. Open Studio to add a voice or change individual scenes.</small>
      </fieldset>
      <DraftBar draft={draft} locked={job.busy || task.busy}/>
      {task.error && <Notice tone="danger">{task.error}</Notice>}
      {job.status}
    </div>
  </section>;
}

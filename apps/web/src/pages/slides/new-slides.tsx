import { Button, Notice } from '@openheygen/ui-theme';
import { WandSparkles } from 'lucide-react';
import { useState } from 'react';
import { useApp } from '../../services.tsx';
import { openNew } from '../common/projects.ts';
import { DataNote, SetupNotice } from '../common/sources.tsx';
import { useTabDraft } from '../common/tab-draft.ts';
import { progressText, useTask } from '../common/use-task.ts';
import { slidesProject, writeScripts } from './write.ts';

const initial = { idea: '' };

export function NewSlides() {
  const app = useApp();
  const source = app.bound('script');
  const writes = Boolean(source?.adapter.script);
  const task = useTask();
  const { draft, patch, clear } = useTabDraft('slides', initial);
  const [open, setOpen] = useState(draft.idea !== '');
  const ready = writes && draft.idea.trim() !== '' && !task.busy;

  const write = () => task.run(async (ctx) => {
    const scripts = await writeScripts(draft.idea, source, ctx);
    if (ctx.signal.aborted) return;
    await openNew(app.store, slidesProject(draft.idea, scripts));
    clear();
  });

  return <>
    <button type="button" className="sl-way sl-new" aria-expanded={open} disabled={task.busy} onClick={() => setOpen(!open)}><i><WandSparkles size={42} strokeWidth={1.6} aria-hidden="true" /></i><span><b>Write new slides</b><small>Start from an idea or pasted text and get slides that become a video.</small></span></button>
    {open ? <form className="sl-form" onSubmit={(e) => { e.preventDefault(); if (ready) void write(); }}>
      <label className="field"><span>Your idea or pasted text</span>
        <textarea className="input" dir="auto" rows={5} maxLength={20_000} placeholder="What are the slides about, and who are they for?"
          value={draft.idea} disabled={task.busy} onChange={(e) => patch({ idea: e.target.value })} />
      </label>
      <p className="small muted">Files are not read here. To use a document, paste its text.</p>
      <SetupNotice stage="script" purpose="Writing slides" />
      {writes ? <><DataNote stage="script" /><p className="small muted">The cost is not known before it runs, because script sources do not report a price.</p></> : null}
      {task.error ? <Notice tone="danger">{task.error}</Notice> : null}{task.warning ? <Notice tone="warn">{task.warning}</Notice> : null}
      <div className="sl-actions">
        {task.busy ? <><span role="status">{progressText(task.progress, 'Writing your slides')}</span><Button variant="quiet" onClick={task.cancel}>Cancel</Button></> : null}
        <Button type="submit" variant="primary" disabled={!ready}>Write slides</Button>
      </div>
    </form> : null}
  </>;
}

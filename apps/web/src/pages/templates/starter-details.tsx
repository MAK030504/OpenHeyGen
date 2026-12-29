import { Button, Notice } from '@openheygen/ui-theme';
import { useMemo } from 'react';
import { useApp } from '../../services.tsx';
import { AvatarSelect } from '../common/avatar-select.tsx';
import { download, fileName } from '../common/format.ts';
import { openNew } from '../common/projects.ts';
import { SceneThumb } from '../common/scene-thumb.tsx';
import { useToolDraft } from '../common/tool-draft.ts';
import { useTask } from '../common/use-task.ts';
import { exportProject } from '../projects/project-file.ts';
import type { Template } from '../templates-data.ts';
import { checkPresenter, fillStarter, initialChoices, quickUpdateExample, starterFields } from './starter.ts';

export function StarterDetails({ template }: { template: Template }) {
  const { store } = useApp();
  const task = useTask();
  const draft = useToolDraft('starter-' + template.id, initialChoices);
  const { values, avatarId } = draft.value;
  const fields = useMemo(() => starterFields(template), [template]);
  const project = useMemo(() => fillStarter(template, draft.value), [template, draft.value]);
  const busy = task.busy || draft.saving || !draft.ready;
  const apply = (file: boolean) => task.run(async ({signal}) => {
    await checkPresenter(store, avatarId);
    signal.throwIfAborted();
    if (file) {
      const blob = await exportProject(store, project);
      signal.throwIfAborted();
      download(blob, fileName(project.title,'json'));
    } else await openNew(store, project);
  });
  return <>
    <p className="muted">{template.summary} Fill in the words below or leave them in brackets to edit in Studio.</p>
    <fieldset className="tp-fields" disabled={busy}>
      {fields.map(field => <label key={field}>
        {field.charAt(0).toUpperCase() + field.slice(1)}
        <input className="input" maxLength={180} value={values[field] ?? ''} onChange={event=>
          draft.set({avatarId,values:{...values,[field]:event.target.value}})}/>
      </label>)}
    </fieldset>
    <div className="pg-row">
      {template.id === 'quick-update' &&
        <Button disabled={busy} onClick={()=>draft.set({avatarId,values:quickUpdateExample.values})}>Try example</Button>}
      <Button disabled={busy || !draft.canUndo} onClick={draft.undo}>Undo</Button>
      <Button disabled={busy || !draft.canRedo} onClick={draft.redo}>Redo</Button>
      <Button disabled={busy || draft.saved} onClick={()=>void draft.save()}>Save choices</Button>
      {draft.saved && <small role="status">Saved in this browser.</small>}
      <Button disabled={busy} onClick={()=>{if(confirm('Clear your saved choices for this layout? Your projects will stay unchanged.')) void draft.clear();}}>Clear choices</Button>
    </div>
    <ol className="pg-scenes">{project.scenes.map((s, i) =>
      <li key={s.id}>
        <div className="pg-thumb"><SceneThumb project={project} scene={i}/></div>
        <p className="small muted">{s.script}</p>
      </li>)}
    </ol>
    {draft.error && <Notice tone="danger">{draft.error}</Notice>}
    {task.error && <Notice tone="danger">{task.error}</Notice>}
    {!avatarId && <p className="small muted">The gallery portrait is an example. Choose a presenter below or leave the scene without one.</p>}
    <fieldset className="pg-row tp-actions" disabled={busy}>
      <AvatarSelect value={avatarId} onChange={avatarId=>draft.set({values,avatarId})}/>
      {avatarId && <Button disabled={busy} onClick={()=>draft.set({values,avatarId:''})}>Remove presenter</Button>}
      <Button disabled={busy} onClick={()=>void apply(true)}>Download project</Button>
      <Button variant="primary" disabled={busy} onClick={()=>void apply(false)}>Use template</Button>
    </fieldset>
    <p className="small muted">Open your own copy in Studio to export a captioned video or add narration. Download project saves an editable file to import from Projects.</p>
  </>;
}

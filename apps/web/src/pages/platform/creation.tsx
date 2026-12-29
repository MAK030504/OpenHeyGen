import type { Project } from '@openheygen/contracts';
import { CAPTION_STYLES, checkReferences, hasConsent, references, sceneDuration } from '@openheygen/studio-core';
import { ArrowRight } from 'lucide-react';
import { useMemo, useState } from 'react';
import { useApp, useCollection } from '../../services.tsx';
import { draftProject, openNew } from '../common/projects.ts';
import { SceneThumb } from '../common/scene-thumb.tsx';
import { useTabDraft } from '../common/tab-draft.ts';
import { useTask } from '../common/use-task.ts';
import { templates } from '../templates-data.ts';
import { checkPresenter, fillStarter, quickUpdateExample } from '../templates/starter.ts';
import './creation.css';

function useStart() {
  const { store, toast } = useApp(),
    task = useTask();
  return {
    start: (p: Project, scene = 0, onSaved?: () => void) => void task.run(async ({signal}) => {
      const used = references(p);
      for (const id of used.avatars) await checkPresenter(store, id);
      await checkReferences(store, used);
      if (scene > 0) {
        const { positionFor } = await import('../../editor/position.ts');
        const position = positionFor(p);
        position.update({ sceneId: p.scenes[scene]!.id });
        try { position.save(); }
        catch { toast('Studio will open on the first scene. Your browser could not remember the selection.'); }
      }
      signal.throwIfAborted();
      await openNew(store, p);
      onSaved?.();
    }),
    busy: task.busy,
    error: task.error ? <p role="alert">{task.error}</p> : null,
  };
}
function sampleProject() {
  const project = fillStarter(templates.find((t) => t.id === 'quick-update')!, quickUpdateExample);
  for (const scene of project.scenes) {
    for (const layer of scene.elements) {
      if (layer.type === 'text') {
        layer.enter = 'rise';
        layer.transitionMs = 500;
      }
    }
  }
  return project;
}

export function Studio() {
  const { start, busy, error } = useStart();
  const [example] = useState(sampleProject);
  const presenters = useCollection('avatars')?.filter(hasConsent);
  const initial = useMemo(() => ({
    scripts: example.scenes.map(s => s.script), scene: 0, presenter: '', captions: example.captions.styleId,
  }), [example]);
  const { draft, patch, clear } = useTabDraft('studio-example', initial, value =>
    Number.isInteger(value.scene) && value.scene >= 0 && value.scene < example.scenes.length &&
    value.scripts.length === example.scenes.length &&
    value.scripts.every(script => typeof script === 'string' && script.length <= 20000) &&
    (!value.captions || CAPTION_STYLES.some(style => style.id === value.captions)),
  );
  const { scripts, scene, presenter, captions } = draft;
  const unavailable = !!presenter && !presenters?.some(avatar => avatar.id === presenter);
  const project = useMemo<Project>(() => ({
    ...example,
    captions: { ...example.captions, enabled: !!captions, styleId: captions || example.captions.styleId },
    scenes: example.scenes.map((s, i) => {
      const edited = { ...s, script: scripts[i]!, avatarId: unavailable ? null : presenter || null };
      // Re-estimate reading time without the template's fixed duration.
      edited.silentDurationSec = Math.min(3600, Math.ceil(sceneDuration({ ...edited, silentDurationSec: undefined })));
      return edited;
    }),
  }), [example, scripts, presenter, unavailable, captions]);
  return (
    <section className="hp-split hp-studio-example">
      <div className="hp-copy">
        <nav aria-label="Breadcrumb">
          <a href="#/">Home</a>
          <ArrowRight size={15} />
          Scene editor
        </nav>
        <h1>Make a video<br /> scene by scene<br /> <em>in Studio</em></h1>
        <p>Turn your script into a video with animated titles, captions and a presenter.</p>
        <p>Try the garden update or start blank. Add your own pictures, clips and narration in Studio.</p>
      </div>
      <div className="hp-editor" role="group" aria-label="Edit the garden update example">
        <label>
          Scene {scene + 1} script
          <textarea
            aria-label="Scene script"
            dir="auto"
            disabled={busy}
            maxLength={20000}
            value={scripts[scene]}
            onChange={e => patch({ scripts: scripts.with(scene, e.currentTarget.value) })}
          />
        </label>
        <div>
          <SceneThumb project={project} scene={scene} />
          <div className="hp-filmstrip" role="group" aria-label="Scenes">
            {project.scenes.map((s, i) => (
              <button key={s.id} aria-label={'Edit scene ' + (i + 1)} aria-pressed={i === scene} disabled={busy} onClick={() => patch({ scene: i })}>
                <SceneThumb project={project} scene={i} />
                <small>{i + 1} · {s.silentDurationSec}s</small>
              </button>
            ))}
          </div>
        </div>
        <div className="hp-example-options">
          <label>Presenter
            <select disabled={busy} value={presenter} onChange={e => patch({ presenter: e.currentTarget.value })}>
              <option value="">No presenter</option>
              {unavailable && <option value={presenter} disabled>{presenters ? 'Unavailable' : 'Loading…'}</option>}
              {presenters?.map(a => <option key={a.id} value={a.id}>{a.name}</option>)}
            </select>
          </label>
          <label>Captions
            <select disabled={busy} value={captions} onChange={e => patch({ captions: e.currentTarget.value })}>
              <option value="">Off</option>
              {CAPTION_STYLES.map(style => <option key={style.id} value={style.id}>{style.name}</option>)}
            </select>
          </label>
          <a href="#/avatars?new=1">Add a presenter</a>
          {unavailable && presenters && <small role="alert">Choose another presenter or select No presenter.</small>}
        </div>
      </div>
      <div className="hp-example-start">
        <button className="hg-btn-cyan" disabled={busy || unavailable} onClick={() => start(project, scene, clear)}>
          Open in Studio <ArrowRight size={17} />
        </button>
        <button className="hg-btn-soft" disabled={busy} onClick={() => start(draftProject({}))}>
          Start blank
        </button>
        {error}
      </div>
    </section>
  );
}

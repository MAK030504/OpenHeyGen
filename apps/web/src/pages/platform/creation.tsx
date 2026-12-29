import type { Project } from '@openheygen/contracts';
import { ArrowRight } from 'lucide-react';
import { useState } from 'react';
import { useApp } from '../../services.tsx';
import { draftProject, openNew } from '../common/projects.ts';
import { SceneThumb } from '../common/scene-thumb.tsx';
import { useTask } from '../common/use-task.ts';
import { templates } from '../templates-data.ts';
import { fillStarter, quickUpdateExample } from '../templates/starter.ts';

function useStart() {
  const { store } = useApp(),
    task = useTask();
  return {
    start: (p: Project, scene = 0) => void task.run(async () => {
      if (scene > 0) {
        const { positionFor } = await import('../../editor/position.ts');
        const position = positionFor(p);
        position.update({ sceneId: p.scenes[scene]!.id });
        position.save();
      }
      await openNew(store, p);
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
  const [project, edit] = useState(sampleProject);
  const [scene, select] = useState(0);
  return (
    <section className="hp-split">
      <div className="hp-copy">
        <nav aria-label="Breadcrumb">
          <a href="#/">Home</a>
          <ArrowRight size={15} />
          Scene editor
        </nav>
        <h1>Make a video in Studio</h1>
        <p>Turn scripts, pictures and clips into scenes with animated text, captions and optional narration.</p>
        <p>Edit the example or start with an empty canvas.</p>
        <button className="hg-btn-cyan" disabled={busy} onClick={() => start(project, scene)}>
          Open in Studio <ArrowRight size={17} />
        </button>
        <button className="hg-btn-soft" disabled={busy} onClick={() => start(draftProject({}))}>
          Start blank
        </button>
        {error}
      </div>
      <div className="hp-editor">
        <label>
          Script
          <textarea
            aria-label="Scene script"
            maxLength={20000}
            value={project.scenes[scene]!.script}
            onChange={(e) =>
              edit({ ...project, scenes: project.scenes.map((s, i) => (i === scene ? { ...s, script: e.target.value } : s)) })
            }
          />
        </label>
        <div>
          <SceneThumb project={project} scene={scene} />
          <div className="hp-filmstrip">
            {project.scenes.map((s, i) => (
              <button key={s.id} aria-label={'Edit scene ' + (i + 1)} aria-pressed={i === scene} onClick={() => select(i)}>
                <SceneThumb project={project} scene={i} />
              </button>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}

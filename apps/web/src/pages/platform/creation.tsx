import type { Project } from '@openheygen/contracts';
import { ArrowLeft, ArrowRight, Pause, Play } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { useApp } from '../../services.tsx';
import { draftProject, openNew } from '../common/projects.ts';
import { SceneThumb } from '../common/scene-thumb.tsx';
import { useTask } from '../common/use-task.ts';
import { PublicAvatars } from '../avatars/public.tsx';
import { templates, TOPICS } from '../templates-data.ts';
import { projectFromTemplate } from '../templates/build.ts';

function useStart() {
  const { store } = useApp(),
    task = useTask();
  return {
    start: (p: Project) => void task.run(() => openNew(store, p)),
    busy: task.busy,
    error: task.error ? <p role="alert">{task.error}</p> : null,
  };
}
export function Studio() {
  const { start, busy, error } = useStart();
  const [project, edit] = useState(() => projectFromTemplate(templates[0]!));
  const [scene, select] = useState(0);
  return (
    <section className="hp-split">
      <div className="hp-copy">
        <nav aria-label="Breadcrumb">
          <a href="#/">Home</a>
          <ArrowRight size={15} />
          Scene editor
        </nav>
        <h1>
          Line up the script,
          <br />
          the voice and
          <br />
          the picture.
        </h1>
        <p>
          Edit a scene in the sample project, then open your copy in Studio. Choose a presenter, add a recording and adjust the timing
          of your layers. Add pictures and titles, rearrange the scenes and preview captions before you export. The sample portrait appears in this preview only.
        </p>
        <button className="hg-btn-cyan" disabled={busy} onClick={() => start(project)}>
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
          <SceneThumb project={project} scene={scene} placeholder />
          <div className="hp-filmstrip">
            {project.scenes.map((s, i) => (
              <button key={s.id} aria-label={'Edit scene ' + (i + 1)} aria-pressed={i === scene} onClick={() => select(i)}>
                <SceneThumb project={project} scene={i} placeholder />
              </button>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}
export function TemplateGallery() {
  const [topic, set] = useState('All');
  const [query, filter] = useState('');
  const { start, busy, error } = useStart();
  const cards = useMemo(() => templates.map((t) => ({ ...t, project: projectFromTemplate(t) })), []);
  const hits = cards.filter(
    (t) => (topic === 'All' || topic === t.topic) && (t.name + ' ' + t.summary).toLowerCase().includes(query.toLowerCase().trim()),
  );
  return (
    <section className="hp-directory">
      <h1>Pick a starting layout</h1>
      <p>Choose a starter layout to edit the script and scenes in your own copy.</p>
      <input
        type="search"
        value={query}
        onChange={(e) => filter(e.target.value)}
        placeholder="Search templates"
        aria-label="Search templates"
      />
      <div className="hp-tabs">
        {['All', ...TOPICS].map((t) => (
          <button key={t} aria-pressed={topic === t} onClick={() => set(t)}>
            {t}
          </button>
        ))}
      </div>
      {error}
      {!hits.length && <p>No matching templates. Try a different topic or phrase.</p>}
      <div className="hp-grid">
        {hits.map((t) => (
          <button key={t.id} disabled={busy} onClick={() => start(t.project)}>
            <SceneThumb project={t.project} placeholder />
            <b>{t.name}</b>
            {t.summary}
            <small>
              {t.aspect} · {t.scenes.length} scenes
            </small>
          </button>
        ))}
      </div>
    </section>
  );
}
export function AvatarGallery() {
  const { start, error } = useStart();
  return (
    <section className="hp-directory">
      <a className="hp-ribbon" href="#/settings?stage=talking-photo">
        See how to add speech to a portrait <ArrowRight size={16} />
      </a>
      <h1>Who will tell your story?</h1>
      <p>Create a presenter from a photo you have permission to use. Choose an illustrated avatar to start a video right away, then add your own words in Studio.</p>
      <a className="hg-btn-cyan" href="#/avatars?new=video">
        Use a portrait <ArrowRight size={17} />
      </a>{' '}
      <a className="hg-btn-soft" href="#/avatars">
        My avatars
      </a>
      <div className="cw cw-wide hp-people">
        {error}
        <PublicAvatars list={false} onPick={(avatarId) => start(draftProject({ avatarId }))} />
      </div>
    </section>
  );
}
const industries = [
  ['Training', 'Help new teammates feel at home', 'avatar-presenter', 'welcome-aboard'],
  ['Sales', 'Show customers how your product works', 'hero-commercial', 'product-tour'],
  ['Education', 'Teach a lesson in three scenes', 'hero-ocean', 'short-lesson'],
  ['Communications', 'Bring the whole team up to date', 'hero-studio', 'quick-update'],
] as const;
export function Enterprise() {
  const [index, show] = useState(0);
  const [paused, pause] = useState(() => matchMedia('(prefers-reduced-motion: reduce)').matches);
  const { start, busy, error } = useStart();
  useEffect(() => {
    if (paused) return;
    const timer = setInterval(() => show((i) => (i + 1) % industries.length), 7000);
    return () => clearInterval(timer);
  }, [paused]);
  const [type, heading, img, id] = industries[index]!;
  return (
    <section>
      <div className="hp-cover" style={{ backgroundImage: `linear-gradient(90deg,#0009,#0002),url('./showcase/${img}.jpg')` }}>
        <b>{type}</b>
        <h1>{heading}</h1>
        <button
          className="hg-btn-cyan"
          disabled={busy}
          onClick={() => start(projectFromTemplate(templates.find((t) => t.id === id)!))}
        >
          Use this template <ArrowRight size={16} />
        </button>
        {error}
        <div>
          <button aria-label={paused ? 'Play project gallery' : 'Keep this project on screen'} onClick={() => pause(!paused)}>
            {paused ? <Play /> : <Pause />}
          </button>
          <button
            aria-label="Show earlier project"
            onClick={() => {
              pause(true);
              show((index - 1 + industries.length) % industries.length);
            }}
          >
            <ArrowLeft />
          </button>
          <button
            aria-label="Show following project"
            onClick={() => {
              pause(true);
              show((index + 1) % industries.length);
            }}
          >
            <ArrowRight />
          </button>
        </div>
      </div>
      <div className="hp-directory">
        <h2>Tools for teams</h2>
        <p>
          Prepare a reusable brand kit and produce a batch of videos. Share project files directly with your team. This workspace runs
          in your browser.
        </p>
        <div className="hp-tabs">
          <a href="#/brand">Brand Systems</a>
          <a href="#/batch">Batch Mode</a>
          <a href="#/projects?invite=1">Share a project</a>
        </div>
      </div>
    </section>
  );
}

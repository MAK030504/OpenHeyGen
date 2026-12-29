import type { Project } from '@openheygen/contracts';
import { Button, IconButton, Modal, Notice } from '@openheygen/ui-theme';
import { ArrowRight, FilePenLine, Link2, SlidersHorizontal, X } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { AppPage } from '../modules/frame.tsx';
import { go, useRoute } from '../router.ts';
import { useApp, useProjects } from '../services.tsx';
import { pendingVideo, forgetVideo } from './translate/transfer.ts';
import { useVideoTranslation } from './translate/video.tsx';
import { LipSync } from './translate/lipsync.tsx';
import { plural } from './common/format.ts';
import { SceneThumb } from './common/scene-thumb.tsx';
import { DataNote, SetupNotice } from './common/sources.tsx';
import { Loading, SearchBox } from './common/ui.tsx';
import { progressText, useTask } from './common/use-task.ts';
import { LANGUAGES } from './common/languages.ts';
import { readDocument } from './common/draft-text.ts';
import { termStore } from './glossary/terms.ts';
import { protectTranslation } from './glossary/apply.ts';
import { LanguagePicker } from './translate/language-picker.tsx';
import { useTabDraft } from './common/tab-draft.ts';
import { translationLines } from './translate/copy.ts';
import { Review, type Result } from './translate/review.tsx';
import './common/cards.css';
import './translate/translate.css';

export default function Translate() {
  const projectId = useRoute().query.get('project') ?? '';
  const [targets, setTargets] = useState<string[]>([]);
  return <Translator key={projectId} projectId={projectId} targets={targets} onChoose={setTargets} />;
}

function Translator({
  projectId,
  targets,
  onChoose,
}: {
  projectId: string;
  targets: string[];
  onChoose: (languages: string[]) => void;
}) {
  const app = useApp(),
    projects = useProjects();
  const [incoming] = useState(pendingVideo);
  useEffect(forgetVideo, []);
  const [initial] = useState(() => ({
    languages: incoming?.language ? [incoming.language] : targets,
    original: '',
    revision: 0,
    includeLayers: false,
    results: [] as Result[],
    transcript: '',
    music: true,
    captions: '',
    speed: 0,
  }));
  const { draft, patch, clear } = useTabDraft(
    'translate.' + projectId,
    initial,
    (d) =>
      d.languages.every((l) => typeof l === 'string' && l.trim()) &&
      d.results.every(
        (r) =>
          r && typeof r.language === 'string' && Array.isArray(r.texts) && r.texts.every((t) => typeof t === 'string'),
      ),
    projectId ? undefined : {},
  );
  const { revision, includeLayers, results, transcript, music, speed, captions } = draft;
  const [choosing, setChoosing] = useState(false),
    [over, setOver] = useState(false),
    [advanced, showAdvanced] = useState(false);
  const review = useRef<HTMLElement>(null);
  const task = useTask(),
    source = app.bound('translate');
  const dubbing = useRoute().id === 'ai-dubbing';
  const video = useVideoTranslation(targets, incoming);
  const { languages, original } = projectId ? draft : video.draft.value;
  const selectLanguages = (change: Partial<Pick<typeof draft, 'languages' | 'original'>>) => {
    if (projectId) patch(change);
    else video.draft.set(previous => ({ ...previous, ...change }));
  };
  const choose = (id: string) => {
    onChoose(languages);
    setChoosing(false);
    go(id ? 'translate?project=' + encodeURIComponent(id) : 'translate');
  };
  const project = projects?.find((p) => p.id === projectId);
  const paragraphs = transcript.trim() ? transcript.trim().split(/\n\s*\n/) : [];
  const copy = project
    ? {
        ...project,
        music: music ? project.music : null,
        captions: { ...project.captions, enabled: captions ? captions === 'on' : project.captions.enabled },
        scenes: project.scenes.map((s, i) => ({ ...s, script: paragraphs[i] ?? s.script })),
      }
    : undefined;
  const lines = copy ? translationLines(copy, includeLayers) : [];
  const count = new Set(lines.map((l) => l.scene)).size;
  const hasLayers = project?.scenes.some((s) => s.elements.some((el) => el.type === 'text' && el.text.trim()));
  const selected = results.filter((r) => languages.includes(r.language));
  const pending = languages.filter((l) => !results.some((r) => r.language === l));
  const stale =
    results.length > 0 && (revision !== project?.updatedAt || results.some((r) => r.texts.length !== lines.length));
  const canStart = !stale && !task.busy && !!lines.length && !!pending.length;
  const translate = (manual = false) =>
    task.run(async (ctx) => {
      const stage = source?.adapter.translate;
      if (!copy || !canStart) return;
      if (paragraphs.length && paragraphs.length !== copy.scenes.length)
        throw Error('Use one paragraph per scene, separated by blank lines.');
      const current = await app.store.projects.get(copy.id);
      if (!current || current.trashedAt || current.updatedAt !== copy.updatedAt)
        throw Error('The original project changed. Reload this page before translating.');
      if (
        !manual &&
        stage &&
        source?.adapter.manifest.location === 'remote' &&
        !confirm(
          `Send ${lines.length} text items to ${source.adapter.manifest.name} for ${pending.join(', ')}? The exact charge is unknown.`,
        )
      )
        return;
      const next = [...results];
      for (const language of pending) {
        if (ctx.signal.aborted) return;
        let values = lines.map(() => '');
        if (!manual && source && stage) {
          const rules = protectTranslation(
            termStore.get(),
            language,
            lines.map((l) => l.text),
          );
          const { texts } = await stage.translate(
            { texts: rules.inputs, sourceLanguage: original || undefined, targetLanguage: language },
            { credentials: source.credentials, ...ctx },
          );
          if (ctx.signal.aborted) return;
          if (
            !Array.isArray(texts) ||
            texts.length !== lines.length ||
            texts.some((t) => typeof t !== 'string' || !t.trim())
          )
            throw new Error(`The translation to ${language} came back incomplete. Try again.`);
          values = texts.map((t, i) => rules.restore(t, i));
        }
        next.push({ language, texts: values });
        patch({ revision: copy.updatedAt, results: [...next] });
      }
      requestAnimationFrame(show);
    });
  const show = () => {
    review.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    review.current?.focus({ preventScroll: true });
  };

  return (
    <AppPage title={dubbing ? 'Dub a video' : 'Give a project a second language'} name={dubbing ? 'Dub a video' : 'Language versions'} className="tr">
      <p className="small muted">{dubbing
        ? 'Replace the soundtrack with your own recordings or generated voices, one line at a time.'
        : 'Translate a script or video, review the words and export captions or a dubbed copy.'}</p>
      <nav className="tr-pills" aria-label="Translation">
        <a href="#/translate" aria-current={!dubbing ? 'page' : undefined}>
          Translate
        </a>
        <a href="#/translate/ai-dubbing" aria-current={dubbing ? 'page' : undefined}>Dub video</a>
        <a href="#/glossary">Glossary & Rules</a>
      </nav>
      <form
        inert={task.busy || (!projectId && video.locked)}
        className="tr-form"
        onSubmit={(e) => {
          e.preventDefault();
          if (!projectId && video.media) void video.translate();
          else void translate();
        }}
      >
        <div>
          Source video language
          <select
            aria-label="Source video language"
            className="tr-field"
            value={original}
            disabled={!!results.length}
            onChange={(e) => selectLanguages({ original: e.target.value })}
          >
            <option value="">Auto-detect</option>
            {LANGUAGES.map((l) => (
              <option key={l}>{l}</option>
            ))}
          </select>
        </div>
        <ArrowRight size={18} aria-hidden="true" />
        <div>
          <span>
            Translate it into<em aria-hidden="true"> *</em>
          </span>
          <LanguagePicker value={languages} onChange={(languages) => selectLanguages({ languages })} />
        </div>
        <div>
          Video tools
          <LipSync media={projectId ? undefined : video.media} />
        </div>
        <Button
          type="submit"
          variant="primary"
          aria-label={count && source?.adapter.translate ? `Translate ${plural(count, 'scene')}` : undefined}
          disabled={!projectId && video.media ? !video.ready : !canStart}
        >
          {project && !source?.adapter.translate ? 'Start' : 'Translate'}
        </Button>
      </form>
      {project && !source?.adapter.translate ? (
        <p className="small muted">
          Choose languages and press Start to enter translations yourself.{' '}
          <a href="#/settings?stage=translate">Set up automatic translation</a>
        </p>
      ) : null}
      {task.busy ? (
        <div className="pg-row">
          <span role="status">{progressText(task.progress, 'Working...')}</span>
          <Button variant="quiet" onClick={task.cancel}>
            Cancel
          </Button>
        </div>
      ) : null}
      {task.error ? <Notice tone="danger">{task.error}</Notice> : null}
      {!projectId && video.work}
      {!projects || (!projectId && !video.draft.ready) ? (
        <Loading />
      ) : projectId && !project ? (
        <Notice tone="warn">This project is missing or in the trash. <a href="#/translate">Choose another source</a>.</Notice>
      ) : !projectId && video.media ? (
        video.view
      ) : project ? (
        <>
          {count ? null : (
            <Notice tone="warn">
              This project has no script yet. <a href={`#/studio/${project.id}`}>Open it in the studio</a> and write
              one.
            </Notice>
          )}
          <section className="tr-card" aria-label="Chosen project">
            <div className="tr-top">
              <i>
                <SceneThumb project={project} />
              </i>
              <h2>{project.title}</h2>
              <span>{plural(count, 'scene')}</span>
            </div>
            <div className="tr-picture">
              <SceneThumb project={project} />
              <IconButton label="Choose something else" disabled={task.busy} onClick={() => choose('')}>
                <X size={17} />
              </IconButton>
            </div>
            {hasLayers ? (
              <label className="pg-check">
                <input
                  type="checkbox"
                  disabled={task.busy || !!results.length}
                  checked={includeLayers}
                  onChange={(e) => patch({ includeLayers: e.target.checked })}
                />
                Include on-screen text
              </label>
            ) : null}
            <div className="tr-end">
              <button type="button" disabled={task.busy} onClick={() => showAdvanced(true)} className="btn btn-quiet">
                <SlidersHorizontal size={16} aria-hidden="true" />
                Advanced Settings
              </button>
              {source?.adapter.translate && pending.length ? (
                <Button disabled={!canStart} onClick={() => void translate(true)}>
                  Enter translations
                </Button>
              ) : null}
              {results.length ? (
                <Button
                  variant="quiet"
                  disabled={task.busy}
                  onClick={() => {
                    if (confirm('Discard all translation drafts for this project in this tab?')) {
                      task.cancel();
                      patch({ results: [], revision: 0 });
                    }
                  }}
                >
                  Discard drafts
                </Button>
              ) : null}
              <Button disabled={!selected.length || stale || task.busy} onClick={show}>
                <FilePenLine size={16} aria-hidden="true" />
                Review and edit script
              </Button>
            </div>
          </section>
          <DataNote stage="translate" />
          {stale ? (
            <Notice tone="warn">
              The original project changed. Discard the drafts to translate the current version.
            </Notice>
          ) : results.length ? (
            <p className="small muted">
              Drafts stay in this tab. Select a language again to see your edits.{' '}
              {pending.length
                ? `Still to translate — ${pending.join(', ')}. Press ${source?.adapter.translate ? 'Translate' : 'Start'} to work on these languages.`
                : ''}
            </p>
          ) : null}
        </>
      ) : (
        <>
          <section
            className={`tr-drop ${over ? 'tr-over' : ''}`}
            aria-label="Source clip"
            onDragOver={(e) => {
              e.preventDefault();
              setOver(true);
            }}
            onDragLeave={() => setOver(false)}
            onDrop={(e) => {
              e.preventDefault();
              setOver(false);
              video.drop.onDrop(e);
            }}
          >
            <h2>{dubbing ? 'Drop a video here to replace its audio' : 'Drop your video here to translate it'}</h2>
            <p>Choose a video you have permission to use. MP4, MOV or WebM, up to 512 MB.</p>
            <p>The original stays untouched. Direct links need to allow browser access.</p>
            <div>
              <button type="button" onClick={video.choose} className="btn btn-primary">
                Browse local files
              </button>
              <Button onClick={video.library}>Select a library video</Button>
              {!dubbing && <Button onClick={() => setChoosing(true)}>Select an existing project</Button>}
              {video.example}
            </div>
          </section>
          <div className="tr-or">OR</div>
          <button type="button" onClick={video.link} className="tr-field tr-link">
            <Link2 size={16} aria-hidden="true" />
            <span>Paste the address of a video</span>
          </button>
          {dubbing
            ? <SetupNotice stage="voice" purpose="Generated dubbing">You can still use recordings from this device.</SetupNotice>
            : <SetupNotice stage="translate" purpose="Automatic translation">You can also enter translated lines yourself.</SetupNotice>}
        </>
      )}
      {project ? (
        <Modal title="Advanced Settings" open={advanced} onClose={() => showAdvanced(false)}>
          <div className="pg-stack">
            <label className="pg-check">
              <input type="checkbox" checked={music} onChange={(e) => patch({ music: e.target.checked })} />
              Keep background music
            </label>
            <label className="pg-check">
              <input
                type="checkbox"
                checked={captions ? captions === 'on' : project.captions.enabled}
                onChange={(e) => patch({ captions: e.target.checked ? 'on' : 'off' })}
              />
              Show translated captions
            </label>
            <label>
              Speaking speed
              <select className="input" value={speed || ''} onChange={(e) => patch({ speed: Number(e.target.value) })}>
                <option value="">Use voice speed</option>
                {[0.75, 1, 1.25, 1.5].map((v) => (
                  <option key={v} value={v}>
                    {v}×
                  </option>
                ))}
              </select>
            </label>
            <label>
              Replace source transcript · {project.scenes.length} paragraphs
              <textarea
                className="input"
                placeholder="One paragraph per scene, separated by a blank line"
                disabled={!!results.length}
                value={transcript}
                onChange={(e) => patch({ transcript: e.target.value })}
              />
            </label>
            <input
              disabled={!!results.length}
              type="file"
              accept=".md,.txt,.vtt,.srt"
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) void task.run(async () => patch({ transcript: await readDocument(f) }));
              }}
            />
            {task.error ? <Notice tone="danger">{task.error}</Notice> : null}
            <p>Settings apply to the copies. Discard drafts to replace the source transcript.</p>
            <Button onClick={() => showAdvanced(false)}>Done</Button>
          </div>
        </Modal>
      ) : null}
      {copy && !stale && selected.length ? (
        <Review
          speed={speed || undefined}
          ref={review}
          project={copy}
          lines={lines}
          results={selected}
          task={task}
          onEdit={(r) => patch({ results: results.map((x) => (x.language === r.language ? r : x)) })}
          onSaved={(saved) => {
            const remaining = results.filter((r) => !saved.includes(r.language));
            const targets = languages.filter((l) => !saved.includes(l));
            if (remaining.length || targets.length) patch({ results: remaining, languages: targets });
            else clear();
          }}
        />
      ) : null}
      <p className="small muted">
        For finished videos, import a script or transcribe speech on this device. Dubbing replaces the original
        soundtrack.
      </p>
      <Modal title="Select a project" open={choosing} onClose={() => setChoosing(false)} width={560}>
        {choosing ? <Chooser projects={projects ?? []} onPick={choose} /> : null}
      </Modal>
    </AppPage>
  );
}
function Chooser({ projects, onPick }: { projects: Project[]; onPick: (id: string) => void }) {
  const [query, setQuery] = useState('');
  const shown = projects
    .filter((p) => p.title.toLowerCase().includes(query.trim().toLowerCase()))
    .sort((a, b) => b.updatedAt - a.updatedAt);
  if (!projects.length)
    return (
      <>
        <p>There are no projects to translate yet. Create one first.</p>
        <div className="pg-row">
          <a className="btn" href="#/home">
            Start a project
          </a>
        </div>
      </>
    );
  return (
    <>
      <SearchBox label="Search projects" value={query} onChange={setQuery} />
      {shown.length ? (
        <ul className="tr-list">
          {shown.map((p) => (
            <li key={p.id}>
              <button type="button" onClick={() => onPick(p.id)}>
                <i>
                  <SceneThumb project={p} />
                </i>
                <span>{p.title}</span>
                <small>{plural(p.scenes.length, 'scene')}</small>
              </button>
            </li>
          ))}
        </ul>
      ) : (
        <p className="muted">No projects match.</p>
      )}
    </>
  );
}

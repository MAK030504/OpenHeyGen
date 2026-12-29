import { NOTE_LIMIT, type SceneAction, type Project } from '@openheygen/contracts';
import { renderProject, createScene } from '@openheygen/studio-core';
import { Button, Notice } from '@openheygen/ui-theme';
import { useState } from 'react';
import { download, fileName } from '../../pages/common/format.ts';
import { useTask } from '../../pages/common/use-task.ts';
import { checkBrand } from '../../pages/projects/developer/permissions.ts';
import { useApp } from '../../services.tsx';
import { useEditor, usePanelHead } from '../context.tsx';
import { branches, interactivePage } from '../interactive.ts';
import { Appearance, BranchMap } from './branch-map.tsx';
import { coursePackage, updateAddress } from '../course/package.ts';
import { QuizEditor, TryInteractions } from './quiz.tsx';
import { dataUrl } from '../video-layer.ts';

export default function InteractivityPanel() {
  const { scene, sceneIndex, project, state, openTool, page, live } = useEditor();
  const { store } = useApp();
  const task = useTask();
  const [progress, setProgress] = useState(0);
  const appearance = page === 'appearance';
  const course = project.course ?? {version:'1.2', threshold:80, hosted:false, address:''};
  const {version, threshold, hosted, address} = course;
  const editCourse = (patch: Partial<NonNullable<Project['course']>>) =>
    state.update(p => ({...p, course:{...course, ...patch}}), {key:'course.' + Object.keys(patch)[0]});
  const comments = page === 'comments';
  usePanelHead(comments ? 'Comments' : null);
  const actions = scene.interactions ?? [];
  const branching = actions.some(a => a.url === undefined);
  const set = (interactions: SceneAction[], key?: string) =>
    state.updateScene(scene.id, { interactions }, key ? { key: scene.id + key } : undefined);
  const exportPage = (kind: 'html' | 'zip' | 'update') =>
    task.run(async ({ signal }) => {
      branches(live);
      const update = kind === 'zip' && hosted ? updateAddress(address) : undefined;
      if (update) {
        const zip = await coursePackage(live, null, {version, threshold, update});
        signal.throwIfAborted();
        download(zip, fileName(project.title, 'zip'));
        return;
      }
      setProgress(0);
      await checkBrand(store, live);
      const { blob, mimeType } = await renderProject({ store, project: live, signal, onProgress: setProgress });
      const media = blob.slice(0, blob.size, mimeType.split(';')[0]);
      const output = kind === 'html'
        ? new Blob([interactivePage(live, await dataUrl(media))], { type: 'text/html' })
        : await coursePackage(live, media, { version, threshold, update }, kind === 'update');
      signal.throwIfAborted();
      download(output, fileName(project.title + (kind === 'update' ? ' update' : ''), kind === 'html' ? 'html' : 'zip'));
    });
  if (comments) return <Comments key={scene.id} />;
  return (
    <div className="ed-stack">
      <h3>Scene {sceneIndex + 1}</h3>
      <p className="small muted">Test a quiz, offer a link or let viewers choose the next scene.</p>
      <TryInteractions />
      <div role="group" className="ed-row" aria-label="Interaction settings">
        <Button aria-pressed={!appearance} variant={appearance ? 'quiet' : 'primary'} onClick={() => openTool('interactivity')}>Content</Button>
        <Button aria-pressed={appearance} variant={appearance ? 'primary' : 'quiet'} onClick={() => openTool('interactivity','appearance')}>Appearance</Button>
      </div>
      {appearance ? <Appearance/> : <>
      {project.scenes.some(s => s.interactions?.some(a => a.url === undefined)) && <BranchMap/>}
      <QuizEditor />
      {(actions.length > 0 || scene.quiz) && <label className="ed-switch">
        <span>Wait for click{branching && <small>Required for scene jumps</small>}</span>
        <input type="checkbox" role="switch" checked={branching || scene.waitForClick !== false} disabled={branching}
          onChange={e => state.updateScene(scene.id, { waitForClick: e.target.checked })}/>
      </label>}
      {actions.length > 0 && (
        <label className="field">
          Button prompt
          <input
            className="input"
            maxLength={240} data-doc
            value={actions[0]?.question ?? ''}
            placeholder="What would you like to see?"
            onChange={(e) =>
              set(
                actions.map((a) => ({ ...a, question: e.target.value })),
                'question',
              )
            }
          />
        </label>
      )}
      {actions.map((action, i) => (
        <div className="ed-form" key={i}>
          <label className="field">
            Button {i + 1}
            <input
              className="input"
              maxLength={80} data-doc
              value={action.label}
              onChange={(e) =>
                set(
                  actions.map((a, j) => (j === i ? { ...a, label: e.target.value } : a)),
                  'label' + i,
                )
              }
            />
          </label>
          {action.url !== undefined ? <label className="field">Website URL
            <input type="url" className="input" data-doc maxLength={2048} placeholder="https://" value={action.url}
              onChange={e => set(actions.map((a, j) => i === j ? { ...a, url: e.target.value } : a), 'url' + i)} />
          </label> : <label className="field">
            Jump to
            <select
              className="input"
              value={action.target}
              onChange={(e) => set(actions.map((a, j) => (j === i ? { ...a, target: e.target.value } : a)))}
            >
              {!project.scenes.some((s) => s.id === action.target) && (
                <option value={action.target}>Missing scene</option>
              )}
              {project.scenes.map((s, j) => (
                <option key={s.id} value={s.id}>
                  Scene {j + 1}
                  {scene.id === s.id ? ' · Replay' : ''}
                </option>
              ))}
            </select>
          </label>}
          <Button variant="quiet" onClick={() => set(actions.filter((_, j) => j !== i))}>
            Remove button
          </Button>
        </div>
      ))}
      <Button
        disabled={actions.length >= 20}
        onClick={() =>
          set([
            ...actions,
            {
              label: project.scenes[sceneIndex + 1] ? 'Next scene' : 'Replay',
              target: project.scenes[sceneIndex + 1]?.id ?? scene.id,
              question: actions[0]?.question ?? '',
            },
          ])
        }
      >
        Add button
      </Button>
      <Button disabled={actions.length >= 20} onClick={() => set([...actions, {
        label: 'Learn more', url: '', target: scene.id, question: actions[0]?.question ?? '',
      }])}>Add web link</Button>
      <Button disabled={actions.length >= 20 || project.scenes.length >= 1000} onClick={() => {
        const child = createScene();
        const jump = {label:'Explore this path', target:child.id, question:actions[0]?.question ?? ''};
        state.update(p => ({...p, scenes:[
          ...p.scenes.slice(0, sceneIndex),
          {...scene, interactions:[...actions, jump]}, child,
          ...p.scenes.slice(sceneIndex+1),
        ]}));
        state.select(child.id);
      }}>Branch to a new scene</Button>
      </>}
      <p className="small muted">
        Generate all scenes first. Download a self-contained web page with the video and buttons. Keep this tab visible
        during export.
      </p>
      {task.busy ? (
        <Button onClick={task.cancel}>Cancel export · {Math.round(progress * 100)}%</Button>
      ) : (
        <Button variant="primary" onClick={() => void exportPage('html')}>
          Download interactive HTML
        </Button>
      )}
      <details className="ed-paths">
        <summary>SCORM course</summary>
        <div className="ed-stack">
          <label className="field">Learning system
            <select className="input" value={version} onChange={e => editCourse({version:e.target.value as typeof version})}>
              <option value="1.2">SCORM 1.2</option><option value="2004">SCORM 2004 · 4th edition</option>
            </select>
          </label>
          <label className="field">Complete after watching {threshold}%
            <input type="range" min={1} max={100} value={threshold} onChange={e => editCourse({threshold:Number(e.target.value)})}/>
          </label>
          <p className="small muted">Only played time counts. Branches may skip scenes. Quizzes report the latest answer per attempted question.</p>
          <label className="ed-switch">Use hosted updates
            <input type="checkbox" checked={hosted} onChange={e => editCourse({hosted:e.target.checked})} />
          </label>
          {hosted && <>
            <p className="small muted">Extract the update files to your website. Allow your LMS origin to read them. Replace both files after edits. Students start the new version on their next launch.</p>
            <Button disabled={task.busy} onClick={() => void exportPage('update')}>Download update files</Button>
            <label className="field">Published course address
              <input className="input" type="url" data-doc maxLength={2048} placeholder="https://example.org/course.json" value={address} onChange={e => editCourse({address:e.target.value})}/>
            </label>
            <p className="small muted">Use a public link without a key. Everyone with the package or the project file can see it.</p>
          </>}
          <Button disabled={task.busy} onClick={() => void exportPage('zip')}>Download SCORM package</Button>
        </div>
      </details>
      {task.error && <Notice tone="danger">{task.error}</Notice>}
      <Button onClick={() => openTool('interactivity', 'comments')}>Scene comments</Button>
    </div>
  );
}
function Comments() {
  const { scene, sceneIndex, state, project } = useEditor();
  const [author, setAuthor] = useState('');
  const [text, setText] = useState('');
  const [reply, setReply] = useState('');
  const all = project.notes ?? [];
  const notes = all.filter((n) => n.author && n.sceneId === scene.id);
  const add = () => {
    state.setNotes((rows) => [
      ...rows,
      {
        id: crypto.randomUUID(),
        sceneId: scene.id,
        createdAt: Date.now(),
        text: text.trim(),
        author: author.trim(),
        done: false,
        ...(reply && { replyTo: reply }),
      },
    ]);
    setText('');
    setReply('');
  };
  return (
    <div className="ed-stack">
      <h3>Scene {sceneIndex + 1}</h3>
      <p className="small muted">
        Comments are saved locally. Send a project file to exchange feedback. Display names are unverified.
      </p>
      <label className="field">
        Display name
        <input className="input" value={author} maxLength={80} onChange={(e) => setAuthor(e.target.value)} />
      </label>
      <label className="field">
        {reply ? 'Reply to ' + notes.find((n) => n.id === reply)?.author : 'Comment'}
        <textarea
          className="input"
          value={text}
          maxLength={NOTE_LIMIT.chars}
          onChange={(e) => setText(e.target.value)}
        />
      </label>
      <Button
        variant="primary"
        disabled={!text.trim() || !author.trim() || all.length >= NOTE_LIMIT.count}
        onClick={add}
      >
        {reply ? 'Post reply' : 'Post comment'}
      </Button>
      {reply && <Button onClick={() => setReply('')}>Cancel reply</Button>}
      {notes
        .filter((n) => !n.replyTo)
        .map((n) => (
          <div className="ed-form" key={n.id}>
            {[n, ...notes.filter((r) => r.replyTo === n.id)].map((r) => (
              <div key={r.id} style={{ paddingLeft: r.replyTo ? 16 : 0, overflowWrap: 'anywhere' }}>
                <b>{r.author}</b> <small>{new Date(r.createdAt).toLocaleString()}</small>
                <p>{r.text}</p>
              </div>
            ))}
            <div className="ed-row">
              <Button onClick={() => setReply(n.id)}>Reply</Button>
              <Button
                onClick={() =>
                  state.setNotes((rows) => rows.map((row) => (row.id === n.id ? { ...row, done: !row.done } : row)))
                }
              >
                {n.done ? 'Reopen' : 'Resolve'}
              </Button>
              <Button
                variant="quiet"
                onClick={() => {
                  if (reply === n.id) setReply('');
                  state.setNotes((rows) => rows.filter((row) => row.id !== n.id && row.replyTo !== n.id));
                }}
              >
                Delete thread
              </Button>
            </div>
          </div>
        ))}
    </div>
  );
}

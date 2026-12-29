import type { SceneQuiz } from '@openheygen/contracts';
import { Button, IconButton, Modal, Notice } from '@openheygen/ui-theme';
import { CircleHelp, Plus, Trash2 } from 'lucide-react';
import { useState, type CSSProperties } from 'react';
import { useEditor } from '../context.tsx';
import { Thumb } from '../frames.tsx';
import { branches, defaultStyle } from '../interactive.ts';
import './quiz.css';

export function QuizEditor() {
  const { scene, state } = useEditor();
  const quiz = scene.quiz;
  if (!quiz) return <Button onClick={() => state.updateScene(scene.id, { quiz: {
    question: '', explanation: '', answers: [{ label: '', correct: true }, { label: '', correct: false }],
  } })}><CircleHelp size={16} /> Add quiz</Button>;
  const set = (patch: Partial<SceneQuiz>, key?: string) =>
    state.updateScene(scene.id, { quiz: { ...quiz, ...patch } }, key ? { key: scene.id + 'quiz' + key } : undefined);
  const edit = (i: number, patch: Partial<SceneQuiz['answers'][number]>, key?: string) =>
    set({ answers: quiz.answers.map((a, j) => j === i ? { ...a, ...patch } : a) }, key);
  return <section className="ed-quiz">
    <div className="ed-row"><h3>Quiz</h3><IconButton label="Remove quiz" onClick={() => state.updateScene(scene.id, { quiz: undefined })}><Trash2 size={16}/></IconButton></div>
    <label className="field">Quiz question
      <textarea className="input" data-doc placeholder="What did you learn?" maxLength={240} value={quiz.question} onChange={e => set({ question: e.target.value }, 'question')} />
    </label>
    <p className="small muted">Check every correct answer. Viewers can try again after feedback.</p>
    {quiz.answers.map((a, i) => <div className="ed-row" key={i}>
      <input type="checkbox" aria-label={'Correct answer ' + (i + 1)} checked={a.correct} onChange={e => edit(i, { correct: e.target.checked })} />
      <input className="input" data-doc aria-label={'Answer ' + (i + 1)} placeholder={'Answer ' + (i + 1)} maxLength={160} value={a.label} onChange={e => edit(i, { label: e.target.value }, 'answer' + i)} />
      <IconButton label={'Remove answer ' + (i + 1)} disabled={quiz.answers.length <= 2} onClick={() => set({ answers: quiz.answers.filter((_, j) => j !== i) })}><Trash2 size={14} /></IconButton>
    </div>)}
    <Button disabled={quiz.answers.length >= 12} onClick={() => set({ answers: [...quiz.answers, { label: '', correct: false }] })}><Plus size={14}/>Add answer</Button>
    <label className="field">Feedback
      <textarea className="input" data-doc placeholder="Explain the answer (optional)" maxLength={600} value={quiz.explanation} onChange={e => set({ explanation: e.target.value }, 'feedback')}/>
    </label>
  </section>;
}

export function TryInteractions() {
  const { live, images, sceneIndex } = useEditor();
  const [index, move] = useState<number | null>(null);
  const [selected, select] = useState<number[]>([]);
  const [result, grade] = useState<boolean | null>(null);
  function go(to: number | null) { move(to); select([]); grade(null); }
  let graph;
  try { graph = branches(live); }
  catch (error) { return <Notice tone="warn">{(error as Error).message}</Notice>; }
  const current = index ?? sceneIndex;
  const node = graph[current];
  const quiz = node?.quiz;
  const multi = quiz && quiz.answers.filter(a => a.correct).length > 1;
  const style = node?.style ?? defaultStyle;
  const [r, g, b] = [1,3,5].map(i => parseInt(style.accent.slice(i, i+2),16)) as [number,number,number];
  const last = current === graph.length - 1;
  return <>
    <Button onClick={() => go(sceneIndex)}>Test interactions</Button>
    {node && index !== null && <Modal title={'Test interactions · Scene ' + (index + 1)} open width={680} onClose={() => go(null)}>
      <div className="ed-trial" style={{ fontFamily: style.font, '--choice':style.accent,
        '--ink': r*.299+g*.587+b*.114 > 145 ? 'black' : 'white' } as CSSProperties}>
        <div className="ed-trial-frame">
        <Thumb project={live} index={index} images={images} width={620}/>
        <div key={index} className={'ed-trial-choices ' + style.position}>
        {quiz && <>
          <h3>{quiz.question}</h3>
          <p>{multi ? 'Select all correct answers' : 'Choose one answer'}</p>
          {quiz.answers.map((answer, i) => <label key={i}>
            <input type={multi ? 'checkbox' : 'radio'} name="answer" checked={selected.includes(i)} disabled={result === true}
              onChange={e => { grade(null); select(!multi ? [i] : e.target.checked ? [...selected, i] : selected.filter(j => j !== i)); }} /> {answer.label}
          </label>)}
          <Button disabled={!selected.length || result === true} onClick={() => grade(quiz.answers.every((a, i) => selected.includes(i) === a.correct))}>Check answer</Button>
          {result !== null && <p role="status"><b>{result ? 'Correct.' : 'Try again.'}</b> {quiz.explanation}</p>}
        </>}
        {(!quiz || result) && <>
          {node.actions.length > 0 && <h3>{node.actions[0]?.question || 'What would you like to see next?'}</h3>}
          {node.actions.map((action, i) => action.url ?
            <a className="btn" key={i} href={action.url} target="_blank" rel="noopener noreferrer">{action.label} ↗</a> :
            <Button key={i} onClick={() => go(action.destination)}>{action.label}</Button>)}
          {node.actions.every(a => a.url) && <Button variant="primary" onClick={() => go(last ? 0 : index + 1)}>{last ? 'Restart' : 'Continue'}</Button>}
        </>}
        </div>
        </div>
        <p className="small muted">Scene preview · {node.wait ? 'Waits for a click' : 'Continues automatically in the player'}</p>
      </div>
    </Modal>}
  </>;
}

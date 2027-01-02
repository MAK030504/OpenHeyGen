/** The round button between two scenes: how the second one takes over from the first. */
import type { SceneTransition } from '@openheygen/contracts';
import { DEFAULT_TRANSITION, isJumpTarget, sceneDuration, TRANSITION_MS, transitionInto } from '@openheygen/studio-core';
import { Slider } from '@openheygen/ui-theme';
import { Play, Plus } from 'lucide-react';
import { useEditor } from './context.tsx';
import { Popover } from './menu.tsx';
import './transition.css';

const KINDS: Array<{ kind: SceneTransition['kind']; label: string }> = [
  { kind: 'fade', label: 'Fade' }, { kind: 'black', label: 'Through black' }, { kind: 'push', label: 'Push' }, { kind: 'wipe', label: 'Wipe' },
];
const Picture = ({ kind }: { kind: SceneTransition['kind'] | 'cut' }) => <i className={`ed-tr-pic ${kind}`} aria-hidden="true" />;
const seconds = (ms: number) => `${Number((ms / 1000).toFixed(1))} s`;

export function TransitionButton({ index }: { index: number }) {
  const { state, project, live, player, timeline, setView } = useEditor(); const scene = project.scenes[index]!; const now = scene.transition;
  const chosen = now && KINDS.find((k) => k.kind === now.kind);
  const set = (transition: SceneTransition | undefined) => state.updateScene(scene.id, { transition }, { key: `transition:${scene.id}` });
  const real = transitionInto(live, index)?.seconds;
  const same = project.scenes.slice(1).every((s) => s.transition?.kind === now?.kind && s.transition?.ms === now?.ms);
  const everywhere = () => state.update((p) => ({ ...p, scenes: p.scenes.map((s, i) => (i ? { ...s, transition: now && { ...now } } : s)) }));
  const play = () => { const from = timeline.sceneStarts[index]!; setView('canvas'); player.scrub(Math.max(timeline.sceneStarts[index - 1]!, from - 1)); player.toggle(); };
  return <Popover label={`Transition into scene ${index + 1}: ${chosen?.label ?? 'None'}`} className={`ed-tr ${chosen ? 'on' : ''}`} width={264} trigger={chosen ? <Picture kind={chosen.kind} /> : <Plus size={12} aria-hidden="true" />}>
    {(close) => <div className="ed-form">
      <div className="ed-tr-kinds" role="group" aria-label={`From scene ${index} to scene ${index + 1}`}>
        <button type="button" aria-pressed={!chosen} onClick={() => set(undefined)}><Picture kind="cut" />None</button>
        {KINDS.map((k) => <button key={k.kind} type="button" aria-pressed={k === chosen} onClick={() => set({ ...DEFAULT_TRANSITION, ...now, kind: k.kind })}><Picture kind={k.kind} />{k.label}</button>)}
      </div>
      {now ? <Slider label="Length" min={TRANSITION_MS.min} max={TRANSITION_MS.max} step={100} value={now.ms} format={seconds} onChange={(ms) => set({ ...now, ms })} /> : null}
      {now && isJumpTarget(project, index) ? <p className="small muted">Viewers can jump to this scene, so it starts with a cut.</p>
        : real !== undefined && now && real < now.ms / 1000 - 0.05 ? <p className="small muted">Scene {index + 1} is {sceneDuration(live.scenes[index]!).toFixed(1)} seconds long, so this takes {seconds(real * 1000)}.</p> : null}
      {real !== undefined ? <button type="button" className="ed-act" onClick={() => { close(); play(); }}><Play size={14} aria-hidden="true" />Play it</button> : null}
      {project.scenes.length > 2 ? <button type="button" className="ed-act" disabled={same} onClick={everywhere}>Use between all scenes</button> : null}
    </div>}
  </Popover>;
}

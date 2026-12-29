import { useEditor } from '../context.tsx';
import { defaultStyle, sceneMap } from '../interactive.ts';
import type { Scene } from '@openheygen/contracts';

export function BranchMap() {
  const { state, sceneIndex, project } = useEditor();
  const map = sceneMap(project);
  return <details className="ed-paths" open>
    <summary>Branch map</summary>
    <ol>{map.map(({ targets, loop, skipped }, i) => {
      const s = project.scenes[i]!;
      return <li key={s.id}>
        <button className="btn" aria-current={sceneIndex === i} onClick={() => state.select(s.id)}>Scene {i + 1}</button>
        <span> → {targets.length ? targets.map(n => n === undefined ? 'Missing scene' : Number(n)+1).join(', ') : 'End'}</span>
        {loop && <small>Loop</small>}{skipped && <small>Skipped</small>}
        {!s.script.trim() && !s.audioAssetId && <small>No script</small>}
      </li>;
    })}</ol>
  </details>;
}

export function Appearance() {
  const { state, scene } = useEditor();
  const style = scene.interactionStyle ?? defaultStyle;
  const change = (patch: Partial<NonNullable<Scene['interactionStyle']>>) =>
    state.updateScene(scene.id, { interactionStyle: { ...style, ...patch } },
      patch.accent ? { key: 'accent:' + scene.id } : undefined);
  return <section className="ed-stack">
    <label className="field">Button color
      <input type="color" value={style.accent} onChange={e => change({ accent: e.target.value })}/>
    </label>
    <label className="field">Interaction font
      <select className="input" value={style.font} onChange={e => change({ font: e.target.value as typeof style.font })}>
        <option value="system-ui">Sans serif</option><option value="serif">Serif</option><option value="monospace">Monospace</option>
      </select>
    </label>
    <label className="field">Placement
      <select className="input" value={style.position} onChange={e => change({ position: e.target.value as typeof style.position })}>
        <option value="bottom">Over video · bottom</option><option value="right">Over video · right</option><option value="below">Below video</option>
      </select>
    </label>
    <p className="small muted">On smaller screens the choices appear below the picture so the controls stay in reach.</p>
  </section>;
}

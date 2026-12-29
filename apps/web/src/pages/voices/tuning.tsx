import type { VoiceTuning } from '@openheygen/contracts';
import type { BoundProvider } from '@openheygen/studio-core';
import { Slider } from '@openheygen/ui-theme';

const percent = (v: number) => Math.round(v * 100) + '%';

/** Off by default so the voice keeps its own provider settings until explicitly changed. */
export function SpeakerControls({ source, value, change }: {
  source: BoundProvider | null
  value?: VoiceTuning
  change: (value?: VoiceTuning) => void
}) {
  const initial = source?.adapter.voice?.tuning?.(source.credentials);
  if (!initial && !value) return null;
  const patch = (fields: Partial<VoiceTuning>) => value && change({ ...value, ...fields });
  return <div className="pg-stack" style={{marginBlock:12}}>
    <label><input type="checkbox" checked={!!value} onChange={e => change(e.target.checked ? initial : undefined)} /> Customize speaker</label>
    {!initial ? <span role="alert">Turn off speaker controls or <a href="#/settings?stage=voice">choose a compatible voice model</a>.</span>
      : value && <>
        <Slider label="Stability" min={0} max={1} step={.05} value={value.stability} format={percent} onChange={stability => patch({ stability })} />
        <Slider label="Speaker similarity" min={0} max={1} step={.05} value={value.similarityBoost} format={percent} onChange={similarityBoost => patch({ similarityBoost })} />
        <Slider label="Style emphasis" min={0} max={1} step={.05} value={value.style} format={percent} onChange={style => patch({ style })} />
        <label><input type="checkbox" checked={value.useSpeakerBoost} onChange={e => patch({ useSpeakerBoost: e.target.checked })} /> Boost speaker similarity</label>
        <p className="small muted">Raise stability for a steadier read or lower it for more expression. Similarity and style can add processing time.</p>
      </>}
  </div>;
}

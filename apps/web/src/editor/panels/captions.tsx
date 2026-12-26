/** Caption styling, position, SRT export and visible AI-generated disclosure label. */
import { buildSrt, CAPTION_STYLES } from '@openheygen/studio-core';
import { Button, Segmented, Slider } from '@openheygen/ui-theme';
import { Download } from 'lucide-react';
import { download, fileName } from '../../pages/common/format.ts';
import { useApp } from '../../services.tsx';
import { percent, Section } from '../controls.tsx';
import { useEditor } from '../context.tsx';
import { CaptionTimingEditor } from './caption-timing.tsx';

export default function CaptionsPanel() {
  const { toast } = useApp();
  const { state, project, live, scene } = useEditor();
  const { captions } = project;

  const setCaptions = (patch: Partial<typeof captions>, key?: string) =>
    state.update((p) => ({ ...p, captions: { ...p.captions, ...patch } }), key ? { key } : undefined);

  const exportSrt = () => {
    const srt = buildSrt(live);
    if (!srt) { toast('There are no words to caption yet. Write a script first.'); return; }
    download(new Blob([srt], { type: 'application/x-subrip' }), fileName(project.title, 'srt'));
  };

  return <>
    <Section title="Subtitles">
      <Segmented label="Captions" value={captions.enabled ? 'on' : 'off'} onChange={(v) => setCaptions({ enabled: v === 'on' })} options={[
        { value: 'on', label: 'Show captions' },
        { value: 'off', label: 'Off' },
      ]} />

      {captions.enabled ? <>
        <ul className="ed-styles" aria-label="Caption styles">
          {CAPTION_STYLES.map((s) => (
            <li key={s.id}>
              <button type="button" className="ed-style-btn" aria-pressed={captions.styleId === s.id} onClick={() => setCaptions({ styleId: s.id })}>
                <span className="ed-style-sample" style={{
                  background: s.background ?? '#29352f',
                  color: s.color,
                  fontWeight: s.weight,
                  textTransform: s.uppercase ? 'uppercase' : 'none',
                  textShadow: s.outline ? '0 1px 3px rgba(0,0,0,0.9)' : 'none',
                }}>
                  Sample <span style={{ color: s.highlight }}>word</span>
                </span>
                <span className="small">{s.name}</span>
              </button>
            </li>
          ))}
        </ul>

        <Slider label="Vertical position" value={captions.y} min={0.12} max={0.92} step={0.01} format={percent}
          onChange={(y) => setCaptions({ y }, 'captions:y')} />
      </> : null}

      <Button block onClick={exportSrt}><Download size={15} />Download subtitles (.srt)</Button>
    </Section>

    {scene.audioAssetId && <CaptionTimingEditor key={scene.id + ':' + scene.audioAssetId} scene={scene} />}
    <Section title="AI disclosure">
      <label className="ed-check">
        <input type="checkbox" checked={project.aiLabel !== false} onChange={(e) => state.update((p) => ({ ...p, aiLabel: e.target.checked }))} />
        <span>Show visible &ldquo;AI-generated&rdquo; label on the video</span>
      </label>
      <p className="small muted">On by default. Draws a clear disclosure badge in the corner of previewed and exported frames.</p>
    </Section>
  </>;
}

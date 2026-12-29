import type { Avatar } from '@openheygen/contracts';
import { EditBar, OpenEdit, useEdits } from '../../modules/common/edits.tsx';
import { download, fileName } from '../common/format.ts';
import { Button, Modal, Notice, Segmented, Slider } from '@openheygen/ui-theme';
import { FlipHorizontal2, RotateCcw } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { useApp } from '../../services.tsx';
import { useTask } from '../common/use-task.ts';
import { frame, neutral, paintLook, presets, saveLook, type Appearance, type LookReview } from './appearance.ts';
import { LookEditor } from './library.tsx';
import './appearance.css';

const controls = Object.keys(neutral) as (keyof typeof neutral)[];
type Props = {
  avatar: Avatar;
  close: () => void;
  onSaved: (a: Avatar) => void;
};
export function EditAppearance(props: Props) {
  return <Modal title="Edit appearance" open onClose={props.close} width={920}>
    <LookEditor avatar={props.avatar} close={props.close}>
      {review => <AppearanceTools {...props} review={review}/>}
    </LookEditor>
  </Modal>;
}
function AppearanceTools({avatar, close, onSaved, review}: Props & { review: LookReview }) {
  const { store, toast } = useApp();
  const task = useTask();
  const canvas = useRef<HTMLCanvasElement>(null);
  const [image, setImage] = useState<ImageBitmap>();
  const [error, fail] = useState('');
  const draftId = 'portrait-light-' + avatar.id;
  const edits = useEdits({ name: avatar.name.slice(0, 66) + ' · New look', settings: { ...neutral, ...frame } });
  const { name, settings } = edits.value;
  const [view, select] = useState<'Before' | 'After'>('After');
  const [tab, show] = useState<'Light & color' | 'Framing'>('Light & color');
  const change = (patch: Partial<Appearance>) => { select('After'); edits.patch({settings:{ ...settings, ...patch }}); };
  useEffect(() => {
    let active = true;
    let bitmap: ImageBitmap | undefined;
    void createImageBitmap(review.photo).then(picture => {
      bitmap = picture;
      if (active) setImage(bitmap);
      else bitmap.close();
    }).catch(() => { if (active) fail('Could not load this portrait. Choose another avatar.'); });
    return () => { active = false; bitmap?.close(); };
  }, [review.photo]);
  useEffect(() => {
    if (!image || !canvas.current) return;
    const id = requestAnimationFrame(() => {
      try { paintLook(canvas.current!, image, view === 'After' ? settings : { ...neutral, ...frame }, 800); }
      catch { fail('Could not preview this portrait.'); }
    });
    return () => cancelAnimationFrame(id);
  }, [settings, image, view]);
  const save = (exportPng = false) => task.run(async ({ signal }) => {
    const verify = async () => {
      await review.verify(true);
      signal.throwIfAborted();
    };
    await verify();
    if (!image) return;
    const result = document.createElement('canvas');
    paintLook(result, image, settings);
    const blob = await new Promise<Blob | null>((done) => result.toBlob(done, 'image/png'));
    if (!blob) throw Error('Could not save this portrait.');
    signal.throwIfAborted();
    if (exportPng) { await verify(); download(blob, fileName(name,'png')); return; }
    const next = await saveLook(store, avatar, name, blob, verify);
    signal.throwIfAborted();
    onSaved(next);
    close();
    toast('Saved a new look');
  });
  return <div className="look-editor">
      <section className="look-preview" aria-label="Look preview">
        <canvas ref={canvas} aria-label={view + ' adjustments'} />
        <Segmented label="Compare" value={view} options={[{ value: 'Before', label: 'Before' }, { value: 'After', label: 'After' }]} onChange={select}/>
      </section>
      <section className="look-tools">
        <label className="field">Look name<input className="input" maxLength={80} value={name} onChange={e => edits.patch({name:e.target.value})} /></label>
        <Segmented label="Adjust" value={tab} options={[{ value: 'Light & color', label: 'Light & color' }, { value: 'Framing', label: 'Framing' }]} onChange={show} />
        {tab === 'Light & color' ? <>
          <div className="look-presets">
            {Object.entries(presets).map(([key, preset]) => <button type="button" key={key}
              aria-pressed={controls.every(k => settings[k] === preset[k])} onClick={() => change(preset)}>{key}</button>)}
          </div>
          {controls.map(k => <Slider key={k} label={k[0]!.toUpperCase() + k.slice(1)} value={settings[k]}
            min={-100} max={100} step={1} onChange={v => change({ [k]: v })} />)}
        </> : <>
          <Slider label="Zoom" value={settings.zoom} min={100} max={250} step={1} onChange={zoom => change({ zoom })} format={v => v+'%'} />
          {settings.zoom === 100 ? <p className="small muted">Zoom in to adjust the crop position.</p> :
            (['x', 'y'] as const).map(k => <Slider key={k} label={k === 'x' ? 'Horizontal position' : 'Vertical position'}
              value={settings[k]} min={0} max={100} step={1} onChange={v => change({ [k]: v })} />)}
          <Button aria-pressed={settings.mirror} onClick={() => change({ mirror: !settings.mirror })}><FlipHorizontal2 size={16}/> {settings.mirror ? 'Undo mirror' : 'Mirror portrait'}</Button>
        </>}
        {(error || task.error) && <Notice tone="danger">{error || task.error}</Notice>}
        <EditBar edits={edits} id={draftId} data={edits.value} disabled={task.busy} onChange={() => select('After')}/>
        <OpenEdit<typeof edits.value> id={draftId} disabled={task.busy} load={async data=>{
          await review.verify(true);
          edits.reset(data);
          select('After');
        }}/>
        <div className="look-save">
          <Button disabled={!image || !!error || task.busy || !name.trim()} onClick={()=>void save(true)}>Download PNG</Button>
          <Button variant="quiet" onClick={() => change({ ...neutral, ...frame })}><RotateCcw size={15}/> Reset</Button>
          <Button variant="primary" disabled={!image || !!error || task.busy || !name.trim()} onClick={()=>void save()}>Save as new</Button>
        </div>
      </section>
    </div>;
}

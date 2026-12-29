import {hasConsent} from '@openheygen/studio-core';
import { Button, Slider, Notice } from '@openheygen/ui-theme';
import { useState } from 'react';
import { runMedia } from '../../lib/media.ts';
import { useApp, useAssetUrl } from '../../services.tsx';
import { useTask } from '../../pages/common/use-task.ts';
import {LocalCutout} from './cutout.tsx';
import {Fold} from '../controls.tsx';
import { useEditor } from '../context.tsx';
import { videoLayer, dataUrl } from '../video-layer.ts';

export function VideoGenerator() {
  return <StudioMedia mode="video" />;
}
export function ImageEditor() {
  return <StudioMedia mode="edit" />;
}
export function Cutout() {
  const {page}=useEditor();
  if(page!=='remove')return null;
  return <div className="ed-stack">
    <LocalCutout/>
    <Fold title="Advanced · Paid removal"><StudioMedia mode="remove"/></Fold>
  </div>;
}

function StudioMedia({ mode }: { mode: 'video' | 'edit' | 'remove' }) {
  const { scene, sceneIndex, project, state, element, avatars } = useEditor();
  const app = useApp();
  const { store, toast } = app;
  const task = useTask();
  const [prompt, setPrompt] = useState('');
  const [strength, setStrength] = useState(0.55);
  const [status, setStatus] = useState('');
  const [link, setLink] = useState('');
  const [animate, setAnimate] = useState(false);
  const edit = mode === 'edit',
    video = mode === 'video';
  const layer = element?.type === 'image' && !element.clipAssetId ? element : null;
  const avatar = mode === 'remove' && !layer ? avatars.find((a) => a.id === scene.avatarId) : null;
  const id = layer?.assetId ?? avatar?.photoAssetId;
  const photo = useAssetUrl(id);
  const local = app.bound('image');
  const run = () =>
    task.run(async (ctx) => {
      setStatus('Preparing…');
      setLink('');
      if(avatar&&!hasConsent(avatar))throw new Error('Confirm photo permission in Avatars first.');
      const source = id && (!video || animate) ? await store.assets.get(id) : null;
      if ((!video || animate) && !source) throw new Error('Select a picture first.');
      const image = source ? await dataUrl(source.blob) : '';
      let blob: Blob;
      if (edit) {
        const adapter = local?.adapter.image;
        if (!adapter?.edit || !local)
          throw new Error('Select a local image source with editing support in AI Sources.');
        setStatus('Editing locally…');
        blob = (
          await adapter.edit(
            { prompt, aspect: project.aspect, image, strength },
            { ...ctx, credentials: local.credentials },
          )
        ).image;
      } else {
        const { url } = await runMedia(
          video ? (animate ? 'animate' : 'film') : 'remove',
          video ? { prompt, source: image, ratio: project.aspect } : { source: image },
          ctx.signal,
          setStatus,
        );
        setLink(url);
        setStatus('Downloading…');
        const response = await fetch(url, { signal: ctx.signal, credentials: 'omit' });
        if (!response.ok) throw new Error('Download failed. Open the result below.');
        blob = await response.blob();
      }
      ctx.signal.throwIfAborted();
      if (video) {
        const clip = await videoLayer(store, project, prompt, blob);
        state.addElements(scene.id, [clip]);
      } else {
        const check = await createImageBitmap(blob);
        check.close();
        const asset = await store.addAsset({ kind: 'image', name: edit ? 'Edited picture' : 'Cutout', blob });
        if (layer) state.updateElement(scene.id, layer.id, { assetId: asset.id });
        else if (avatar) {
          const copy = {
            ...avatar,
            id: crypto.randomUUID(),
            name: avatar.name + ' · Cutout',
            photoAssetId: asset.id,
            createdAt: Date.now(),
          };
          await store.avatars.put(copy);
          state.updateScene(scene.id, { avatarId: copy.id });
        }
      }
      toast('Added to scene ' + (sceneIndex + 1));
    });
  return (
    <div className="ed-stack">
      {video && (
        <label className="field">
          Source
          <select
            className="input"
            value={animate ? 'image' : 'text'}
            onChange={(e) => setAnimate(e.target.value === 'image')}
          >
            <option value="text">Text to video</option>
            <option value="image">Image to video</option>
          </select>
        </label>
      )}
      {(!video || animate) &&
        (photo ? (
          <div className="ed-draft">
            <img alt={layer?.name ?? avatar?.name} src={photo} />
            <p>{layer?.name ?? avatar?.name}</p>
          </div>
        ) : (
          <p className="small">Select a picture on the canvas{mode === 'remove' ? ' or choose an avatar' : ''}.</p>
        ))}
      {mode !== 'remove' && (
        <label className="field">
          {video ? 'Describe the clip' : 'Describe the finished picture'}
          <textarea className="input" maxLength={2000} value={prompt} onChange={(e) => setPrompt(e.target.value)} />
        </label>
      )}
      {edit && (
        <Slider
          label="Change strength"
          value={strength}
          min={0.05}
          max={1}
          step={0.05}
          onChange={setStrength}
          format={(n) => Math.round(n * 100) + '%'}
        />
      )}
      <p className="small muted">
        {edit
          ? 'Local image editing uses your selected checkpoint at no provider charge. The result is fitted to the scene aspect ratio.'
          : 'A paid media provider receives the selected inputs after confirmation. Check your provider dashboard for current rates. Cancelling can still incur charges.'}{' '}
        {video ? 'Clips start muted. Select a clip to trim it or adjust audio in Media.' : ''}
      </p>
      {task.busy ? (
        <>
          <p role="status">{status}</p>
          <Button onClick={task.cancel}>Cancel</Button>
        </>
      ) : (
        <Button
          block
          variant="primary"
          disabled={((!video || animate) && !id) || (mode !== 'remove' && !prompt.trim())}
          onClick={run}
        >
          {video ? 'Generate video' : edit ? 'Edit picture' : 'Remove background'}
        </Button>
      )}
      {task.error && <Notice tone="danger">{task.error}</Notice>}
      {link && (
        <a className="ed-link" href={link} target="_blank" rel="noreferrer">
          Open original result
        </a>
      )}
    </div>
  );
}

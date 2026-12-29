import type { Avatar, Aspect, VoiceChoice } from '@openheygen/contracts';
import { checkPermission, permitted } from '@openheygen/studio-core';
import { Button, Modal, Notice } from '@openheygen/ui-theme';
import { useState, useRef, useEffect } from 'react';
import { useApp } from '../../services.tsx';
import { useTask } from '../common/use-task.ts';
import { motionClip, usePortraitService } from './portrait-service.tsx';
import { animatePortrait, animationReady } from './animation.ts';
import { ReviewSharing } from './permissions.tsx';
import { videoLayer } from '../../editor/video-layer.ts';
import { portraitFrame } from './camera.tsx';
import { useUrl } from '../../modules/common/files.tsx';
import { draftProject, openNew } from '../common/projects.ts';

export function VideoPortrait({ onFrame }: { onFrame: (b: Blob) => void }) {
  const video = useRef<HTMLVideoElement>(null);
  const [url, setUrl] = useState('');
  const task = useTask();
  const [ready, setReady] = useState(false);
  useEffect(
    () => () => {
      if (url) URL.revokeObjectURL(url);
    },
    [url],
  );
  const capture = () =>
    task.run(async ({signal}) => {
      const el = video.current;
      if (!el || !el.videoWidth || el.seeking) throw Error('Wait for the video to finish seeking.');
      el.pause();
      const frame = await portraitFrame(el);
      signal.throwIfAborted();
      onFrame(frame);
    });
  return (
    <>
      <label className="field">
        Choose a video
        <input
          type="file"
          className="input"
          accept="video/*"
          onChange={(e) => {
            task.cancel();
            const file = e.target.files?.[0];
            setReady(false);
            setUrl(file ? URL.createObjectURL(file) : '');
          }}
        />
      </label>
      <p className="small muted">
        Pause on a clear front-facing frame. Only this still is saved. Audio and gestures stay in the source video.
      </p>
      {url && (
        <video
          style={{ maxHeight: 220, width: '100%' }}
          ref={video}
          src={url}
          muted
          controls
          playsInline
          onLoadedData={() => setReady(true)}
          onError={() => { setReady(false); task.fail('This clip cannot be decoded in your browser. Try an MP4 clip.'); }}
        />
      )}
      <Button disabled={!ready || task.busy} variant="primary" onClick={capture}>
        Use this frame
      </Button>
      {task.error && <Notice tone="danger">{task.error}</Notice>}
    </>
  );
}

export { AvatarLook } from './look-form.tsx';

export function MotionShot({
  avatar,
  aspect,
  script,
  voice,
  close,
}: {
  avatar: Avatar | null;
  aspect: Aspect;
  script: string;
  voice: VoiceChoice | null;
  close: () => void;
}) {
  const app = useApp();
  const { store } = app;
  const task = useTask();
  const [prompt, setPrompt] = useState('');
  const [seconds, setSeconds] = useState<5 | 6>(6);
  const service = usePortraitService(seconds === 6);
  const ready = seconds === 6 ? service.ready : animationReady(app);
  const [approved, setApproved] = useState(false);

  const [status, setStatus] = useState('');
  const [clip, setClip] = useState<{ blob: Blob; name: string }>();
  const [link, setLink] = useState('');
  const preview = useUrl(clip?.blob);
  const clear = () => {
    task.cancel();
    setClip(undefined);
    setLink('');
  };
  const generate = () =>
    task.run(async (ctx) => {
      if (!avatar || !approved || !permitted(avatar,'derive') || !permitted(avatar, 'share'))
        throw Error('Confirm the permission for this photo.');
      setClip(undefined);
      setLink('');
      setStatus('Preparing');
      let blob: Blob;
      if (seconds === 5) {
        blob = await animatePortrait(app, avatar, { prompt, aspect, seconds }, ctx.signal, setStatus, setLink);
      } else {
        const asset = await store.assets.get(avatar.photoAssetId);
        if (!asset) throw Error('Missing avatar photo.');
        const allowUpload = async () => {
          await checkPermission(store, avatar, 'derive');
          await checkPermission(store, avatar, 'share');
        };
        await allowUpload();
        blob = await motionClip(asset.blob, prompt, aspect === '1:1' ? '16:9' : aspect, seconds, ctx.signal, setStatus, allowUpload);
      }
      await checkPermission(store,avatar,'derive');
      ctx.signal.throwIfAborted();
      setClip({ blob, name: prompt.trim() });
    });
  const use = () =>
    task.run(async ({signal}) => {
      if (!clip || !avatar) return;
      setStatus('Opening Studio');
      await checkPermission(store,avatar,'derive');
      signal.throwIfAborted();
      const project = draftProject({
        aspect,
        title: avatar.name + ' · Motion shot',
        avatarId: avatar.id,
        voice: script.trim() ? voice : null,
        scripts: [script],
      });
      const layer = await videoLayer(store, project, clip.name, clip.blob);
      try {
        await checkPermission(store, avatar, 'derive');
        signal.throwIfAborted();
        project.scenes[0]!.elements.push(layer);
        if (!script.trim() && layer.video) project.scenes[0]!.silentDurationSec = layer.video.durationSec;
        await openNew(store, project);
      } catch (error) {
        await store.assets.remove(layer.assetId);
        if (layer.clipAssetId) await store.assets.remove(layer.clipAssetId);
        throw error;
      }
    });
  return (
    <Modal title="Motion shot" open onClose={close}>
      {!avatar || !permitted(avatar,'derive') || !permitted(avatar,'share') ? (
        <>
          <Notice tone="warn">Allow edited versions and sharing under Avatars → Permissions first.</Notice>
          {avatar ? <ReviewSharing avatar={avatar}/> : <a href="#/avatars">Choose a portrait</a>}
        </>
      ) : (
        <div style={{ display: 'grid', gap: 14 }}>
          <p className="small muted">
            Animate {avatar.name} as a silent clip. Your script stays separate for narration.
            After confirmation, fal receives the portrait and movement prompt and charges your account.
          </p>
          <label className="field">
            Clip length
            <select className="input" disabled={task.busy} value={seconds} onChange={e => {
              clear();
              setSeconds(e.target.value === '5' ? 5 : 6);
            }}>
              <option value={5}>5 seconds · Wan</option>
              <option value={6}>6 seconds · LTX</option>
            </select>
          </label>
          {seconds === 6 && aspect === '1:1' && <p>A wide clip will fit inside your square project.</p>}
          {seconds === 6 ? service.setup : !ready && <a href="#/settings?stage=image&advanced=1">Connect fal in AI Sources</a>}
          <label className="field">
            Movement
            <textarea
              className="input"
              maxLength={2000}
              disabled={task.busy}
              value={prompt}
              placeholder="Turns to camera, smiles and waves"
              onChange={(e) => {clear();setPrompt(e.target.value);}}
            />
          </label>
          <label className="pg-choice">
            <input type="checkbox" disabled={task.busy} checked={approved} onChange={(e) => setApproved(e.target.checked)} />I have
            permission to send this photo for animation.
          </label>
          {task.busy ? (
            <Button onClick={task.cancel}>Cancel · {status || 'Preparing'}</Button>
          ) : (
            <Button variant="primary" disabled={!ready || !approved || !prompt.trim()} onClick={generate}>
              Generate motion shot
            </Button>
          )}
          {preview && clip && <>
            <video src={preview} controls playsInline style={{ maxHeight: 240, width: '100%' }} />
            <a href={preview} download={'motion-shot.' + (clip.blob.type.includes('webm') ? 'webm' : clip.blob.type.includes('quicktime') ? 'mov' : 'mp4')}>Download clip</a>
          </>}
          {link && <a href={link} target="_blank" rel="noreferrer">Open the fal clip</a>}
          {clip && (
            <Button disabled={task.busy} onClick={use}>
              Use in Studio
            </Button>
          )}
          {task.error && <Notice tone="danger">{task.error}</Notice>}
          {task.warning && <Notice tone="warn">{task.warning}</Notice>}
        </div>
      )}
    </Modal>
  );
}

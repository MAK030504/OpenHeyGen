import type { Avatar, Aspect, VoiceChoice } from '@openheygen/contracts';
import { checkPermission, hasConsent, permitted } from '@openheygen/studio-core';
import { Button, Modal, Notice, Slider } from '@openheygen/ui-theme';
import { useState, useRef, useEffect } from 'react';
import { useApp, useAssetUrl } from '../../services.tsx';
import { useTask } from '../common/use-task.ts';
import { cleanPicture, PICTURE_TYPES } from '../common/photo.ts';
import { dataUrl, videoLayer } from '../../editor/video-layer.ts';
import { CameraPortrait, portraitFrame } from './camera.tsx';
import { saveLook } from './appearance.ts';
import { animatePortrait, animationReady } from './animation.ts';
import { ReviewSharing } from './permissions.tsx';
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

export function AvatarLook({
  avatar,
  close,
  onSaved,
}: {
  avatar: Avatar;
  close: () => void;
  onSaved?: (a: Avatar) => void;
}) {
  const app = useApp();
  const source = app.bound('image');
  const task = useTask();
  const saving = useTask();
  const [name, setName] = useState(avatar.name + ' · New look');
  const [prompt, setPrompt] = useState('');
  const [strength, setStrength] = useState(0.35);
  const [photo, setPhoto] = useState<Blob>();
  const [camera, setCamera] = useState(false);
  const [approved, setApproved] = useState(false);
  const original = useAssetUrl(avatar.photoAssetId);
  const [url, setUrl] = useState('');
  useEffect(() => {
    setApproved(false);
    if (!photo) { setUrl(''); return; }
    const src = URL.createObjectURL(photo);
    setUrl(src);
    return () => URL.revokeObjectURL(src);
  }, [photo]);
  const generate = () =>
    task.run(async (ctx) => {
      if (!hasConsent(avatar) || !source?.adapter.image?.edit)
        throw Error('Confirm permission and select a local image editor.');
      const asset = await app.store.assets.get(avatar.photoAssetId);
      if (!asset) throw Error('Missing original portrait.');
      await checkPermission(app.store, avatar, 'derive');
      ctx.signal.throwIfAborted();
      setPhoto(undefined);
      const { image } = await source.adapter.image.edit(
        {
          prompt: 'Portrait of the same subject, preserve facial features. ' + prompt,
          image: await dataUrl(asset.blob),
          strength,
          aspect: '1:1',
        },
        { ...ctx, credentials: source.credentials },
      );
      const result = await cleanPicture(image, { minSide: 256 });
      ctx.signal.throwIfAborted();
      setPhoto(result);
    });
  const save = () =>
    saving.run(async () => {
      if (!photo || !approved || !hasConsent(avatar) || !name.trim()) throw Error('Check the new photo, name and permission first.');
      const next = await saveLook(app.store, avatar, name, photo);
      onSaved?.(next);
      close();
      app.toast('Saved a new look');
    });
  return (
    <Modal title={'Another look for ' + avatar.name} open onClose={close}>
      {!hasConsent(avatar) ? (
        <Notice tone="warn">Confirm permission in Avatars first.</Notice>
      ) : (
        <div style={{ display: 'grid', gap: 14 }} inert={saving.busy}>
          <div style={{ display: 'flex', gap: 16, justifyContent: 'center' }}>
            {original && (
              <img style={{ width: '44%', height: 166, objectFit: 'contain' }} src={original} alt="Original portrait" />
            )}
            {url && <img style={{ width: '44%', height: 166, objectFit: 'contain' }} src={url} alt="New look" />}
          </div>
          <Button disabled={task.busy} onClick={() => setCamera(!camera)}>
            {camera ? 'Back to photos' : 'Use webcam'}
          </Button>
          {camera ? (
            <CameraPortrait
              onFrame={(blob) => {
                setPhoto(blob);
                setCamera(false);
              }}
            />
          ) : (
            <div style={{ display: 'grid', gap: 14 }} inert={task.busy}>
              <label className="field">
                Another photo of the same person
                <input
                  className="input"
                  type="file"
                  disabled={task.busy}
                  accept={PICTURE_TYPES.join(',')}
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    e.target.value = '';
                    if (file) {
                      setPhoto(undefined);
                      void task.run(() => cleanPicture(file, { minSide: 256 })).then(value => { if (value) setPhoto(value); });
                    }
                  }}
                />
              </label>
              {source?.adapter.image?.edit ? (
                <>
                  <label className="field">
                    Or describe a new look
                    <textarea
                      className="input"
                      maxLength={1500}
                      placeholder="Blue shirt, soft window light"
                      value={prompt}
                      onChange={(e) => setPrompt(e.target.value)}
                    />
                  </label>
                  <Slider
                    label="Amount of change"
                    value={strength}
                    min={0.1}
                    max={0.9}
                    step={0.05}
                    onChange={setStrength}
                    format={(n) => Math.round(n * 100) + '%'}
                  />
                  <Button disabled={!prompt.trim() || task.busy} onClick={generate}>
                    Generate locally
                  </Button>
                </>
              ) : (
                <p className="small muted">
                  Choose a local image editor in <a href="#/settings?stage=image">AI Sources</a> to generate a
                  variation.
                </p>
              )}
              {photo && (
                <>
                  <label className="field">
                    Name
                    <input className="input" maxLength={80} value={name} onChange={(e) => setName(e.target.value)} />
                  </label>
                  <label className="pg-choice">
                    <input type="checkbox" checked={approved} onChange={(e) => setApproved(e.target.checked)} />I
                    checked the face. This is the same person and the original permission covers this picture and its
                    animation.
                  </label>
                  <Button variant="primary" disabled={!approved || !name.trim() || task.busy} onClick={save}>
                    Save look
                  </Button>
                </>
              )}
            </div>
          )}
          {task.busy && <Button onClick={task.cancel}>Cancel</Button>}
          {task.busy && task.progress?.note && <p role="status">{task.progress.note}</p>}
          {(task.error || saving.error) && <Notice tone="danger">{task.error || saving.error}</Notice>}
        </div>
      )}
    </Modal>
  );
}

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
  const ready = animationReady(app);
  const canShare = !!avatar && permitted(avatar, 'share');
  const [approved, setApproved] = useState(false);
  const [link, setLink] = useState('');
  const [status, setStatus] = useState('');
  const [clip, setClip] = useState<{ blob: Blob; name: string }>();
  const preview = useUrl(clip?.blob);
  const generate = () =>
    task.run(async (ctx) => {
      if (!avatar || !approved || !hasConsent(avatar)) throw Error('Confirm the permission for this photo.');
      setLink('');
      setClip(undefined);
      setStatus('Preparing');
      const blob = await animatePortrait(app, avatar, { prompt, aspect, seconds: 5 }, ctx.signal, setStatus, setLink);
      ctx.signal.throwIfAborted();
      setClip({ blob, name: prompt.trim() });
    });
  const use = () =>
    task.run(async ({signal}) => {
      if (!clip || !avatar) return;
      setStatus('Opening Studio');
      await checkPermission(store, avatar);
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
      {!avatar || !hasConsent(avatar) ? (
        <Notice tone="warn">Choose an avatar with confirmed permission first.</Notice>
      ) : (
        <div style={{ display: 'grid', gap: 14 }}>
          <p className="small muted">
            Animate {avatar.name} as a five-second silent clip. Your script stays separate for narration.
            After confirmation, fal receives the portrait and movement prompt and charges your account.
          </p>
          {!ready && <a href="#/settings?stage=image&advanced=1">Connect fal in AI Sources</a>}
          {!canShare && <ReviewSharing avatar={avatar} />}
          <label className="field">
            Movement
            <textarea
              className="input"
              maxLength={2000}
              disabled={task.busy}
              value={prompt}
              placeholder="Turns to camera, smiles and waves"
              onChange={(e) => setPrompt(e.target.value)}
            />
          </label>
          <label className="pg-choice">
            <input type="checkbox" disabled={task.busy || !canShare} checked={approved} onChange={(e) => setApproved(e.target.checked)} />I have
            permission to send this photo for animation.
          </label>
          {task.busy ? (
            <Button onClick={task.cancel}>Cancel · {status || 'Preparing'}</Button>
          ) : (
            <Button variant="primary" disabled={!ready || !canShare || !approved || !prompt.trim()} onClick={generate}>
              Generate motion shot
            </Button>
          )}
          {link && (
            <>
              {preview && clip && <>
                <video src={preview} controls playsInline style={{ maxHeight: 240, width: '100%' }} />
                <a href={preview} download={'motion-shot.' + (clip.blob.type.includes('webm') ? 'webm' : clip.blob.type.includes('quicktime') ? 'mov' : 'mp4')}>Download clip</a>
              </>}
              <a href={link} target="_blank" rel="noreferrer">
                Open the fal clip
              </a>
            </>
          )}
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

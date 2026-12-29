import type { Avatar, Aspect } from '@openheygen/contracts';
import { checkPermission, permitted } from '@openheygen/studio-core';
import { Button, Modal, Notice } from '@openheygen/ui-theme';
import { useState, useRef, useEffect } from 'react';
import { useApp } from '../../services.tsx';
import { useTask } from '../common/use-task.ts';
import { motionClip, usePortraitService } from './portrait-service.tsx';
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
    task.run(async () => {
      const el = video.current;
      if (!el || !el.videoWidth || el.seeking) throw Error('Wait for the video to finish seeking.');
      el.pause();
      onFrame(await portraitFrame(el));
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
          onError={() => task.fail('This clip cannot be decoded in your browser.')}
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
  close,
}: {
  avatar: Avatar | null;
  aspect: Aspect;
  script: string;
  close: () => void;
}) {
  const { store } = useApp();
  const task = useTask();
  const [prompt, setPrompt] = useState('');
  const service = usePortraitService(true);
  const [approved, setApproved] = useState(false);

  const [status, setStatus] = useState('');
  const [clip, setClip] = useState<Blob>();
  const link = useUrl(clip);
  const generate = () =>
    task.run(async (ctx) => {
      if (!avatar || !approved || !permitted(avatar,'derive')) throw Error('Confirm the permission for this photo.');
      await checkPermission(store,avatar,'derive');
      const asset = await store.assets.get(avatar.photoAssetId);
      if (!asset) throw Error('Missing avatar photo.');
      setClip(undefined);
      setStatus('Preparing');
      const allowUpload = async () => {
        await checkPermission(store,avatar,'derive');
        await checkPermission(store,avatar,'share');
      };
      const result = await motionClip(asset.blob,prompt,aspect==='1:1'?'16:9':aspect,6,ctx.signal,setStatus,allowUpload);
      await checkPermission(store,avatar,'derive');
      ctx.signal.throwIfAborted();
      setClip(result);
    });
  const use = () =>
    task.run(async () => {
      if (!clip || !avatar) return;
      await checkPermission(store,avatar,'derive');
      const project = draftProject({
        aspect,
        title: avatar.name + ' · Motion shot',
        avatarId: avatar.id,
        voice: avatar.voice,
        scripts: [script],
      });
      project.scenes[0]!.elements.push(await videoLayer(store, project, prompt, clip));
      await openNew(store, project);
    });
  return (
    <Modal title="Motion shot" open onClose={close}>
      {!avatar || !permitted(avatar,'derive') || !permitted(avatar,'share') ? (
        <Notice tone="warn">Allow edited versions and sharing under Avatars → Permissions first.</Notice>
      ) : (
        <div style={{ display: 'grid', gap: 14 }}>
          <p className="small muted">
            Animate {avatar.name} as a six-second silent clip. {aspect==='1:1'?'A wide clip will fit inside your square project.':''} Your script stays separate for narration. The provider receives the
            portrait and movement prompt after confirmation and may charge your account.
          </p>
          {service.setup}
          <label className="field">
            Movement
            <textarea
              className="input"
              maxLength={2000}
              value={prompt}
              placeholder="Turns to camera, smiles and waves"
              disabled={task.busy} onChange={(e) => {setClip(undefined);setPrompt(e.target.value);}}
            />
          </label>
          <label className="pg-choice">
            <input type="checkbox" disabled={task.busy} checked={approved} onChange={(e) => setApproved(e.target.checked)} />I have
            permission to send this photo for animation.
          </label>
          {task.busy ? (
            <Button onClick={task.cancel}>Cancel · {status || 'Preparing'}</Button>
          ) : (
            <Button variant="primary" disabled={!service.ready || !approved || !prompt.trim()} onClick={generate}>
              Generate motion shot
            </Button>
          )}
          {link && (
            <>
              <video src={link} controls playsInline style={{ maxHeight: 240, width: '100%' }} />
              <a href={link} target="_blank" rel="noreferrer">
                Open clip
              </a>
            </>
          )}
          {clip && (
            <Button disabled={task.busy} onClick={use}>
              Use in Studio
            </Button>
          )}
          {task.error && <Notice tone="danger">{task.error}</Notice>}
        </div>
      )}
    </Modal>
  );
}

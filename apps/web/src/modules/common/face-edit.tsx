import { Button, Notice } from '@openheygen/ui-theme';
import { useState } from 'react';
import { decodeAudio, encodeWav } from '@openheygen/studio-core';
import { useTask } from '../../pages/common/use-task.ts';
import { runMedia } from '../../lib/media.ts';
import { dataUrl } from '../../editor/video-layer.ts';
import { Output, type Media } from './files.tsx';

export type Reference = { id: string; target: string; portrait?: Media; agreed?: boolean };
type Edit = { kind: 'recast'; people: Reference[]; prompt: string } | { kind: 'lipsync'; audio: File };
const limit = 11 * 1024 * 1024;
const encoded = (blob: Blob) => dataUrl(blob.slice(0, blob.size, blob.type.split(';')[0]));

export function validateFaceEdit(media: Media, edit: Edit) {
  if (!media.video) throw Error('Select a video first.');
  if (edit.kind === 'lipsync') {
    if (media.blob.size > limit || edit.audio.size > 32 * 1024 * 1024)
      throw Error('Choose a smaller clip or a shorter audio track.');
    return;
  }
  if (
    !['video/mp4', 'video/quicktime'].includes(media.blob.type.split(';')[0]!) ||
    media.seconds < 3 ||
    media.seconds > 10.05 ||
    Math.min(media.width, media.height) < 720 ||
    Math.max(media.width, media.height) > 2160
  )
    throw Error('Choose a 3–10 second MP4 or MOV clip, 720–2160 pixels on each side, at 24–60 fps.');
  if (
    !edit.people.length ||
    edit.people.length > 3 ||
    edit.people.some((p) => !p.target.trim() || !p.portrait || !p.agreed)
  )
    throw Error('Describe everyone to replace and confirm permission for each portrait.');
  if (edit.people.reduce((n, p) => n + p.portrait!.blob.size, media.blob.size) > limit)
    throw Error('Choose smaller files. The video and photos together must be under 11 MB.');
}

export function useFaceEdit() {
  const task = useTask();
  const [message, setMessage] = useState('');
  const [link, setLink] = useState('');
  const [elapsed, setElapsed] = useState<number>();
  const [result, setResult] = useState<Blob>();
  const run = (media: Media, edit: Edit, beforeUpload?: () => Promise<void>) =>
    task.run(async ({ signal }) => {
      validateFaceEdit(media, edit);
      if (
        !window.confirm(
          'Do you have explicit permission from every person whose face or voice appears in these files to upload and modify their likeness and audio for this edit?',
        )
      )
        throw Error('Permission required. Nothing was uploaded.');
      setElapsed(undefined);
      setMessage('Preparing files locally…');
      setResult(undefined);
      setLink('');
      let input: Record<string, unknown>;
      if (edit.kind === 'lipsync') {
        const sound = edit.audio.type.startsWith('video/') ? encodeWav(await decodeAudio(edit.audio)) : edit.audio;
        if (sound.size + media.blob.size > limit)
          throw Error('Choose shorter files. The video and audio together must be under 11 MB.');
        input = { audio: await encoded(sound) };
      } else {
        input = {
          prompt: edit.prompt,
          people: await Promise.all(
            edit.people.map(async (p) => ({
              target: p.target,
              rights: p.agreed,
              image: await encoded(p.portrait!.blob),
            })),
          ),
        };
      }
      signal.throwIfAborted();
      const started = performance.now();
      const { url } = await runMedia(
        edit.kind,
        { ...input, video: await encoded(media.blob), rights: true },
        signal,
        setMessage,
        beforeUpload,
      );
      signal.throwIfAborted();
      setElapsed((performance.now() - started) / 1000);
      setLink(url);
      setMessage('Downloading video…');
      const response = await fetch(url, { signal, credentials: 'omit' });
      if (!response.ok) throw Error('The video is ready. Open the provider link below to download it.');
      const blob = await response.blob();
      if (!blob.size || !blob.type.startsWith('video/'))
        throw Error('Open the provider link below to download the result.');
      signal.throwIfAborted();
      setResult(blob);
    });
  const feedback = (
    <>
      {task.busy && (
        <div className="pg-row">
          <span role="status">{message}</span>
          <Button onClick={task.cancel}>Cancel</Button>
        </div>
      )}
      {task.error && <Notice tone="danger">{task.error}</Notice>}
      {!task.busy && link && (
        <a className="btn" href={link} target="_blank" rel="noreferrer">
          Open provider video
        </a>
      )}
    </>
  );
  const status = <>{feedback}{!task.busy && result && <Output blob={result} title="Edited video" />}</>;
  const reset = () => {
    setElapsed(undefined);
    task.cancel();
    setResult(undefined);
    setLink('');
    setMessage('');
  };
  return { run, busy: task.busy, status, feedback, result, elapsed, cancel: task.cancel, reset };
}

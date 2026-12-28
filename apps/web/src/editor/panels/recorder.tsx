import { addWebmDuration } from '@openheygen/studio-core';
import { Button } from '@openheygen/ui-theme';
import { useEffect, useRef, useState } from 'react';
import { useTask } from '../../pages/common/use-task.ts';
import { useApp } from '../../services.tsx';
import { useEditor } from '../context.tsx';
import { videoLayer } from '../video-layer.ts';

export default function RecorderPanel() {
  const { scene, state, project, sceneIndex } = useEditor();
  const { store, toast } = useApp();
  const task = useTask();
  const recorder = useRef<MediaRecorder | null>(null);
  const [active, setActive] = useState(false);
  const [seconds, setSeconds] = useState(0);
  useEffect(
    () => () => {
      recorder.current?.stream.getTracks().forEach((t) => t.stop());
      if (recorder.current?.state === 'recording') recorder.current.stop();
    },
    [],
  );
  const add = async (blob: Blob, name: string) => {
    const layer = await videoLayer(store, project, name, blob);
    state.addElements(scene.id, [layer]);
    toast('Clip added to scene ' + (sceneIndex + 1));
  };
  const record = () =>
    task.run(async ({ signal }) => {
      const stream = await navigator.mediaDevices.getDisplayMedia({ video: true, audio: false });
      const start = performance.now();
      const timer = setInterval(() => setSeconds(Math.floor((performance.now() - start) / 1000)), 500);
      try {
        if (signal.aborted) return;
        const capture = new MediaRecorder(stream);
        recorder.current = capture;
        const chunks: Blob[] = [];
        await new Promise<void>((resolve, reject) => {
          capture.ondataavailable = (e) => {
            if (e.data.size) chunks.push(e.data);
          };
          capture.onerror = () => reject(new Error('The recording stopped unexpectedly.'));
          capture.onstop = () => resolve();
          stream.getVideoTracks()[0]!.onended = () => {
            if (capture.state === 'recording') capture.stop();
          };
          capture.start(1000);
          setSeconds(0);
          setActive(true);
        });
        if (signal.aborted) return;
        setActive(false);
        stream.getTracks().forEach((t) => t.stop());
        const blob = new Blob(chunks, { type: capture.mimeType.split(';')[0] });
        if (!blob.size) throw new Error('No frames were recorded. Share the window a little longer.');
        await add(
          blob.type === 'video/webm' ? await addWebmDuration(blob, (performance.now() - start) / 1000) : blob,
          'Screen recording',
        );
      } finally {
        clearInterval(timer);
        stream.getTracks().forEach((t) => t.stop());
        recorder.current = null;
        setActive(false);
      }
    });
  const supported = typeof MediaRecorder !== 'undefined' && !!navigator.mediaDevices?.getDisplayMedia;
  return (
    <div className="ed-form">
      <h3>Capture your screen</h3>
      <p className="small muted">
        Choose a window, tab or entire screen. Hide private details before sharing. The clip plays silently over scene{' '}
        {sceneIndex + 1}, with the scene’s narration. Resize it on the canvas or change its timing in Layers.
      </p>
      {active ? (
        <Button
          block
          variant="primary"
          onClick={() => {
            if (recorder.current?.state === 'recording') recorder.current.stop();
          }}
        >
          Stop and add · {seconds}s
        </Button>
      ) : supported ? (
        <Button block variant="primary" disabled={task.busy} onClick={record}>
          {task.busy ? 'Preparing clip…' : 'Record screen'}
        </Button>
      ) : (
        <p className="small">Screen sharing needs a desktop browser and a secure connection.</p>
      )}
      <label className="field">
        Import a video
        <input
          type="file"
          className="input"
          disabled={task.busy}
          accept="video/*"
          onChange={(e) => {
            const file = e.target.files?.[0];
            e.target.value = '';
            if (file) void task.run(() => add(file, file.name));
          }}
        />
      </label>
      {task.error && (
        <p role="alert" className="small ed-bad">
          {task.error}
        </p>
      )}
    </div>
  );
}

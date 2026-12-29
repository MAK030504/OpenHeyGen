// Adapted from Tavus-Engineering/tavus-examples, examples/replica-recording/src/App.tsx
// b585e96cc2620c3cfc82cd2f00e01899de3c07a1, Apache 2.0, see public/twin-recorder-license.txt.
// Changes: explicit permission prompt, HD constraints, limited duration, track cleanup and guided capture.
import { useCallback, useEffect, useRef, useState } from 'react';
import { Button, Notice } from '@openheygen/ui-theme';
import { addWebmDuration } from '@openheygen/studio-core';
import { useTask } from '../../common/use-task.ts';

function release(stream: MediaStream | null) {
  stream?.getTracks().forEach(t => t.stop());
}

export function TwinRecorder({ onTake }: { onTake: (blob: Blob) => void }) {
  const [stream, setStream] = useState<MediaStream | null>(null);
  const [recordingTime, setRecordingTime] = useState<number | null>(null);
  const video = useRef<HTMLVideoElement>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const recordingIntervalRef = useRef<number | undefined>(undefined);
  const { run, busy, error, cancel, fail } = useTask();
  const stop = useCallback(() => {
    const recorder = mediaRecorderRef.current;
    mediaRecorderRef.current = null;
    if (recorder && recorder.state !== 'inactive') recorder.stop();
    clearInterval(recordingIntervalRef.current);
    release(stream);
    cancel();
    setStream(null);
    setRecordingTime(null);
  }, [cancel, stream]);

  useEffect(() => {
    if (stream && video.current) video.current.srcObject = stream;
    const hide = () => { if (document.hidden) stop(); };
    document.addEventListener('visibilitychange', hide);
    window.addEventListener('pagehide', stop);
    return () => {
      document.removeEventListener('visibilitychange', hide);
      window.removeEventListener('pagehide', stop);
      release(stream);
      mediaRecorderRef.current = null;
      clearInterval(recordingIntervalRef.current);
    };
  }, [stream, stop]);

  const open = () => run(async ({ signal }) => {
    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') throw Error('Upload a recording or open the local studio to record.');
    const input = await navigator.mediaDevices.getUserMedia({
      video: { width: { min: 1920 }, height: { min: 1080 }, frameRate: { min: 25, ideal: 30 }, facingMode: 'user' },
      audio: true,
    }).catch((e: unknown) => {
      throw Error(e instanceof DOMException && e.name === 'NotAllowedError'
        ? 'Allow the camera and microphone in your browser or upload a clip.'
        : 'Check that your camera supports 1080p and that your microphone is connected. You can also upload a clip.');
    });
    if (signal.aborted || document.hidden) return release(input);
    setStream(input);
  });

  function record() {
    if (!stream || mediaRecorderRef.current) return;
    const mimeType = ['video/mp4;codecs=avc1.42E028,mp4a.40.2', 'video/mp4', 'video/webm']
      .find(type => MediaRecorder.isTypeSupported(type));
    const failed = () => { stop(); fail('Recording stopped. Check the camera and microphone or choose a file.'); };
    if (!mimeType) return failed();
    try {
      const mediaRecorder = new MediaRecorder(stream, { mimeType, videoBitsPerSecond: 8_000_000 });
      const recordedChunks: Blob[] = [];
      mediaRecorder.ondataavailable = e => { if (e.data.size) recordedChunks.push(e.data); };
      mediaRecorder.onerror = failed;
      const started = performance.now();
      const seconds = () => (performance.now() - started) / 1000;
      mediaRecorder.onstop = () => {
        if (mediaRecorder !== mediaRecorderRef.current) return;
        const duration = seconds();
        const blob = new Blob(recordedChunks, { type: mimeType.split(';')[0] });
        stop();
        if (duration < 60 || !blob.size) return failed();
        void run(async ({ signal }) => {
          const file = blob.type === 'video/webm' ? await addWebmDuration(blob, duration) : blob;
          if (!signal.aborted) onTake(file);
        });
      };
      for (const track of stream.getTracks()) track.onended = failed;
      mediaRecorder.start(1000);
      mediaRecorderRef.current = mediaRecorder;
      setRecordingTime(0);
      recordingIntervalRef.current = window.setInterval(() => {
        const elapsed = seconds();
        setRecordingTime(Math.floor(elapsed));
        if (elapsed >= 61 && mediaRecorder.state === 'recording') mediaRecorder.stop();
      }, 200);
    } catch { failed(); }
  }

  return <>
    {stream && <video ref={video} muted playsInline autoPlay aria-label="Camera preview" />}
    {recordingTime !== null && <p role="status">
      {recordingTime < 30 ? 'Speak naturally' : 'Stay still and silent'} · {recordingTime} s
    </p>}
    <div className="pg-row">
      {!stream && !busy && <Button onClick={open}>Use camera and microphone</Button>}
      {stream && recordingTime === null && <Button variant="primary" onClick={record}>Record one minute</Button>}
      {(stream || busy) && <Button onClick={stop}>Cancel recording</Button>}
    </div>
    {error && <Notice tone="danger">{error}</Notice>}
  </>;
}

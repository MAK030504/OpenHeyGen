import { Button, Notice } from '@openheygen/ui-theme';
import { useEffect, useRef, useState } from 'react';
import { useUrl } from '../../modules/common/files.tsx';
import { cleanPicture } from '../common/photo.ts';
import { useTask } from '../common/use-task.ts';

export async function portraitFrame(el: HTMLVideoElement) {
  if (!el.videoWidth || el.seeking) throw Error('Wait for the video to finish seeking.');
  const canvas = document.createElement('canvas');
  canvas.width = el.videoWidth;
  canvas.height = el.videoHeight;
  canvas.getContext('2d')!.drawImage(el, 0, 0);
  const blob = await new Promise<Blob>((resolve, reject) =>
    canvas.toBlob((b) => (b ? resolve(b) : reject(Error('Cannot read this frame.'))), 'image/jpeg', 0.95),
  );
  return cleanPicture(blob, { minSide: 256 });
}

function release(stream: MediaStream | null) {
  stream?.getTracks().forEach((t) => t.stop());
}

export function CameraPortrait({ onFrame }: { onFrame: (photo: Blob) => void }) {
  const video = useRef<HTMLVideoElement>(null);
  const stream = useRef<MediaStream | null>(null);
  const [live, setLive] = useState(false);
  const [photo, setPhoto] = useState<Blob>();
  const url = useUrl(photo);
  const { run, error, busy, cancel, fail } = useTask();

  function stop() {
    release(stream.current);
    stream.current = null;
    if (video.current) video.current.srcObject = null;
    setLive(false);
  }

  useEffect(() => {
    function close() {
      cancel();
      stop();
    }
    function hidden() {
      if (document.hidden) close();
    }
    window.addEventListener('pagehide', close);
    document.addEventListener('visibilitychange', hidden);
    return () => {
      window.removeEventListener('pagehide', close);
      document.removeEventListener('visibilitychange', hidden);
      release(stream.current);
      stream.current = null;
    };
  }, [cancel]);

  const start = () =>
    run(async ({ signal }) => {
      if (!navigator.mediaDevices?.getUserMedia)
        throw Error('Open this page over HTTPS or localhost, or upload a photo.');
      const input = await navigator.mediaDevices
        .getUserMedia({
          video: { facingMode: 'user', width: { ideal: 1280 }, height: { ideal: 720 } },
          audio: false,
        })
        .catch((e: unknown) => {
          if (e instanceof Error && e.name === 'NotAllowedError')
            throw Error('Allow camera access in your browser or upload a photo.');
          throw Error('Cannot start the camera. Check your device or upload a photo.');
        });
      const el = video.current;
      if (signal.aborted || !el) return release(input);
      stream.current = input;
      input.getVideoTracks()[0]?.addEventListener(
        'ended',
        () => {
          if (stream.current === input) {
            stop();
            fail('Camera disconnected. Check your device and try again.');
          }
        },
        { once: true },
      );
      el.srcObject = input;
      try {
        await el.play();
      } catch {
        if (stream.current === input) stop();
        throw Error('Cannot display the camera preview. Try again or upload a photo.');
      }
      if (!signal.aborted && stream.current === input) {
        setPhoto(undefined);
        setLive(true);
      }
    });

  const capture = () =>
    run(async ({ signal }) => {
      const frame = portraitFrame(video.current!);
      stop();
      const result = await frame;
      if (!signal.aborted) setPhoto(result);
    });

  const size = { maxHeight: 230, width: '100%', borderRadius: 12 };
  return (
    <div style={{ display: 'grid', gap: 10, minWidth: 0 }}>
      <p className="small muted">
        Center your face in even light. Only a still photo is captured. Your microphone stays off.
      </p>
      <video ref={video} muted playsInline hidden={!live} style={size} aria-label="Live camera" />
      {photo && url && <img alt="Camera preview" src={url} style={{ ...size, objectFit: 'contain' }} />}
      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
        {busy ? (
          <Button
            onClick={() => {
              cancel();
              stop();
            }}
          >
            Cancel
          </Button>
        ) : live ? (
          <>
            <Button variant="primary" onClick={capture}>
              Take photo
            </Button>
            <Button onClick={stop}>Stop camera</Button>
          </>
        ) : photo ? (
          <>
            <Button variant="primary" onClick={() => onFrame(photo)}>
              Use photo
            </Button>
            <Button onClick={start}>Retake</Button>
          </>
        ) : (
          <Button variant="primary" onClick={start}>
            Start camera
          </Button>
        )}
      </div>
      {error && <Notice tone="danger">{error}</Notice>}
    </div>
  );
}

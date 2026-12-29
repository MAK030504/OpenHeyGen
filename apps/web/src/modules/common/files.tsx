import { useState, useRef, useEffect, useCallback, type DragEvent } from 'react';
import { Modal, Button, Notice } from '@openheygen/ui-theme';
import { useApp, useCollection } from '../../services.tsx';
import { useTask } from '../../pages/common/use-task.ts';
import './files.css';

export const videos = 'video/mp4,video/webm,video/quicktime';
export const images = 'image/jpeg,image/webp,image/png';
export interface Media {
  /** Only present for the original, unmodified item chosen from Media. */
  assetId?: string;
  blob: Blob;
  name: string;
  video: boolean;
  width: number;
  height: number;
  seconds: number;
}
export function useUrl(blob?: Blob) {
  const [entry, set] = useState<{ blob: Blob; url: string }>();
  useEffect(() => {
    if (!blob) {
      set(undefined);
      return;
    }
    const u = URL.createObjectURL(blob);
    set({ blob, url: u });
    return () => URL.revokeObjectURL(u);
  }, [blob]);
  // A change of asset must never display the previous blob under the new label.
  return entry && entry.blob === blob ? entry.url : '';
}
export async function inspect(blob: Blob, name: string, accept = videos): Promise<Media> {
  if (!accept.split(',').includes(blob.type.split(';')[0]!.toLowerCase()))
    throw Error('Unsupported file type. Choose ' + accept.replaceAll(',', ', ') + '.');
  const video = blob.type.startsWith('video/');
  if (blob.size > (video ? 512 : 20) * 1024 ** 2) throw Error('Choose a picture under 20 MB or a video under 512 MB.');
  let width = 0,
    height = 0,
    seconds = 0;
  if (video) {
    const el = document.createElement('video');
    el.preload = 'metadata';
    const url = URL.createObjectURL(blob);
    try {
      await new Promise<void>((resolve, reject) => {
        el.onloadedmetadata = () => resolve();
        el.onerror = () => reject(Error('This video cannot be decoded. Try MP4 or WebM.'));
        el.src = url;
      });
      width = el.videoWidth;
      height = el.videoHeight;
      seconds = el.duration;
      if (!Number.isFinite(seconds) || seconds <= 0 || seconds > 7200)
        throw Error('Choose a video up to two hours with a known duration.');
    } finally {
      el.removeAttribute('src');
      el.load();
      URL.revokeObjectURL(url);
    }
  } else {
    const bitmap = await createImageBitmap(blob).catch(() => {
      throw Error('This picture could not be opened. It may be damaged. Choose another file.');
    });
    width = bitmap.width;
    height = bitmap.height;
    bitmap.close();
  }
  if (!width || !height || width * height > 56000000) throw Error('Choose a smaller file with visible picture data.');
  return { blob, name, video, width, height, seconds };
}
export function useFile(accept = videos, initial?: Media) {
  const ref = useRef<HTMLInputElement>(null),
    task = useTask();
  const [media, set] = useState<Media | undefined>(initial),
    [library, show] = useState(false);
  const load = (blob: Blob, name: string, assetId?: string) =>
    task.run(async ({ signal }) => {
      const data = await inspect(blob, name, accept);
      signal.throwIfAborted();
      set(assetId ? { ...data, assetId } : data);
      show(false);
    });
  const read = (f?: File) => {
    if (f) void load(f, f.name);
  };
  const url = useUrl(media?.blob);
  const drop = {
    onDragOver: (e: DragEvent) => e.preventDefault(),
    onDrop: (e: DragEvent) => {
      e.preventDefault();
      read(e.dataTransfer.files[0]);
    },
  };
  const input = (
    <>
      <input
        type="file"
        hidden
        accept={accept}
        ref={ref}
        onChange={(e) => {
          read(e.target.files?.[0]);
          e.target.value = '';
        }}
      />
      {library ? <Library accept={accept} close={() => show(false)} pick={load} error={task.error} /> : null}
      {task.error && !library ? <Notice tone="danger">{task.error}</Notice> : null}
    </>
  );
  return { media, url, input, drop, load, choose: () => ref.current?.click(), library: () => show(true), reset: () => set(undefined) };
}
function Library({
  accept,
  close,
  pick,
  error,
}: {
  accept: string;
  close: () => void;
  pick: (blob: Blob, name: string, assetId: string) => void;
  error: string | null;
}) {
  const assets = useCollection('assets') ?? [];
  const list = assets.filter((a) => accept.split(',').includes(a.blob.type.split(';')[0]!));
  return (
    <Modal open title="Choose from library" onClose={close}>
      {error ? <Notice tone="danger">{error}</Notice> : null}
      <div className="mg-list">
        {list.map((a) => (
          <button type="button" className="btn" key={a.id} onClick={() => pick(a.blob, a.name, a.id)}>
            {a.name} · {a.kind}
          </button>
        ))}
        {list.length ? null : <p>No matching files in this browser yet.</p>}
      </div>
    </Modal>
  );
}
export function Output({ blob, title = 'Result' }: { blob: Blob; title?: string }) {
  const url = useUrl(blob),
    { store } = useApp(),
    task = useTask();
  const kind = blob.type.startsWith('video') ? 'video' : 'image';
  const [saved, save] = useState<Blob>();
  const name = title + (kind === 'image' ? '.png' : blob.type.includes('mp4') ? '.mp4' : blob.type.includes('quicktime') ? '.mov' : '.webm');
  return (
    <article className="mg-result">
      <h3>{title}</h3>
      {url && (kind === 'video' ? <video src={url} controls playsInline /> : <img src={url} alt={title} />)}
      <div className="pg-row">
        {url && <a className="btn btn-primary" href={url} download={name}>
          Download
        </a>}
        <Button
          disabled={task.busy || saved === blob}
          onClick={() =>
            void task.run(async () => {
              await store.addAsset({ blob, kind, name });
              save(blob);
            })
          }
        >
          {saved === blob ? 'Saved' : 'Save to library'}
        </Button>
      </div>
      {task.error ? <Notice tone="danger">{task.error}</Notice> : null}
    </article>
  );
}
export function useRender(resultTitle?:string, revision?:unknown) {
  const task = useTask(),
    [progress, set] = useState<number>(),
    [result, show] = useState<{blob:Blob;revision:unknown}>();
  // An edited document must not offer a download from an earlier render.
  useEffect(() => { show(old => old?.revision === revision ? old : undefined); }, [revision]);
  const render = (fn: (signal: AbortSignal, progress: (fraction: number) => void, report: (note: string) => void) => Promise<Blob>) =>
    task.run(async ({ signal, onProgress }) => {
      set(undefined);
      const blob = await fn(signal, fraction => {
        if (!signal.aborted) set(fraction);
      }, note => onProgress({ phase: 'running', note }));
      signal.throwIfAborted();
      show({blob, revision});
    });
  const status = (
    <>
      {task.busy ? (
        <div className="pg-row mg-status">
          {task.progress?.note
            ? <span role="status">{task.progress.note}</span>
            : <progress aria-label="Export progress" max={1} value={progress} />}
          <Button onClick={task.cancel}>Cancel</Button>
        </div>
      ) : null}
      {task.error ? <Notice tone="danger">{task.error}</Notice> : null}
      {task.warning && <Notice tone="warn">{task.warning}</Notice>}
      {result && result.revision === revision ? <Output blob={result.blob} title={resultTitle} /> : null}
    </>
  );
  const reset = useCallback(()=>{
    task.cancel();
    set(0);
    show(undefined);
  },[task.cancel]);
  return { render, status, busy: task.busy, reset, result: result?.revision === revision ? result?.blob : undefined };
}

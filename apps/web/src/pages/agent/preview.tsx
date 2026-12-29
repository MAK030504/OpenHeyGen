import type { Asset } from '@openheygen/contracts';
import { buildTimeline, createPreview, type PreviewHandle, type StudioStore } from '@openheygen/studio-core';
import { Button, Modal, Notice } from '@openheygen/ui-theme';
import { useEffect, useRef, useState } from 'react';
import { useApp } from '../../services.tsx';
import { clock } from '../common/format.ts';
import { messageOf } from '../common/use-task.ts';
import { openBoard, type Storyboard } from './board.ts';

/** The same pictures and scene assembly as Studio, with new assets held only for the preview. */
function previewStore(store: StudioStore): StudioStore {
  const local = new Map<string, Asset>();
  return {
    ...store,
    assets: {
      ...store.assets,
      async get(id) { return local.get(id) ?? store.assets.get(id); },
      async remove(id) { local.delete(id); },
    },
    async addAsset(input) {
      const asset: Asset = { ...input, createdAt: Date.now(), id: crypto.randomUUID() };
      local.set(asset.id, asset);
      return asset;
    },
  };
}

export function BoardPreview({ board, close }: { board: Storyboard; close: () => void }) {
  const { store } = useApp();
  const canvas = useRef<HTMLCanvasElement>(null);
  const [player, setPlayer] = useState<PreviewHandle>();
  const [starts, setStarts] = useState<number[]>([]);
  const [at, seek] = useState(0);
  const [playing, play] = useState(false);
  const [sound, setSound] = useState(false);
  const [muted, mute] = useState(false);
  const [error, fail] = useState('');
  const index = Math.max(0, starts.findLastIndex(start => start <= at));
  const position = useRef(0);

  useEffect(() => {
    const stop = new AbortController();
    const { signal } = stop;
    let active: PreviewHandle | undefined;
    setPlayer(undefined);
    fail('');
    void openBoard(previewStore(store), board, signal, async (memory, project) => {
      signal.throwIfAborted();
      setSound(project.scenes.some(scene => scene.take && scene.voice?.volume));
      if (muted) for (const scene of project.scenes) {
        if (scene.voice) scene.voice = { ...scene.voice, volume: 0 };
      }
      const resume = position.current;
      const handle = await createPreview(canvas.current!, project, memory, (seconds, running) => {
        if (signal.aborted) return;
        position.current = seconds;
        seek(seconds);
        play(running);
      });
      if (signal.aborted) return handle.destroy();
      active = handle;
      if (resume) await handle.seek(resume);
      if (signal.aborted) return;
      setStarts(buildTimeline(project).sceneStarts);
      setPlayer(handle);
    }).catch(reason => { if (!signal.aborted) fail(messageOf(reason)); });
    return () => { stop.abort(); active?.destroy(); };
  }, [board, store, muted]);

  const run = (action: Promise<void>) => {
    fail('');
    void action.catch(reason => fail(messageOf(reason)));
  };
  const jump = (seconds: number) => {
    if (!player) return;
    player.pause();
    run(player.seek(seconds));
  };
  return <Modal open title="Storyboard preview" width={740} onClose={close}>
    <div className="ag-preview">
      <canvas ref={canvas} aria-label="Video preview" />
      {!player && !error && <p role="status">Preparing scenes…</p>}
      {error && <Notice tone="danger">{error}</Notice>}
      {player && <>
        <label>Scene {index + 1} of {starts.length} · {clock(at)} / {clock(player.durationSec)}
          <input type="range" aria-label="Preview position" min={0} max={player.durationSec}
            step={0.01} value={at} onChange={event => jump(Number(event.target.value))} />
        </label>
        <div className="ag-revisions">
          <Button disabled={!index} onClick={() => jump(starts[index - 1]!)}>Previous scene</Button>
          <Button variant="primary" onClick={() => playing ? player.pause() : run(player.play())}>
            {playing ? 'Pause' : 'Play'}
          </Button>
          <Button disabled={index + 1 >= starts.length} onClick={() => jump(starts[index + 1]!)}>Next scene</Button>
          {sound && <Button onClick={() => { player.pause(); mute(!muted); }}>{muted ? 'Unmute' : 'Mute'}</Button>}
        </div>
        <small>{sound ? 'Only scenes with saved narration have sound.' :
          'Silent preview. You can record or generate narration in Studio.'}</small>
      </>}
    </div>
  </Modal>;
}

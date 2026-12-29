import { useCallback, useEffect, useRef, useState } from 'react';
import { useTask } from '../common/use-task.ts';

type Sound = string | Blob;
/** One active sample per picker, and no generated preview survives a source change or refresh. */
export function usePreview() {
  const [playing, setPlaying] = useState<string | null>(null);
  const [loading, setLoading] = useState<string | null>(null);
  const audio = useRef<HTMLAudioElement>(null);
  const made = useRef(new Map<string, string>());
  const generation = useRef(0);
  const { run, cancel, error, fail, progress } = useTask();
  const stop = useCallback(() => {
    generation.current++;
    audio.current?.pause();
    setPlaying(null);
    setLoading(null);
    cancel();
  }, [cancel]);
  const clear = useCallback(() => {
    stop();
    made.current.forEach(url => URL.revokeObjectURL(url));
    made.current.clear();
  }, [stop]);
  useEffect(() => clear, [clear]);
  const toggle = async (id: string, load: (ctx: Parameters<Parameters<typeof run>[0]>[0]) => Promise<Sound>) => {
    stop();
    if (playing === id || loading === id) return;
    const current = generation.current;
    setLoading(id);
    const sound = made.current.get(id) ?? await run(load);
    if (generation.current !== current) return;
    if (!sound) { setLoading(null); return; }
    const url = typeof sound === 'string' ? sound : URL.createObjectURL(sound);
    if (typeof sound !== 'string') made.current.set(id, url);
    const el = audio.current = new Audio();
    const failed = () => {
      if (generation.current !== current) return;
      setPlaying(null);
      setLoading(null);
      fail('This sample could not be played. Check your sound settings, then try again.');
    };
    el.onerror = failed;
    el.src = url;
    el.onended = () => { if (generation.current === current) setPlaying(null); };
    try {
      await el.play();
      if (generation.current === current) setPlaying(id);
    } catch {
      failed();
    } finally {
      if (generation.current === current) setLoading(null);
    }
  };
  return { playing, loading, error, toggle, progress, clear, stop };
}

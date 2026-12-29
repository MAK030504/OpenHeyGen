import { useEffect, useRef, useState } from 'react';
import { useTask } from '../common/use-task.ts';

type Sound = string | Blob;
/** Plays one sample at a time. Samples that had to be created are kept until the page is left, so they are paid for once. */
export function usePreview() {
  const [playing, setPlaying] = useState<string | null>(null); const [loading, setLoading] = useState<string | null>(null);
  const audio = useRef<HTMLAudioElement>(null); const made = useRef(new Map<string, string>());
  const request = useRef(0);
  const { run, cancel, error, fail } = useTask();
  useEffect(() => { const urls = made.current; return () => { request.current++; audio.current?.pause(); urls.forEach((u) => URL.revokeObjectURL(u)); urls.clear(); }; }, []);
  const toggle = async (id: string, load: (ctx: Parameters<Parameters<typeof run>[0]>[0]) => Promise<Sound>) => {
    const token = ++request.current;
    cancel();
    audio.current?.pause(); setPlaying(null);
    if (playing === id || loading === id) { setLoading(null); return; }
    setLoading(id);
    const sound = made.current.get(id) ?? await run(load);
    if (request.current !== token) return;
    if (!sound) { setLoading(null); return; }
    const url = typeof sound === 'string' ? sound : URL.createObjectURL(sound);
    if (typeof sound !== 'string') made.current.set(id, url);
    const el = audio.current ??= new Audio(); el.src = url;
    const failed = () => {
      if (request.current !== token) return;
      setPlaying(null);
      fail('This sample could not be played. Check your sound settings, then try again.');
    };
    el.onended = () => setPlaying(null);
    el.onerror = failed;
    try { await el.play(); if (request.current === token) setPlaying(id); }
    catch { failed(); }
    finally { if (request.current === token) setLoading(null); }
  };
  return { playing, loading, error, toggle };
}

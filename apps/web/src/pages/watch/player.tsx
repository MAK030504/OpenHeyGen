/** The video with our own bar. It shows while the video is paused, under the pointer and with the keyboard. */
import type { ExportedVideo } from '@openheygen/contracts';
import { Notice } from '@openheygen/ui-theme';
import { ClosedCaption, Maximize, Minimize, Pause, Play, Volume2, VolumeX } from 'lucide-react';
import { useEffect, useRef, useState, type CSSProperties } from 'react';
import { useApp, useAssetState } from '../../services.tsx';
import { useSavedTrack } from '../videos/track.ts';
import { Loading } from '../common/ui.tsx';

const SPEEDS = [1, 1.25, 1.5, 2, 0.5];
const time = (seconds: number) => { const s = Math.max(0, Math.floor(seconds)); return `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`; };
export function Player({ video, captions }: { video: ExportedVideo; /** WebVTT, or null when there is none. */ captions: string | null }) {
  const { toast } = useApp();
  const { url, error } = useAssetState(video.assetId); const box = useRef<HTMLDivElement>(null); const film = useRef<HTMLVideoElement>(null);
  const [failed, setFailed] = useState(false); const [playing, setPlaying] = useState(false); const [at, setAt] = useState(0); const [length, setLength] = useState(video.durationSec);
  const [muted, setMuted] = useState(false); const [speed, setSpeed] = useState(1); const [words, setWords] = useState(false); const [full, setFull] = useState(false);
  const track = useSavedTrack(captions, video.subtitles?.linePercent);
  useEffect(() => { const text = film.current?.textTracks[0]; if (text) text.mode = words ? 'showing' : 'hidden'; }, [words, track, url]);
  useEffect(() => { const change = () => setFull(Boolean(box.current) && document.fullscreenElement === box.current); document.addEventListener('fullscreenchange', change); return () => document.removeEventListener('fullscreenchange', change); }, []);
  if (error) return <Notice tone="danger">{error === 'missing' ? 'The video file is missing. Export the project again in Studio.' : 'Could not read the video from this browser. Reload and try again.'}</Notice>;
  if (failed) return <Notice tone="danger">This browser could not play the file. Download it and open it in a video player.</Notice>;
  if (!url) return <Loading label="Opening the video" />;
  const toggle = () => {
    const v = film.current;
    if (!v) return;
    if (!v.paused) { v.pause(); return; }
    void v.play().catch(reason => {
      if (reason?.name !== 'AbortError') toast('Playback could not start. Try Play again or download the video.');
    });
  };
  const faster = () => { const next = SPEEDS[(SPEEDS.indexOf(speed) + 1) % SPEEDS.length]!; setSpeed(next); if (film.current) film.current.playbackRate = next; };
  const screen = () => void (full ? document.exitFullscreen() : box.current?.requestFullscreen())?.catch(() =>
    toast(full ? 'Could not leave full screen. Press Escape.' : 'This browser blocked full screen. Allow it in your browser settings and try again.'));
  const part = { '--at': `${length ? Math.min(100, (at / length) * 100) : 0}%` } as CSSProperties;
  return <div ref={box} className={`wa-film ${playing ? 'wa-playing' : ''}`} style={part}>
    <video ref={film} src={url} playsInline aria-label={video.title} onClick={toggle} onError={() => setFailed(true)} onPlay={() => setPlaying(true)} onPause={() => setPlaying(false)} onEnded={() => setPlaying(false)} onTimeUpdate={(e) => setAt(e.currentTarget.currentTime)}
      onVolumeChange={(e) => setMuted(e.currentTarget.muted)} onLoadedMetadata={(e) => { if (Number.isFinite(e.currentTarget.duration)) setLength(e.currentTarget.duration); }}>{track ? <track kind="captions" src={track} label="Captions" /> : null}</video>
    <i className="wa-thin" aria-hidden="true" />
    <div className="wa-bar" role="group" aria-label="Player">
      <button type="button" aria-label={playing ? 'Pause' : 'Play'} onClick={toggle}>{playing ? <Pause size={16} fill="currentColor" aria-hidden="true" /> : <Play size={16} fill="currentColor" aria-hidden="true" />}</button>
      <input type="range" aria-label="Position" aria-valuetext={`${time(at)} of ${time(length)}`} min={0} max={length || 1} step={0.05} value={Math.min(at, length || 1)} onChange={(e) => { const to = Number(e.target.value); setAt(to); if (film.current) film.current.currentTime = to; }} />
      <span>{time(at)}/{time(length)}</span>
      {track && <button type="button" aria-label="Captions in the video" aria-pressed={words} onClick={() => setWords(!words)}><ClosedCaption size={18} aria-hidden="true" /></button>}
      <button type="button" aria-label={muted ? 'Sound on' : 'Sound off'} onClick={() => { if (film.current) film.current.muted = !muted; }}>{muted ? <VolumeX size={18} fill="currentColor" aria-hidden="true" /> : <Volume2 size={18} fill="currentColor" aria-hidden="true" />}</button>
      <button type="button" aria-label={`Speed: ${speed}x`} onClick={faster}>{speed}x</button>
      {document.fullscreenEnabled ? <button type="button" aria-label={full ? 'Leave full screen' : 'Full screen'} onClick={screen}>{full ? <Minimize size={18} aria-hidden="true" /> : <Maximize size={18} aria-hidden="true" />}</button> : null}
    </div></div>;
}

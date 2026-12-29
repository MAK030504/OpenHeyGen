import { useMemo } from 'react';
import { useUrl } from '../../modules/common/files.tsx';

/** Only the browser preview needs the extra positioning cue. Keep downloaded captions portable. */
export function playbackText(vtt: string, line = 80): string {
  const position = Number.isFinite(line) && line >= 0 && line <= 100 ? line : 80;
  return vtt.replace(/^(\d+:\d\d:\d\d\.\d{3} --> \d+:\d\d:\d\d\.\d{3})$/gm, '$1 line:' + position + '%');
}

export function useSavedTrack(captions?: string | null, line?: number) {
  const blob = useMemo(() => captions ? new Blob([playbackText(captions, line)], { type:'text/vtt' }) : undefined, [captions,line]);
  return useUrl(blob);
}

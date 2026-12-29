/*! Shaka Player, Copyright 2016 Google LLC, Apache-2.0.
 * Adapted getBufferedInfo and bufferedAheadOf from time_ranges_utils.js
 * for HTMLMediaElement.played snapshots and bounded playback. See NOTICE.txt.
 */
export function playedInfo(ranges) {
  if (!ranges || (ranges.length === 1 && ranges.end(0) - ranges.start(0) < 1e-4)) return [];
  const ret = [];
  for (let i = 0; i < ranges.length; i++) ret.push({ start: ranges.start(i), end: ranges.end(i) });
  return ret;
}

export function watched(ranges, from = 0, to = Infinity) {
  let result = 0;
  for (const {start, end} of ranges) {
    if (end > from && start < to) result += Math.min(end, to) - Math.max(start, from);
  }
  return result;
}

// Keep coverage separate from elapsed playback. Rewatching a segment adds
// time, but cannot fill a gap left by a seek. The server also normalizes.
export function coverage(intervals, duration) {
  const merged = [];
  for (const {start, end} of [...intervals].sort((a, b) => a.start - b.start)) {
    const lo = Math.max(start, 0), hi = Math.min(end, duration);
    if (hi <= lo) continue;
    const last = merged.at(-1);
    if (last && last.end >= lo) last.end = Math.max(last.end, hi);
    else merged.push({start:lo, end:hi});
  }
  return merged;
}

export function observePlay(media, send, page = window) {
  let current, last, sentAt;
  function start() {
    current ??= {id:crypto.randomUUID(), seq:0, seconds:0, intervals:[]};
    last = media.currentTime;
    flush();
  }
  function sample() {
    if (!current || media.seeking || last === undefined) return;
    const here = media.currentTime;
    const played = playedInfo(media.played);
    const seconds = watched(played, last, here);
    if (seconds > 0) {
      current.seconds += seconds;
      for (const {start, end} of played) {
        if (end > last && start < here) current.intervals.push({start:Math.max(last,start),end:Math.min(here,end)});
      }
      current.intervals = coverage(current.intervals, media.duration || Infinity);
    }
    last = here;
  }
  function flush() {
    if (!current) return;
    sample();
    current.seq++;
    sentAt = performance.now();
    send({...current});
  }
  media.addEventListener('playing', start);
  media.addEventListener('timeupdate', () => {
    sample();
    if (current && performance.now() - sentAt >= 5000) flush();
  });
  media.addEventListener('seeking', () => { last = undefined; });
  media.addEventListener('seeked', () => { last = media.currentTime; });
  media.addEventListener('pause', flush);
  media.addEventListener('ended', () => { flush(); current = undefined; });
  media.addEventListener('emptied', () => { current = last = undefined; });
  page.addEventListener('pagehide', flush);
}

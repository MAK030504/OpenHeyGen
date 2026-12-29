/**
 * Adapted from arita-yuto/video-review's comment-nav.ts and markers.ts
 * (MIT, Copyright 2025 Yuto Arita). Published comments and reactions share
 * one track. See NOTICE.txt for source revisions and licences.
 */
export function adjacentByTime(items, time, step) {
  const SAME_MOMENT_S = 0.005;
  let best = null;
  let earliest = Infinity;
  let latest = -Infinity;
  for (const item of items) {
    earliest = Math.min(earliest, item.time);
    latest = Math.max(latest, item.time);
    const ahead = step === 1 ? item.time > time + SAME_MOMENT_S : item.time < time - SAME_MOMENT_S;
    if (ahead && (best === null || (step === 1 ? item.time < best.time : item.time > best.time))) best = item;
  }
  if (!best && items.length && latest - earliest <= SAME_MOMENT_S) return items[0];
  return best;
}

export function sourceMarkers(comments, duration, width) {
  if (!(width > 0 && duration > 0)) return [];
  const fraction = time => Math.min(time, duration) / duration;
  const markers = [];
  for (const comment of [...comments].sort((a, b) => a.time - b.time)) {
    const marker = markers.at(-1);
    if (marker && (fraction(comment.time) - marker.fraction) * width < 28) {
      marker.comments.push(comment);
    } else {
      markers.push({time: comment.time, fraction: fraction(comment.time), comments:[comment]});
    }
  }
  return markers;
}

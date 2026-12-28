import { items, key, line, localValue, when } from '../common/local.ts';

export interface Comment { id: string; author: string; text: string; at: number }
export interface Viewing { id: string; position: number; ended: boolean }
export interface Review { comments: Comment[]; reactions: string[]; plays: Viewing[] }
export const blank = (): Review => ({ comments: [], reactions: [], plays: [] });
export function readReview(raw: unknown): Review {
  if (!raw || typeof raw !== 'object') return blank();
  const r = raw as Partial<Review>;
  return {
    comments: items(r.comments).map(c => ({ id: key(c.id), text: line(c.text, 1500), author: line(c.author, 60), at: when(c.at) })).filter(c => c.id && c.text),
    reactions: Array.isArray(r.reactions) ? r.reactions.map(key).filter(Boolean) : [],
    plays: items(r.plays).map(p => ({ id: key(p.id), position: when(p.position), ended: p.ended === true })).filter(p => p.id)
  };
}
export const reviews = (videoId: string) => localValue('ov.review.' + videoId, readReview);
export function recordPlay(review: Review, play: Viewing): Review {
  const plays = review.plays.filter(p => p.id !== play.id);
  return { ...review, plays: [...plays, play].slice(-1000) };
}
export function insights(plays: Viewing[], duration: number) {
  const buckets = [0, 0, 0, 0];
  let finished = 0;
  for (const play of plays) {
    if (play.ended) finished++;
    else if (duration > 0) {
      const idx = Math.max(0, Math.min(3, Math.floor(4 * play.position / duration)));
      buckets[idx] = buckets[idx]! + 1;
    }
  }
  return { started: plays.length, finished, buckets };
}

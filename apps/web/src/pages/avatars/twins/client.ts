import { pairedRequest } from '../../../lib/media.ts';
import { inspect } from '../../../modules/common/files.tsx';
import { mediaTimes } from '../../../modules/common/media-times.ts';

export interface TwinItem {
  id: string; name: string; status: string; progress?: string; tuning?: string;
  model?: string; reason?: string; url?: string;
}
export interface TwinPage { rows: TwinItem[]; more: boolean }
export interface Setup { account: boolean; storage: boolean }

export async function twins<T>(body: object, signal?: AbortSignal): Promise<T> {
  const response = await pairedRequest('/twins', body, signal);
  const data = await response.json();
  if (!response.ok) throw Error(data.error || 'Connect the local studio, then refresh.');
  return data;
}

export async function reviewFootage(blob: Blob) {
  if (blob.size > 128 * 1024 * 1024) throw Error('Choose a one-minute recording under 128 MB.');
  const media = await inspect(blob, 'Training recording', 'video/mp4,video/webm');
  if (Math.min(media.width, media.height) < 1080 || media.seconds < 59.9)
    throw Error('Record at least one minute in 1080p or higher. Use a desktop camera app for best results.');
  const bytes = await blob.arrayBuffer();
  const { frames, hasAudio } = await mediaTimes(bytes);
  if (hasAudio === false) throw Error('There is no audio track. Record again with the microphone on.');
  if (frames.length && frames.length / media.seconds < 24.9) throw Error('Record again at 25 frames per second or higher.');
  const checksum = btoa(String.fromCharCode(...new Uint8Array(await crypto.subtle.digest('SHA-256', bytes))));
  return { ...media, checksum };
}

interface Ticket { ticket: string; url: string; headers: Record<string, string> }
export async function train(
  file: Awaited<ReturnType<typeof reviewFootage>>, name: string,
  permission: { faceConsent: boolean; voiceConsent: boolean; reviewed: boolean },
  signal: AbortSignal, progress: (label: string) => void,
) {
  progress('Preparing a private upload…');
  const { ticket, url, headers } = await twins<Ticket>({
    action: 'upload', name, ...permission, type: file.blob.type, size: file.blob.size,
    checksum: file.checksum, confirmed: true,
  }, signal);
  try {
    signal.throwIfAborted();
    progress('Uploading the reviewed recording…');
    const sent = await fetch(url, { method: 'PUT', headers, body: file.blob, signal,
      credentials: 'omit', redirect: 'error', referrerPolicy: 'no-referrer' });
    if (!sent.ok) throw Error('The upload failed. Check the private bucket permissions under Advanced.');
    signal.throwIfAborted();
  } catch (error) {
    await twins({action:'discard', ticket}).catch(() => {});
    if (error instanceof TypeError) throw Error('Unable to upload. Check your connection and the bucket sharing rules under Advanced.');
    throw error;
  }
  progress('Submitting for training. Check your account before retrying if disconnected.');
  return twins<TwinItem>({ action: 'train', ticket, confirmed: true }, signal);
}

import { useApp, useCollection, useProjects } from '../../services.tsx';
import { hasConsent } from '@openheygen/studio-core';

/** How far someone is on the way to a first video. undefined while it is being read. */
export function useProgress() {
  const app = useApp(); const avatars = useCollection('avatars'); const projects = useProjects();
  if (!avatars || !projects) return undefined;
  const avatar = avatars.some(hasConsent);
  const source = app.bound('voice')?.adapter.manifest;
  // A built-in voice is available immediately, but is not a choice the person has made yet.
  const voice = !!source && (source.location !== 'browser' ||
    avatars.some(a=>hasConsent(a) && a.voice?.providerId===source.id) ||
    projects.some(p=>p.scenes.some(s=>s.voice?.providerId===source.id)));
  const video = projects.length > 0;
  return { avatar, voice, video, done: avatar && voice && video };
}

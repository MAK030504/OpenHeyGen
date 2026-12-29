import { z } from 'zod';
import type { Avatar, ExportedVideo, Project } from '@openheygen/contracts';
import { checkPermission, checkReferences, type StudioStore } from '@openheygen/studio-core';
import type { AppServices } from '../../services.tsx';
import { localValue } from '../../pages/common/local.ts';
import { draftProject } from '../../pages/common/projects.ts';
import { runBatch } from '../../pages/batch/queue.ts';
import { batchRows, exclusive, type BatchRow } from '../../pages/batch/state.ts';
import { dataUrl } from '../common/html.ts';
import { cardPage, questions } from './player.ts';

const voice = z.object({
  name: z.string(), providerId: z.string(), voiceId: z.string(), speed: z.number(), volume: z.number(),
  pitch: z.number().optional(), pauseSec: z.number().optional(),
});
const profile = z.object({
  avatar: z.string(), voice: voice.nullable(), name: z.string().max(100), role: z.string().max(150),
  theme: z.enum(['midnight', 'lagoon', 'berry']), mode: z.enum(['speech', 'greeting', 'answers']),
  email: z.string().max(254), messages: z.boolean(), intro: z.string().max(2000), notes: z.string().max(30000),
});
export type Profile = z.infer<typeof profile>;
export const blank: Profile = {
  avatar: '', voice: null, name: '', role: '', theme: 'midnight', mode: 'speech',
  email: '', messages: false, intro: '', notes: '',
};
export const savedCard = localValue('ov.card.profile.v1', raw => profile.safeParse(raw).data ?? null);

const assembly = z.object({
  id: z.string(), speaker: z.string(),
  clips: z.array(z.object({
    script: z.string(), project: z.string(), expected: z.string(), output: z.string(),
  })).max(11),
});
type Assembly = z.infer<typeof assembly>;
export const savedVideos = localValue('ov.card.videos.v1', raw => assembly.safeParse(raw).data ?? null);

// A project can have several versions. Remember the export reserved by the
// batch, even if the tab closes between storing the file and completing the row.
export function captureOutputs(rows: BatchRow[]) {
  const saved = savedVideos.get();
  if (!saved) return;
  let changed = false;
  for (const clip of saved.clips) {
    const row = rows.find(row => row.id === clip.project);
    if (row?.output && row.output !== 'legacy' && row.output !== clip.output) {
      clip.output = row.output;
      changed = true;
    }
  }
  if (changed) savedVideos.set(saved);
}

function signature(project: Project) {
  return JSON.stringify([project.aspect, project.music, project.captions, project.scenes.map(s => ({ ...s, take: null }))]);
}

function speaker(profile: Profile, avatar: Avatar) {
  return JSON.stringify([avatar.id, avatar.photoAssetId, voice.parse(profile.voice ?? avatar.voice)]);
}

function scriptsOf(profile: Profile, faq: ReturnType<typeof questions>) {
  return [profile.intro.trim(), ...(profile.mode === 'answers' ? faq.map(q => q.answer) : [])];
}

export function readyCount(profile: Profile, avatar: Avatar | undefined, saved: Assembly | null, exports: ExportedVideo[]) {
  if (!avatar || !saved || profile.mode === 'speech' || !(profile.voice ?? avatar.voice)) return 0;
  try {
    if (saved.speaker !== speaker(profile, avatar)) return 0;
    const scripts = scriptsOf(profile, questions(profile.notes));
    return scripts.filter(script => saved.clips.some(c => c.script === script &&
      exports.some(video => video.id === c.output && video.projectId === c.project))).length;
  } catch {
    return 0;
  }
}

type Work = { app: AppServices; signal: AbortSignal; progress: (message: string) => void };

export async function checkCardPermission(app: AppServices, person: Avatar, chosen: Profile['voice']) {
  await checkPermission(app.store, person, 'share');
  if (!chosen) return;
  const provider = app.providers.find(p => p.manifest.id === chosen.providerId);
  if (provider?.voice?.lab?.isRevoked?.(chosen.voiceId)) {
    throw Error('Permission for this voice was withdrawn. Pick another voice and make new recordings.');
  }
}

async function readClip(store: StudioStore, clip: Assembly['clips'][number], avatar: Avatar) {
  if (!clip.output) return;
  const video = await store.exports.get(clip.output);
  if (!video || video.projectId !== clip.project) return;
  const project = await store.projects.get(clip.project);
  if (!project || project.trashedAt || signature(project) !== clip.expected) {
    throw Error('A card project changed or was removed. Restore it in Projects or forget these recordings to make new ones.');
  }
  if (project.scenes.length !== 1 || project.scenes[0]?.script !== clip.script ||
      video.permissions?.avatars.length !== 1 || video.permissions.avatars[0] !== avatar.id || video.permissions.recordings.length) {
    throw Error('The speaker or script does not match this card. Forget these recording links and make new videos.');
  }
  await checkReferences(store, video.permissions, 'share');
  const file = await store.assets.get(video.assetId);
  return file?.kind === 'video' && file.blob.size ? file.blob : undefined;
}

async function recordings(work: Work, profile: Profile, avatar: Avatar, faq: ReturnType<typeof questions>) {
  const { app, signal, progress } = work;
  const chosen = profile.voice ?? avatar.voice;
  if (!chosen) throw Error('Choose a voice for the recordings.');
  const scripts = scriptsOf(profile, faq);
  if (scripts.length > 11 || scripts.some(text => text.length > 750)) {
    throw Error('Use up to 10 video answers and 750 characters per recording, or choose device speech.');
  }

  const rows = batchRows.get();
  captureOutputs(rows);
  const previous = savedVideos.get();
  const key = speaker(profile, avatar);
  const reusable = previous?.speaker === key ? previous.clips : [];
  const projects: Project[] = [];
  const clips: Assembly['clips'] = [];
  const files = new Map<string, Blob>();
  const recovered: BatchRow[] = [];
  for (const script of new Set(scripts)) {
    signal.throwIfAborted();
    const existing = reusable.find(c => c.script === script);
    if (existing) {
      const pending = rows.find(row => row.id === existing.project && row.status !== 'done');
      const file = await readClip(app.store, existing, avatar);
      if (file) {
        if (pending && pending.output === existing.output) recovered.push(pending);
        files.set(script, file);
        clips.push(existing);
        continue;
      }
      if (pending) {
        const project = await app.store.projects.get(existing.project);
        if (!project || project.trashedAt || signature(project) !== existing.expected) {
          throw Error('A queued script changed. Restore the original in Projects or clear the queue in Batch Mode.');
        }
        clips.push(existing);
        continue;
      }
    }
    const i = scripts.indexOf(script);
    const project = draftProject({
      title: profile.name.trim() + ' · ' + (faq[i - 1]?.topic ?? 'Greeting'), aspect: '1:1',
      avatarId: avatar.id, voice: chosen, scripts: [script],
    });
    projects.push(project);
    clips.push({ script, project: project.id, expected: signature(project), output: '' });
  }
  // A shutdown can leave an already saved export marked pending. Settle only
  // the verified versions before considering a new render or requesting keys.
  const checkQueue = () => {
    signal.throwIfAborted();
    if (JSON.stringify(batchRows.get()) !== JSON.stringify(rows) || savedVideos.get()?.id !== previous?.id) {
      throw Error('The queue changed in another tab. Review Batch Mode before trying again.');
    }
  };
  if (recovered.length) {
    await exclusive(async () => {
      checkQueue();
      for (const row of recovered) row.status = 'done';
      batchRows.set(rows);
    });
  }
  if (files.size !== clips.length) {
    const pending = rows.filter(row => row.status !== 'done');
    if (pending.length && (projects.length || pending.some(row => !clips.some(c => c.project === row.id)))) {
      throw Error('Finish or clear the other queue in Batch Mode. Then return here to build this card.');
    }
    if (!app.bound('talking-photo') || app.bound('voice')?.adapter.manifest.id !== chosen.providerId) {
      throw Error('To create the missing clips, set up animation and choose a voice from the active source.');
    }
    const job = { id: crypto.randomUUID(), speaker: key, clips };
    checkQueue();
    savedVideos.set(job);
    progress('Checking costs and permissions');
    try {
      await runBatch({ ...work, ...(projects.length ? { projects } : {}) });
    } finally {
      const current = batchRows.get();
      // A declined confirmation or failed preflight never entered the queue.
      // Keep the previous set available if the owner undoes their edits.
      if (projects.length && !projects.some(p => current.some(row => row.id === p.id)) && savedVideos.get()?.id === job.id) {
        savedVideos.set(previous);
      } else {
        captureOutputs(current);
      }
    }
    signal.throwIfAborted();
    const saved = savedVideos.get();
    if (saved?.id === previous?.id) throw Error('Generation was cancelled. Your saved recordings are unchanged.');
    if (saved?.id !== job.id) throw Error('Another tab changed the card. Reopen the saved draft before continuing.');
    for (const clip of saved.clips) {
      if (files.has(clip.script)) continue;
      const file = await readClip(app.store, clip, avatar);
      if (!file) throw Error('Generation did not finish. Your draft is saved. Review generation again to continue.');
      files.set(clip.script, file);
    }
  }

  let bytes = 0;
  const videos: string[] = [];
  for (const script of scripts) {
    signal.throwIfAborted();
    progress('Adding recording ' + (videos.length + 1) + ' of ' + scripts.length);
    const file = files.get(script)!;
    bytes += file.size;
    if (bytes > 100_000_000) throw Error('The clips exceed 100 MB. Choose a greeting only or shorten the answers. Videos remain in Exported Videos.');
    videos.push(await dataUrl(file));
  }
  return videos;
}

export async function buildCard(work: Work, value: Profile, person: Avatar | undefined) {
  const { app, signal, progress } = work;
  const profile = profileForSave(value);
  const { name, role, intro, theme, messages } = profile;
  const email = messages ? profile.email.trim() : '';
  if (!person || person.id !== profile.avatar) throw Error('Choose a portrait with permission to share.');
  if (![name, role, intro].every(s => s.trim())) throw Error('Enter your name, role and welcome message.');
  if (messages && !z.regexes.html5Email.test(email)) throw Error('Enter one valid contact email or turn off messages.');
  const faq = questions(profile.notes);
  progress('Checking your portrait');
  const chosen = profile.mode === 'speech' ? null : profile.voice ?? person.voice ?? null;
  await checkCardPermission(app, person, chosen);
  const photo = await app.store.assets.get(person.photoAssetId);
  if (photo?.kind !== 'image') throw Error('This portrait is missing. Choose another portrait.');
  signal.throwIfAborted();
  const videos = profile.mode === 'speech' ? [] : await recordings(work, profile, person, faq);
  progress('Putting the card together');
  const img = await dataUrl(photo.blob);
  await checkCardPermission(app, person, chosen);
  signal.throwIfAborted();
  const card = { name: name.trim(), role: role.trim(), intro: intro.trim(), theme, email, img, faq, videos };
  const blob = cardPage(card);
  return { file: new File([blob], 'business-card.html', { type: blob.type }), person, chosen, card };
}

export function profileForSave(value: Profile) {
  const result = profile.safeParse(value);
  if (!result.success) throw Error('Some fields are too long. Shorten your card and try again.');
  return result.data;
}

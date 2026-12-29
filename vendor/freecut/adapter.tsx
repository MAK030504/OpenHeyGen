import { createRoot } from 'react-dom/client';
import { toast } from 'sonner';
import { TooltipProvider } from '@/components/ui/tooltip';
import { GlobalTooltip } from '@/components/ui/global-tooltip';
import { Toaster } from '@/components/ui/sonner';
import { Editor } from '@/features/editor/components/editor';
import { useTimelineSettingsStore, useTimelineStore } from '@/features/editor/deps/timeline-store';
import { mediaLibraryService } from '@/features/media-library';
import { buildDroppedMediaTimelineItems } from '@/features/timeline/utils/dropped-media';
import { createProject, deleteProject, getAllProjects, getProject } from '@/infrastructure/storage/indexeddb/projects';
import { deleteThumbnailsByMediaId } from '@/infrastructure/storage/indexeddb/thumbnails';
import { CURRENT_SCHEMA_VERSION } from '@/domain/projects/migrations/types';
import type { Project, ProjectTimeline } from '@/types/project';
import { send, timelineError } from './bridge';
import './src/index.css';
import './theme.css';

type Permissions = { avatars: string[]; recordings: string[] };
type Cut = Project & { studio: { projectId: string; permissions: Permissions } };
type Seed = {
  name: string; width: number; height: number; duration: number;
  blob?: Blob; starts: number[]; permissions: Permissions;
};

const root = createRoot(document.getElementById('root')!);
const fps = 30;
const folder = async () => (await navigator.storage.getDirectory()).getDirectoryHandle('studio-cuts', { create: true });

async function list(projectId: string) {
  const cuts = (await getAllProjects() as Cut[])
    .filter(p => p.studio?.projectId === projectId)
    .sort((a, b) => b.updatedAt - a.updatedAt)
    .map(({ id, name, updatedAt, studio }) => ({ id, name, updatedAt, permissions: studio.permissions }));
  send('cuts', { cuts });
}

async function remove(id: string) {
  await mediaLibraryService.deleteAllMediaFromProject(id);
  await deleteThumbnailsByMediaId(id);
  try { await (await folder()).removeEntry(id, { recursive: true }); }
  catch (error) { if (!(error instanceof DOMException && error.name === 'NotFoundError')) throw error; }
  await deleteProject(id);
}

async function start(projectId: string, seed: Seed): Promise<Cut> {
  const id = crypto.randomUUID();
  const { name, width, height, blob, starts, permissions, duration } = seed;
  const now = Date.now();
  const cut: Cut = {
    id, name, description: '', createdAt: now, updatedAt: now, duration,
    schemaVersion: CURRENT_SCHEMA_VERSION, metadata: { width, height, fps },
    studio: { projectId, permissions },
  };
  if (!blob) {
    await createProject(cut);
    return cut;
  }

  // Store the master once. FreeCut opens its handle again on the next visit.
  // Each scene has independent trims and a linked sound clip on a second track.
  const directory = await (await folder()).getDirectoryHandle(id, { create: true });
  try {
    const handle = await directory.getFileHandle('Scenes.' + (blob.type.includes('mp4') ? 'mp4' : 'webm'), { create: true });
    const writer = await handle.createWritable();
    await blob.stream().pipeTo(writer);
    const media = await mediaLibraryService.importMediaWithHandle(handle, id);
    if (!media.duration || media.hasUnsupportedCodec) throw Error('This browser cannot read the scene recording. Try another video format.');
    const video = crypto.randomUUID(), audio = crypto.randomUUID();
    const tracks: ProjectTimeline['tracks'] = [
      { id: video, name: 'Scenes', kind: 'video', height: 72, locked: false, visible: true, muted: false, solo: false, order: 0 },
      { id: audio, name: 'Sound', kind: 'audio', height: 60, locked: false, visible: true, muted: false, solo: false, order: 1 },
    ];
    const items: ProjectTimeline['items'] = [];
    const markers: ProjectTimeline['markers'] = [];
    const sourceFps = media.fps || fps;
    const sourceDuration = Math.round(media.duration * sourceFps);
    starts.forEach((time, index) => {
      const from = Math.round(time * fps);
      const end = Math.round((starts[index + 1] ?? duration) * fps);
      const label = 'Scene ' + (index + 1);
      const durationInFrames = end - from;
      if (durationInFrames <= 0) throw Error(label + ' is shorter than one frame. Increase the scene duration.');
      const sourceStart = Math.round(from * sourceFps / fps);
      const sourceEnd = Math.min(sourceDuration, Math.round(end * sourceFps / fps));
      if (sourceEnd <= sourceStart) throw Error('The recording ended early. Keep Studio visible and record the scenes again.');
      const clips = buildDroppedMediaTimelineItems({
        media, mediaId: media.id, mediaType: 'video', label, timelineFps: fps, blobUrl: '',
        canvasWidth: width, canvasHeight: height, linkVideoAudio: !!media.audioCodec,
        placement: { primary: { from, durationInFrames, trackId: video }, linkedAudio: { from, durationInFrames, trackId: audio } },
      });
      for (const clip of clips) items.push({ ...clip, sourceStart, sourceEnd, sourceDuration });
      markers.push({ id: crypto.randomUUID(), frame: from, label, color: '#00c4ff' });
    });
    cut.timeline = { tracks, items, markers };
    await createProject(cut);
    return cut;
  } catch (error) {
    await remove(id);
    throw error;
  }
}

let active: string | undefined;
let working = false;
function show(cut: Cut) {
  active = cut.id;
  send('editing', { name: cut.name, permissions: cut.studio.permissions });
  root.render(<TooltipProvider><GlobalTooltip /><Toaster />
    <Editor projectId={cut.id} project={{ id: cut.id, name: cut.name, ...cut.metadata }}
      migration={{ storedSchemaVersion: cut.schemaVersion ?? 1, currentSchemaVersion: CURRENT_SCHEMA_VERSION,
        requiresUpgrade: (cut.schemaVersion ?? 1) < CURRENT_SCHEMA_VERSION }} />
  </TooltipProvider>);
}

async function dispatch(data: { type: string; projectId: string; id: string; seed: Seed }) {
  if (active || working || !data.projectId) return;
  working = true;
  try {
    if (data.type === 'timeline:list') return await list(data.projectId);
    if (data.type === 'timeline:new') return show(await start(data.projectId, data.seed));
    if (data.type !== 'timeline:open' && data.type !== 'timeline:remove') return;
    const cut = await getProject(data.id) as Cut | undefined;
    if (cut?.studio?.projectId !== data.projectId) throw Error('This cut is no longer in this browser. Reopen Timeline to refresh the list.');
    if (data.type === 'timeline:remove') {
      await remove(cut.id);
      return await list(data.projectId);
    }
    show(cut);
  } finally { working = false; }
}

addEventListener('message', event => {
  if (event.origin !== location.origin || event.source !== parent || !event.data?.type) return;
  if (event.data.type === 'timeline:saved') toast.success('Movie saved in Videos');
  else if (event.data.type === 'timeline:failed') toast.error(event.data.message);
  else void dispatch(event.data).catch(timelineError);
});
addEventListener('beforeunload', event => {
  if (active && useTimelineStore.getState().isDirty) event.preventDefault();
});
addEventListener('studio-close', () => {
  // A dirty exit here means the editor's own discard dialog was confirmed.
  // A clean exit should also retain a changed playhead, zoom or scroll offset.
  const state = useTimelineStore.getState();
  if (!active || state.isDirty || useTimelineSettingsStore.getState().isTimelineLoading) return send('close');
  void state.saveTimeline(active).then(() => send('close'), () => toast.error('Could not save your position. Free some browser storage and try again.'));
});
send('ready');

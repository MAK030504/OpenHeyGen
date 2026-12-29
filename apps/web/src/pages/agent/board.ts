import type { Aspect, Project, VoiceChoice } from '@openheygen/contracts';
import { estimateSpeechSeconds, hasConsent, type StudioStore } from '@openheygen/studio-core';
import type { Attachment } from '../common/attachments.tsx';
import { readable } from '../brand/styles.ts';
import { titleFrom } from '../common/script-text.ts';
import { panel } from '../common/storyboard.ts';
import { exampleRows, openStoryboard, showcase, type StoryRow } from '../landing/showcase.ts';
import { LENGTHS, STYLES, type Brief, type PlanRequest } from './brief.ts';
import { priorTakes } from './revision.ts';
import { applyStyle, type Style } from './style.ts';

export type Row = StoryRow & { attachmentId?: string; visual?: string; generated?: boolean };
export interface Storyboard {
  version: 1;
  text: string; title: string; instructions: string; avatarId: string | null; voice: VoiceChoice | null; kitId: string | null;
  aspect: Aspect | null; choices: Omit<PlanRequest, 'text'>; localOnly: boolean;
  silentSeconds?: number;
  chat: boolean; messages: string[]; look: Style; film: boolean;
  rows: Row[]; files: Attachment[]; placed: true;
}

/** Pin each picture to a scene once. A move, split or deletion must not reapply
 * the original file order when the user finally opens the Studio copy. */
export function placePictures(rows: Row[], files: Attachment[]): Row[] {
  const placed = new Set(rows.map(row => row.attachmentId));
  const waiting = files.filter(file => 'picture' in file).filter(file => !placed.has(file.id));
  const result = rows.slice();
  let index = 0;
  for (const file of waiting) {
    while (result[index]?.picture) index++;
    result[index] = { ...(result[index] ?? panel()), picture: file.picture, generated: false, example: undefined, attachmentId: file.id };
    index++;
  }
  if (result.length > 1000) throw Error('Keep this storyboard under 1,001 scenes. Split longer scripts or remove pictures.');
  return result;
}

export function withFiles(board: Storyboard, files: Attachment[]): Storyboard {
  if (!board.rows.length) return { ...board, files };
  const previous = new Set(board.files.map(file => file.id));
  const kept = new Set(files.map(file => file.id));
  const rows = board.rows.map(row => row.attachmentId && !kept.has(row.attachmentId)
    ? { ...row, picture: undefined, attachmentId: undefined } : row);
  return { ...board, files, rows: placePictures(rows, files.filter(file => !previous.has(file.id))) };
}

export function fromBrief(brief?: Brief | null): Storyboard {
  const sample = showcase(brief?.showcase);
  const files = brief?.files ?? [];
  const scripts = brief?.scripts;
  return {
    version: 1, placed: true, text: brief?.text ?? '', instructions: '',
    title: sample?.label ?? (scripts ? titleFrom(scripts[0] || files[0]?.name || '') : ''),
    silentSeconds: brief?.silentSeconds,
    avatarId: brief?.avatarId ?? null, voice: brief?.voice ?? null, kitId: brief?.brandKitId ?? null,
    aspect: brief?.aspect ?? sample?.aspect ?? null, choices: { style: 'explainer', seconds: brief?.seconds ?? 60 },
    localOnly: brief?.localOnly ?? false, chat: false, messages: [], look: { clip: brief?.reference }, film: false,
    rows: sample ? placePictures(exampleRows(sample), files) : scripts ? placePictures(scripts.map(panel), files) : [], files,
  };
}

const text = (value: unknown): value is string => typeof value === 'string';
const nullable = (value: unknown) => value === null || text(value);
export function checkedBoard(input: unknown): Storyboard {
  const b = input as Storyboard;
  if (b?.version !== 1 || !text(b.text) || !text(b.title) || !text(b.instructions) || !nullable(b.avatarId) || !nullable(b.kitId)
    || ![null, '16:9', '9:16', '1:1'].includes(b.aspect)
    || ![b.chat, b.localOnly, b.film].every(v => typeof v === 'boolean')
    || (b.silentSeconds !== undefined && ![0, ...LENGTHS].includes(b.silentSeconds))
    || !Number.isFinite(b.choices?.seconds) || b.choices.seconds <= 0 || !STYLES.some(s => s.id === b.choices.style)
    || !b.look || typeof b.look !== 'object' || (b.look.intro !== undefined && !text(b.look.intro))
    || (b.look.captions !== undefined && !text(b.look.captions))
    || (b.look.clip && (!/^#[a-f0-9]{6}$/i.test(b.look.clip.color) || !Number.isFinite(b.look.clip.seconds)
      || !['16:9', '9:16', '1:1'].includes(b.look.clip.aspect) || typeof b.look.clip.moving !== 'boolean'))
    || (b.voice !== null && !(text(b.voice?.providerId) && text(b.voice.voiceId) && text(b.voice.name) && Number.isFinite(b.voice.speed) && Number.isFinite(b.voice.volume)))
    || !Array.isArray(b.messages) || !b.messages.every(text)
    || !Array.isArray(b.rows) || b.rows.length > 1000 || !b.rows.every(r => text(r?.id) && r.id && text(r.text)
      && (r.heading === undefined || text(r.heading)) && (r.attachmentId === undefined || text(r.attachmentId))
      && (r.visual === undefined || text(r.visual)) && (r.generated === undefined || typeof r.generated === 'boolean')
      && (!r.picture || r.picture instanceof Blob) && (!r.example || !!showcase(r.example)))
    || new Set(b.rows.map(r => r.id)).size !== b.rows.length
    || !Array.isArray(b.files) || !b.files.every(f => text(f?.id) && text(f.name) &&
      ('picture' in f ? f.picture instanceof Blob : Array.isArray(f.scripts) && f.scripts.every(text)))) {
    throw Error('That draft cannot be opened by this version. Choose another draft.');
  }
  if (b.placed === true) return b;
  // In earlier drafts the picture at each tray position was a fallback.
  // An illustration in that scene already took precedence.
  const used = b.files.filter(f => 'picture' in f).filter((_, i) => !b.rows[i]?.picture);
  return { ...b, placed: true, rows: b.rows.length ? placePictures(b.rows, used) : [] };
}

export function sceneSeconds(row: Row, voice?: VoiceChoice | null) {
  return Math.min(3600, Math.ceil(Math.max(2, estimateSpeechSeconds(row.text, voice?.speed))));
}

/** Give every silent scene one second, then share the remaining time by script length.
 * Round boundaries so the displayed times and Studio timeline agree after any edit. */
export function sceneLengths(board: Storyboard, voice?: VoiceChoice | null) {
  const lengths = board.rows.map(row => sceneSeconds(row, voice));
  if (!board.silentSeconds || voice || board.avatarId) return lengths;
  const total = lengths.reduce((sum, weight) => sum + weight, 0);
  const spare = Math.max(0, board.silentSeconds - lengths.length) * 10;
  let used = 0;
  let previous = 0;
  return lengths.map(weight => {
    used += weight;
    const end = Math.round(spare * used / total);
    const length = (10 + end - previous) / 10;
    previous = end;
    return length;
  });
}

export async function openBoard(store: StudioStore, board: Storyboard, signal: AbortSignal,
  preview?: (store: StudioStore, project: Project) => Promise<void>) {
  const { rows, avatarId, kitId, aspect, look, film } = checkedBoard(board);
  if (!rows.length) throw Error('Draft scenes first.');
  const avatar = avatarId ? await store.avatars.get(avatarId) : null;
  if (avatarId && (!avatar || !hasConsent(avatar))) throw Error('Choose a presenter with current permission or clear the unavailable presenter.');
  const kit = kitId ? await store.brandKits.get(kitId) : null;
  if (kitId && !kit) throw Error('The saved brand is missing. Choose another brand or clear it.');
  const voice = board.voice ?? avatar?.voice ?? null;
  signal.throwIfAborted();
  for (const [index, row] of rows.entries()) {
    if (row.text.trim()) continue;
    if (avatarId || voice) throw Error('Add words to scene ' + (index + 1) + ' to use a presenter or voice, or clear both.');
    if (!row.picture && !row.example && !row.heading?.trim()) throw Error('Add words or a picture to scene ' + (index + 1) + ', or remove it.');
  }
  const takes = await priorTakes(store, rows, avatarId, voice, signal);
  const lengths = sceneLengths(board, voice);
  signal.throwIfAborted();
  await openStoryboard(store, {
    title: board.title.trim() || titleFrom(rows[0]?.text || rows[0]?.heading || board.files[0]?.name || ''),
    aspect: aspect ?? '16:9', avatarId, voice, brandKitId: kitId,
  }, rows, [], signal, project => {
    project.scenes.forEach((scene, index) => {
      const entry = rows[index]!;
      scene.id = entry.id;
      scene.take = takes.get(entry.id) ?? null;
      if (!avatarId && !voice) scene.silentDurationSec = lengths[index]!;
      const color = kit?.colors[0];
      if (color) {
        if (scene.background.kind === 'color') scene.background.color = color;
        for (const item of scene.elements) if (item.type === 'text') {
          item.background = color;
          item.color = kit?.colors[1] ?? readable(color);
        }
      }
      if (kit?.logoAssetId) scene.elements.push({
        type: 'image', name: 'Brand logo', id: crypto.randomUUID(), assetId: kit.logoAssetId,
        x: .86, y: .012, w: .12, h: .085, from: 0, to: 1,
      });
    });
    applyStyle(project, look, film);
    // Keep the opening title and the first scene's heading readable in turn.
    if (look.intro && rows[0]?.heading?.trim()) {
      const heading = project.scenes[0]?.elements.find(e => e.name === 'Scene title');
      if (heading) { heading.from = look.intro === 'Slow reveal' ? 0.8 : 0.55; heading.to = 1; }
    }
  }, preview);
}

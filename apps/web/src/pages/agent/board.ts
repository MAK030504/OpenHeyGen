import type { Aspect, VoiceChoice } from '@openheygen/contracts';
import { estimateSpeechSeconds, type StudioStore } from '@openheygen/studio-core';
import type { Attachment } from '../common/attachments.tsx';
import { titleFrom } from '../common/script-text.ts';
import { panel } from '../common/storyboard.ts';
import { exampleRows, openStoryboard, showcase, type StoryRow } from '../landing/showcase.ts';
import { STYLES, type Brief, type PlanRequest } from './brief.ts';
import { priorTakes } from './revision.ts';
import { applyStyle, type Style } from './style.ts';

export type Row = StoryRow & { attachmentId?: string };
export interface Storyboard {
  version: 1;
  text: string; title: string; instructions: string; avatarId: string | null; voice: VoiceChoice | null; kitId: string | null;
  aspect: Aspect | null; choices: Omit<PlanRequest, 'text'>; localOnly: boolean;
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
    result[index] = { ...result[index] ?? panel(), picture: file.picture, example: undefined, attachmentId: file.id };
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
  return {
    version: 1, placed: true, text: brief?.text ?? '', title: sample?.label ?? '', instructions: '',
    avatarId: brief?.avatarId ?? null, voice: brief?.voice ?? null, kitId: brief?.brandKitId ?? null,
    aspect: brief?.aspect ?? sample?.aspect ?? null, choices: { style: 'explainer', seconds: brief?.seconds ?? 60 },
    localOnly: brief?.localOnly ?? false, chat: false, messages: [], look: { clip: brief?.reference }, film: false,
    rows: sample ? placePictures(exampleRows(sample), files) : [], files,
  };
}

const text = (value: unknown): value is string => typeof value === 'string';
const nullable = (value: unknown) => value === null || text(value);
export function checkedBoard(input: unknown): Storyboard {
  const b = input as Storyboard;
  if (b?.version !== 1 || !text(b.text) || !text(b.title) || !text(b.instructions) || !nullable(b.avatarId) || !nullable(b.kitId)
    || ![null, '16:9', '9:16', '1:1'].includes(b.aspect)
    || ![b.chat, b.localOnly, b.film].every(v => typeof v === 'boolean')
    || !Number.isFinite(b.choices?.seconds) || !STYLES.some(s => s.id === b.choices.style)
    || !b.look || typeof b.look !== 'object' || (b.look.clip && (!/^#[a-f0-9]{6}$/i.test(b.look.clip.color) || !Number.isFinite(b.look.clip.seconds)))
    || (b.voice !== null && !(text(b.voice?.providerId) && text(b.voice.voiceId) && text(b.voice.name) && Number.isFinite(b.voice.speed) && Number.isFinite(b.voice.volume)))
    || !Array.isArray(b.messages) || !b.messages.every(text)
    || !Array.isArray(b.rows) || b.rows.length > 1000 || !b.rows.every(r => text(r?.id) && r.id && text(r.text)
      && (r.heading === undefined || text(r.heading)) && (r.attachmentId === undefined || text(r.attachmentId))
      && (!r.picture || r.picture instanceof Blob) && (!r.example || !!showcase(r.example)))
    || new Set(b.rows.map(r => r.id)).size !== b.rows.length
    || !Array.isArray(b.files) || !b.files.every(f => text(f?.id) && text(f.name) &&
      ('picture' in f ? f.picture instanceof Blob : Array.isArray(f.scripts) && f.scripts.every(text)))) {
    throw Error('That draft cannot be opened by this version. Choose another draft.');
  }
  // Earlier saved copies held pictures only in the attachment tray.
  return b.placed || !b.rows.length ? b : { ...b, placed: true, rows: placePictures(b.rows, b.files) };
}

export function sceneSeconds(row: Row, voice?: VoiceChoice | null) {
  return Math.min(3600, Math.ceil(Math.max(2, estimateSpeechSeconds(row.text, voice?.speed))));
}

export async function openBoard(store: StudioStore, board: Storyboard, signal: AbortSignal) {
  const { rows, avatarId, voice, kitId, aspect, look, film } = checkedBoard(board);
  if (!rows.length) throw Error('Draft scenes first.');
  for (const [index, row] of rows.entries()) {
    if (row.text.trim()) continue;
    if (avatarId || voice) throw Error('Add words to scene ' + (index + 1) + ' to use a presenter or voice, or clear both.');
    if (!row.picture && !row.example && !row.heading?.trim()) throw Error('Add words or a picture to scene ' + (index + 1) + ', or remove it.');
  }
  const takes = await priorTakes(store, rows, avatarId, voice, signal);
  signal.throwIfAborted();
  await openStoryboard(store, {
    title: board.title.trim() || titleFrom(rows[0]?.text || rows[0]?.heading || board.files[0]?.name || ''),
    aspect: aspect ?? '16:9', avatarId, voice, brandKitId: kitId,
  }, rows, [], signal, project => {
    project.scenes.forEach((scene, index) => {
      const entry = rows[index]!;
      scene.id = entry.id;
      scene.take = takes.get(entry.id) ?? null;
      if (!avatarId && !voice) scene.silentDurationSec = sceneSeconds(entry);
    });
    applyStyle(project, look, film);
  });
}

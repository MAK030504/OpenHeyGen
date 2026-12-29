/** Collects what this browser holds, except keys, settings and unfinished paid jobs. */
import type { BrandFont, FontRole } from '@openheygen/contracts';
import type { StudioStore } from '@openheygen/studio-core';
import { termStore } from '../../glossary/terms.ts';
import { folderStore } from '../../projects/folders.ts';
import { withoutMissing } from '../../projects/project-file.ts';
import { collections } from '../../videos/collections.tsx';
import { loadLiked } from '../../voices/tags.ts';
import { pack } from './format.ts';

export const BACKUP_FORMAT = 'openheygen-backup';
export const BACKUP_VERSION = 1;

export async function createBackup(store: StudioStore): Promise<Blob> {
  const files: Blob[] = [];
  const keep = (blob: Blob) => { files.push(blob); return { size: blob.size, type: blob.type }; };

  const stored = await store.assets.list();
  const assets = stored.map(({ blob, consent: _consent, ...asset }) => ({ ...asset, ...keep(blob) }));
  const have = new Set(stored.map((a) => a.id));
  const avatars = (await store.avatars.list()).filter((a) => have.has(a.photoAssetId));
  const people = new Set(avatars.map((a) => a.id));

  const projects = (await store.projects.list()).map((project) => ({
    project: withoutMissing(project, (id) => have.has(id), people),
    folderId: project.folderId ?? null, brandKitId: project.brandKitId ?? null, trashedAt: project.trashedAt ?? null,
  }));
  const brandKits = (await store.brandKits.list()).map((kit) => {
    const fonts: Partial<Record<FontRole, Omit<BrandFont, 'file'> & { size?: number; type?: string }>> = {};
    for (const [role, font] of Object.entries(kit.fonts ?? {}) as [FontRole, BrandFont][]) {
      const { file, ...rest } = font;
      fonts[role] = file ? { ...rest, ...keep(file) } : rest;
    }
    return { ...kit, fonts };
  });

  const manifest = {
    format: BACKUP_FORMAT, version: BACKUP_VERSION, createdAt: Date.now(),
    assets, avatars, projects, brandKits,
    exports: await store.exports.list(),
    storyboards: await store.storyboards.list(),
    lists: { folders: folderStore.get(), terms: termStore.get(), collections: collections.get(), liked: loadLiked() },
  };
  return pack(manifest, files);
}

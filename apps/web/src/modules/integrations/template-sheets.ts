import type { Project } from '@openheygen/contracts';
import { sceneDuration, type StudioStore } from '@openheygen/studio-core';
import { draftProject } from '../../pages/common/projects.ts';
import { templates } from '../../pages/templates-data.ts';
import { projectFromTemplate } from '../../pages/templates/build.ts';
import { blank, fieldErrors, fields, fill, makeCopy, revision, validateTemplate } from '../../pages/templates/variables.ts';
import type { Sheet } from './spreadsheet.ts';

export type ImportRow = {
  title: string;
  scripts: string[];
  template?: Project;
  values?: Record<string, string>;
};
export type Columns = Record<string, number>;
const layouts = templates.map(item => ({
  name: item.name, id: item.id, project: projectFromTemplate(item),
}));

export function availableLayouts(projects: Project[]) {
  return [...layouts, ...projects.filter(p => p.template && !p.trashedAt).map(project => ({
    name: project.title + ' · version ' + revision(project), id: project.id, project,
  }))];
}

/** Reuse the template editor's typed fields for both narration and visible layers.
 * Keep one template in memory. Copies are made only for preview, save or render. */
export function mapLayout(sheet: Sheet, template: Project, columns: Columns) {
  const rows: ImportRow[] = [];
  const errors: string[] = [];
  const slots = fields(template).map(field => ({
    ...field, column: columns[field.key] ??
      sheet.headers.findIndex(header => header.toLowerCase() === field.label.toLowerCase()),
  }));
  if (!slots.length) errors.push('This template has no named fields. Choose another template or add fields in Studio.');
  else if (slots.some(slot => slot.column < 0)) errors.push('Choose a spreadsheet column for every template field.');
  if (errors.length) return { rows, slots, errors };
  for (const [index, cells] of sheet.data.entries()) {
    const values = Object.fromEntries(slots.map(field => [field.key, cells[field.column]?.trim() ?? '']));
    const inputs = { ...blank, values };
    const invalid = fieldErrors(slots, inputs);
    if (invalid.length) {
      errors.push('Row ' + (index + 2) + ' · Check ' + invalid.map(f => f.label + ' (' + f.kind + ')').join(', '));
      continue;
    }
    const title = cells[sheet.title]?.trim() || template.title + ' ' + (index + 1);
    const scripts = fill(template, inputs).scenes.map(scene => scene.script);
    rows.push({ title, scripts, template, values });
  }
  return { rows, slots, errors };
}

export function makeDraft(row: ImportRow) {
  const project = row.template
    ? makeCopy(row.template, { ...blank, values: row.values! })
    : draftProject(row);
  project.title = row.title;
  for (const scene of project.scenes) {
    if (!scene.voice && !scene.avatarId && !scene.audioAssetId && !scene.silentDurationSec)
      scene.silentDurationSec = Math.min(3600, Math.ceil(sceneDuration(scene)));
  }
  return project;
}

export async function checkedDraft(store: StudioStore, row: ImportRow, signal: AbortSignal) {
  signal.throwIfAborted();
  const project = makeDraft(row);
  if (row.template) await validateTemplate(store, project);
  signal.throwIfAborted();
  return project;
}

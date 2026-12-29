import type { Project } from '@openheygen/contracts';
import type { StudioStore } from '@openheygen/studio-core';

/** Apply the decision to the latest stored draft. Custom stores without transactions use Web Locks. */
export async function changeProject(store: StudioStore, id: string, edit: (current: Project | undefined) => Project | null | undefined) {
  if (store.changeProject) return store.changeProject(id, edit);
  const change = async () => {
    const next = edit(await store.projects.get(id));
    if (next === null) await store.projects.remove(id);
    else if (next) {
      if (next.id !== id) throw new Error('Cannot replace another project while saving.');
      await store.projects.put(next);
    }
  };
  if (typeof navigator !== 'undefined' && navigator.locks) await navigator.locks.request(`ov.project.${id}`, change);
  else await change();
}

export const nextRevision = (last: number, now = Date.now()) => Math.max(now, last + 1);

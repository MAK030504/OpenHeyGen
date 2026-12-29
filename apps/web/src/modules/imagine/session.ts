import { useEffect, useState } from 'react';
import { del, get, set, update } from 'idb-keyval';
import type { JobLog } from '@openheygen/contracts';
import type { ImagineModel } from '@openheygen/providers';
import { probeMedia } from '@openheygen/studio-core';

export type Input = Record<string, unknown>;
export type Draft = { input: Input; draftLength: string };
export type Pending = { model: string; ticket?: string; started: number };
export type Output = { job: string; assets: string[] };
export const draftKey = (id: string) => 'model-studio.draft.' + id;
export const resultKey = (id: string) => 'model-studio.results.' + id;
export const lastModel = 'model-studio.last';
const pendingKey = 'model-studio.pending';

export const pendingJob = () => get<Pending>(pendingKey);
export async function forgetJob(old: Pending) {
  await update<Pending | undefined>(pendingKey, value => value?.started === old.started ? undefined : value);
}
export const removeDraft = (model: string) => del(draftKey(model));
export async function saveDraft(model: string, draft: Draft) {
  await set(draftKey(model), draft);
  localStorage.setItem(lastModel, model);
}

// Reserve the slot before a paid request. Two open tabs cannot submit the same draft together.
export function jobLog(model: string, pending: Pending | undefined, changed: (p?: Pending) => void): JobLog {
  const started = pending?.started ?? Date.now();
  const entry = { model, started };
  return {
    resume: pending?.ticket,
    async sending() {
      await update<Pending>(pendingKey, prior => {
        if (prior) throw Error('A request is already in progress. Reopen Model studio to collect it.');
        return entry;
      });
      changed(entry);
    },
    async accepted(ticket) {
      const accepted = { ...entry, ticket };
      changed(accepted);
      await update<Pending | undefined>(pendingKey, value => value?.started === started ? accepted : value);
    },
    async over() {
      await forgetJob(entry);
      changed();
    },
  };
}

type Measurement = { field?: unknown; seconds?: number; error?: string; manual?: { min?: number; max?: number } };
export function useLength(model: ImagineModel, draft: Draft): Measurement {
  const source = model.inputs.find(f => f.measure);
  const field = source && draft.input[source.name];
  const manual = source?.measure?.kind === 'draft_duration_seconds';
  const [value, report] = useState<Measurement>();
  useEffect(() => {
    if (!field || manual) return;
    let active = true;
    const files = Array.isArray(field) ? field : [field];
    void Promise.all(files.map(async file => {
      if (!(file instanceof Blob)) throw Error();
      const { durationSec } = await probeMedia(file.type.startsWith('audio/') ? 'audio' : 'video', file);
      if (!durationSec) throw Error();
      return durationSec;
    })).then(times => {
      if (active) report({ field, seconds: times.reduce((total, seconds) => total + seconds, 0) });
    }).catch(() => {
      if (active) report({ field, error: 'The length could not be read. Choose a playable local recording or video.' });
    });
    return () => { active = false; };
  }, [field, manual]);
  if (manual) return { manual: source!.measure, seconds: draft.draftLength ? Number(draft.draftLength) : undefined };
  if (!field) return {};
  return value?.field === field ? value : { error: 'Reading the length of your media…' };
}

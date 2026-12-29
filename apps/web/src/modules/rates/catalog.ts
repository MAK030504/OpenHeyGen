import {
  catalogueWithRates, loadImagineModels, officialPricingUrl, officialProvider, rates, savedImagineModels,
  type ImagineModel, type PublicRate, type PublicRateModel,
} from '@openheygen/providers';
import { useEffect, useState } from 'react';
import type { Model, Offer } from './compare.ts';

type CatalogModel = PublicRateModel | (typeof rates.models)[number];
const current = (quote: PublicRate, today: string) => !quote.expires || quote.expires >= today;

function durations(model: CatalogModel) {
  const output = model.inputs.find(field => field.name === 'duration');
  if (output?.values) return output.values.map(Number).sort((a, b) => a - b);
  const limits = output ?? model.inputs.find(field => field.required && field.measure)?.measure;
  if (limits?.min == null || limits.max == null) return;
  return { min: limits.min, max: limits.max };
}

function videoMode(model: CatalogModel) {
  if (model.kind !== 'video') return;
  const has = (name: string) => model.inputs.some(field => field.name === name);
  if (has('draft_id')) return 'From draft';
  if (has('reference_image_urls')) return 'From references';
  return has('image_url') ? 'Image to video' : 'Text to video';
}

function present(model: CatalogModel, today: string): Model {
  const offers: Offer[] = [];
  const lengths = durations(model);
  const mode = videoMode(model);
  for (const rate of model.providers as PublicRate[]) {
    if (!current(rate, today)) continue;
    const { unit } = rate;
    if (unit !== 'second' && unit !== 'video' && unit !== 'edit' && unit !== 'image') continue;
    const official = rate.provider === officialProvider;
    const resolution = rate.resolution.replace(/P$/, 'p').replace(/k$/, 'K');
    const condition = [mode, resolution, rate.mode].filter(Boolean).join(' · ') || 'Model default';
    offers.push({
      provider: rate.provider, official, condition, resolution, unit, usd: rate.usd,
      read: rate.date, url: official ? officialPricingUrl : rate.link ?? rate.source, source: rate.source,
      approximate: rate.approximate, note: rate.note,
      lengths: official && unit === 'second' ? lengths : undefined,
    });
  }
  return {
    id: model.id,
    kind: model.kind,
    name: model.name ?? model.id,
    maker: model.maker ?? '',
    since: model.since?.slice(0, 10),
    offers,
  };
}

/** The same formulas, comparison terms and dated backup as the weekly price refresh. */
function catalog(data: ImagineModel[]) {
  const today = new Date().toISOString().slice(0, 10);
  const competitors = rates.models.flatMap(m => m.providers as PublicRate[])
    .filter(rate => rate.provider !== officialProvider && current(rate, today));
  let source: CatalogModel[], date: string, live: boolean;
  try {
    if (!data[0]) throw Error('The public catalogue was empty.');
    source = catalogueWithRates(data, competitors);
    date = data[0].readAt;
    live = data[0].live;
  } catch {
    // A changed price formula must never be guessed or mixed with earlier prices.
    source = rates.models;
    date = rates.date;
    live = false;
  }
  const models = source.filter(m => !m.deprecated_at || Date.parse(m.deprecated_at) > Date.now()).map(m => present(m, today));
  return { models, date, live };
}

export function useCatalog() {
  const [{ models, date, live }, update] = useState(() => catalog(savedImagineModels()));
  const [loading, check] = useState(true);
  useEffect(() => {
    const controller = new AbortController();
    const signal = controller.signal;
    void loadImagineModels({ credentials: {}, signal }).then(data => {
      if (!signal.aborted) update(catalog(data));
    }).catch(() => {
      if (!signal.aborted) update(previous => ({ ...previous, live: false }));
    }).finally(() => { if (!signal.aborted) check(false); });
    return () => controller.abort();
  }, []);
  const status = loading ? `Checking ${officialProvider} prices. Showing rates from ${date}.`
    : live ? `Live ${officialProvider} rates · ${date}`
    : `Couldn’t refresh ${officialProvider} prices. Showing the saved rates from ${date}.`;
  return { models, status };
}

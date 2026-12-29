/** Public catalogue only. The launcher owns the SDK, account credentials and paid calls. */
import type { Estimate, RunContext } from '@openheygen/contracts';
import { fetchCatalog, quote, usd, withRates, type PublicCatalog, type PublicRate, type PublicRateModel } from '../imagineart-rates.mjs';
import bundled from '../rates.json' with { type: 'json' };

export const officialProvider = 'ImagineArt';
export const officialPricingUrl = 'https://platform.imagine.art/pricing';
const cacheKey = 'openheygen.imagineart.catalogue.v1';

type Input = Record<string, unknown>;
type Factor = { default?: string | number | boolean; values?: Record<string, number> };
type Cost = { base: number; formula?: string; factors?: Record<string, Factor> };

export interface ImagineField {
  name: string;
  kind: string;
  required?: boolean;
  values?: string[];
  min?: number;
  max?: number;
  min_length?: number;
  max_length?: number;
  min_items?: number;
  max_items?: number;
  default?: string | number | boolean;
  media?: 'image' | 'video' | 'audio';
  multiple?: boolean;
  measure?: { kind: string; min?: number; max?: number };
  from?: { models: string[]; input: Input };
}

export interface ImagineModel {
  id: string;
  name?: string;
  maker?: string;
  description?: string;
  type: 'image' | 'video';
  kind: 'image' | 'edit' | 'video' | 'avatar' | 'enhance' | 'upscale';
  inputs: ImagineField[];
  supports_elements?: boolean;
  since?: string;
  replaced_by?: string;
  deprecated_at?: string;
  cost?: Cost;
  usdPerCredit: number;
  readAt: string;
  live: boolean;
}

const record = (value: unknown): value is Input => !!value && typeof value === 'object' && !Array.isArray(value);
const number = (value: unknown): value is number => typeof value === 'number' && Number.isFinite(value);
const text = (value: unknown) => typeof value === 'string' && value ? value : undefined;
const within = (n: number, min?: number, max?: number) => (min == null || n >= min) && (max == null || n <= max);

function field(raw: unknown, cost?: Cost): ImagineField {
  if (!record(raw) || typeof raw.name !== 'string' || !/^[a-z]\w*$/i.test(raw.name) || Object.hasOwn(Object.prototype, raw.name)
      || typeof raw.kind !== 'string' || (raw.required != null && typeof raw.required !== 'boolean'))
    throw Error('Invalid model input.');
  const f: ImagineField = { name: raw.name, kind: raw.kind, required: raw.required === true };
  for (const key of ['min', 'max', 'min_items', 'max_items', 'min_length', 'max_length'] as const) {
    const limit = raw[key];
    if (limit == null) continue;
    if (!number(limit)) throw Error('Invalid input limit.');
    f[key] = limit;
  }
  if (f.kind === 'enum') {
    if (!Array.isArray(raw.values) || !raw.values.length || !raw.values.every(v => typeof v === 'string'))
      throw Error('Missing choices for a model input.');
    f.values = raw.values;
  }
  if (f.kind === 'url' || f.kind === 'url_list') {
    f.multiple = f.kind === 'url_list';
    f.media = f.name.includes('audio') ? 'audio' : f.name.includes('video') ? 'video' : 'image';
  }
  if (record(raw.measure) && typeof raw.measure.kind === 'string') {
    f.measure = { kind: raw.measure.kind };
    if (number(raw.measure.min)) f.measure.min = raw.measure.min;
    if (number(raw.measure.max)) f.measure.max = raw.measure.max;
  }
  if (record(raw.from) && Array.isArray(raw.from.models) && raw.from.models.every(m => typeof m === 'string') && record(raw.from.input))
    f.from = { models: raw.from.models, input: raw.from.input };

  // Defaults for priced inputs come from /cost. A reference list's 0 is a
  // duration multiplier for absent videos, never a file input value.
  const value = raw.default ?? cost?.factors?.[f.name]?.default;
  if (value != null) {
    if (f.kind === 'enum') f.default = f.values?.find(v => v === String(value));
    if (f.kind === 'int' && Number.isInteger(value) && within(Number(value), f.min, f.max)) f.default = Number(value);
    if (f.kind === 'bool' && typeof value === 'boolean') f.default = value;
    if (f.kind === 'string' && typeof value === 'string') f.default = value;
  }
  return f;
}

function catalogue(data: unknown, live: boolean): ImagineModel[] {
  if (!record(data) || !Array.isArray(data.models) || !data.models.length || !record(data.costs)
      || !number(data.usdPerCredit) || data.usdPerCredit <= 0
      || typeof data.date !== 'string' || !/^\d{4}-\d\d-\d\d$/.test(data.date))
    throw Error('Missing model or price data.');
  const { costs: prices, date: readAt, usdPerCredit } = data;
  const seen = new Set<string>();
  return data.models.map((m: unknown): ImagineModel => {
    if (!record(m) || typeof m.id !== 'string' || !m.id || seen.has(m.id)
        || (m.type !== 'image' && m.type !== 'video') || !Array.isArray(m.inputs)
        || !['image', 'edit', 'video', 'avatar', 'enhance', 'upscale'].includes(String(m.kind)))
      throw Error('Incomplete model catalogue.');
    seen.add(m.id);
    const group = prices[m.type + '/generate'];
    const rate = record(group) ? group[m.id] : null;
    let cost: Cost | undefined;
    if (rate != null || !m.deprecated_at) {
      if (!record(rate) || !number(rate.base) || rate.base < 0) throw Error('Incomplete model prices.');
      cost = { base: rate.base };
      if (rate.formula != null) {
        if (typeof rate.formula !== 'string' || !record(rate.factors)) throw Error('Invalid price formula.');
        cost.formula = rate.formula;
        cost.factors = rate.factors as Record<string, Factor>;
      } else if (rate.factors != null) throw Error('Missing price formula.');
    }
    const inputs = m.inputs.map(raw => field(raw, cost));
    return {
      id: m.id, name: text(m.name), maker: text(m.maker), description: text(m.description),
      type: m.type, kind: m.kind as ImagineModel['kind'], inputs, supports_elements: m.supports_elements === true,
      since: text(m.since) ?? text(m.created_at), replaced_by: text(m.replaced_by), deprecated_at: text(m.deprecated_at),
      cost, usdPerCredit, readAt, live,
    };
  });
}

let latest: ImagineModel[] | undefined;

/** Use the newest complete snapshot even before the live catalogue arrives. */
export function savedImagineModels(): ImagineModel[] {
  if (latest) return latest;
  try {
    const saved = JSON.parse(localStorage.getItem(cacheKey) ?? 'null');
    if (saved?.date >= bundled.date) latest = catalogue(saved, false);
  } catch { /* Private browsing, storage disabled or a damaged snapshot. */ }
  return latest ??= catalogue(bundled, false);
}

/** These are public GETs. Never forward credentials or launcher headers. */
export async function loadImagineModels({ signal, fetch = globalThis.fetch }: RunContext): Promise<ImagineModel[]> {
  try {
    const data = await fetchCatalog((url, init) => fetch(url, {
      ...init, cache: 'no-store', referrerPolicy: 'no-referrer',
      signal: init?.signal ? AbortSignal.any([signal, init.signal]) : signal,
    }));
    signal.throwIfAborted();
    latest = catalogue(data, true);
    try { localStorage.setItem(cacheKey, JSON.stringify(data)); } catch { /* Memory still holds this refresh. */ }
    return latest;
  } catch (error) {
    if (signal.aborted) throw error;
    const saved = savedImagineModels();
    if (saved[0]?.live) latest = saved.map(m => ({ ...m, live: false }));
    return latest ?? saved;
  }
}

/** Reuse the shared rate logic for both the form quote and provider comparisons. */
function pricesFor(models: ImagineModel[]): PublicCatalog {
  const first = models[0];
  if (!first) throw Error('Refresh the model list before comparing rates.');
  const costs: PublicCatalog['costs'] = {};
  for (const model of models) {
    const rates = costs[model.type + '/generate'] ??= Object.create(null);
    rates[model.id] = model.cost;
  }
  return { models, costs, usdPerCredit: first.usdPerCredit, date: first.readAt };
}

export function catalogueWithRates(models: ImagineModel[], competitors: PublicRate[]): PublicRateModel[] {
  return withRates(pricesFor(models), competitors).models;
}

function durationIssue(field: ImagineField, seconds?: number) {
  const limit = field.measure;
  if (!limit || seconds == null) return;
  if (!number(seconds) || seconds <= 0) return 'Choose media with a known length.';
  if (field.kind === 'draft' && !Number.isInteger(seconds)) return 'Enter the draft length in whole seconds.';
  if (limit.min != null && seconds < limit.min) return 'Use at least ' + limit.min + ' seconds of input.';
  if (limit.max != null && seconds > limit.max) return 'Use no more than ' + limit.max + ' seconds of input.';
}

/** Seconds measure supplied media or a draft. Generated clip length stays in input.duration. */
export function estimateImagineModel(model: ImagineModel, input: Input, seconds?: number): Estimate {
  const factors = model.cost?.factors;
  const settings = (name: string) => input[name] ?? factors?.[name]?.default;
  const measures: Record<string, number> = {};
  const details: string[] = [];
  if (settings('resolution')) details.push(String(settings('resolution')));
  if (settings('scale')) details.push(String(settings('scale')) + '×');
  if (factors?.duration) details.push(String(settings('duration')) + ' seconds of video');
  const source = model.inputs.find(f => f.measure && (f.required || input[f.name] != null));
  try {
    const pricing = pricesFor([model]);
    if (source) {
      const issue = durationIssue(source, seconds);
      if (issue) return { usd: null, note: issue };
      if (seconds == null) {
        if (factors?.duration) return { usd: null, note: 'Reading the length of the reference videos to calculate the total.' };
        const unit = quote(pricing, model, input, { [source.name]: 1 });
        const label = source.kind === 'draft' ? 'draft' : source.media ?? 'input';
        const action = source.kind === 'draft' ? 'Enter the original draft length.' : 'Choose a file to see the total.';
        return { usd: null, note: usd(unit.usd) + ' per second of ' + label + '. ' + action };
      }
      // The model reference specifies whole seconds for Frame and Video Upscale.
      // Reference lists use the measured total in the published sum.
      const billed = model.kind === 'avatar' || model.kind === 'upscale' ? Math.ceil(seconds) : seconds;
      measures[source.name] = billed;
      const label = source.kind === 'draft' ? 'draft' : source.multiple ? 'reference video' : source.media ?? 'input';
      details.push(Number(billed.toFixed(3)) + (billed === 1 ? ' second' : ' seconds') + ' of ' + label + (seconds < billed ? ' (rounded up)' : ''));
    }
    const result = quote(pricing, model, input, measures);
    details.push(result.credits + (result.credits === 1 ? ' credit' : ' credits'));
    return { usd: result.usd, note: details.join(' · ') };
  } catch {
    return { usd: null, note: 'No price is available for these settings. Check the model options or refresh the rates.' };
  }
}

function validLink(value: unknown, max: number) {
  if (typeof value !== 'string' || value.length > max || !/^https:\/\//i.test(value)) return false;
  try {
    const { username, password, hostname } = new URL(value);
    const host = hostname.replace(/\.$/, '');
    return !username && !password && !/(^|\.)(localhost|local)$/.test(host)
      && !/^(?=\d+\.\d+\.\d+\.\d+$)(0|10|127|169\.254|192\.168|172\.(1[6-9]|2\d|3[01]))\./.test(host)
      && !/^\[(::1?\]|f[cd]|fe[89ab]|::ffff:)/.test(host);
  } catch { return false; }
}

function mediaIssue(field: ImagineField, value: unknown) {
  const label = field.name.replace(/_urls?$/, '').replaceAll('_', ' ');
  const files = field.multiple ? value : [value];
  if (!Array.isArray(files) || files.length < (field.min_items ?? 1)) return 'Add the required ' + label + ' files.';
  if (field.max_items != null && files.length > field.max_items) return 'Choose at most ' + field.max_items + ' files for ' + label + '.';
  for (const file of files) {
    if (file instanceof Blob) {
      if (!file.type.startsWith(field.media + '/')) return 'Use the correct file type for ' + label + '.';
      if (!file.size || file.size > 100 * 1024 * 1024) return 'Choose a nonempty file up to 100 MB for ' + label + '.';
    } else if (!validLink(file, field.max_length ?? 2048)) {
      return 'Use a public HTTPS link without a username or password for ' + label + '.';
    }
  }
}

/** Validate the whole form before the launcher uploads even the first file. */
export function validateImagineInput(model: ImagineModel, input: Input, seconds?: number): string | undefined {
  if (model.deprecated_at && Date.parse(model.deprecated_at) <= Date.now())
    return 'This model has retired. Choose ' + (model.replaced_by || 'a different model') + '.';
  if (Object.keys(input).some(key => !model.inputs.some(f => f.name === key)))
    return 'Some saved settings no longer apply. Clear the inputs and choose the settings again.';
  for (const f of model.inputs) {
    const value = input[f.name];
    const label = f.name.replace(/_urls?$/, '').replaceAll('_', ' ');
    if (value == null || value === '') {
      if (!f.required) continue;
      if (f.name === 'prompt') return 'Enter a description.';
      if (f.kind === 'draft') return 'Enter the ID of a completed draft.';
      return 'Choose ' + label + ' to continue.';
    }
    if (f.measure) {
      const issue = durationIssue(f, seconds);
      if (issue) return issue;
    }
    switch (f.kind) {
      case 'url':
      case 'url_list': {
        const issue = mediaIssue(f, value);
        if (issue) return issue;
        break;
      }
      case 'enum':
        if (typeof value !== 'string' || !f.values?.includes(value)) return 'Choose a listed option for ' + label + '.';
        break;
      case 'int':
        if (!number(value) || !Number.isSafeInteger(value)) return 'Enter a whole number for ' + label + '.';
        if (f.min != null && value < f.min) return 'Choose at least ' + f.min + ' for ' + label + '.';
        if (f.max != null && value > f.max) return 'Choose no more than ' + f.max + ' for ' + label + '.';
        break;
      case 'bool':
        if (typeof value !== 'boolean') return 'Choose on or off for ' + label + '.';
        break;
      case 'draft':
        if (typeof value !== 'string' || !/^[\da-f]{8}(?:-[\da-f]{4}){3}-[\da-f]{12}$/i.test(value))
          return 'Paste the generation ID of the completed draft.';
        break;
      case 'string':
        if (typeof value !== 'string' || !value.trim()) return 'Enter text for ' + label + '.';
        if (f.min_length != null && Array.from(value).length < f.min_length)
          return 'Enter at least ' + f.min_length + ' characters for ' + label + '.';
        if (f.max_length != null && Array.from(value).length > f.max_length)
          return 'Shorten the ' + label + ' to ' + f.max_length + ' characters.';
        break;
      default:
        return 'This model needs a new kind of input. Update the app or choose a different model.';
    }
  }
}

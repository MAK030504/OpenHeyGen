export type Sort = 'price' | 'savings' | 'newest';
export type Unit = 'image' | 'edit' | 'second' | 'video';
type Lengths = number[] | { min: number; max: number };
export interface Offer {
  provider: string;
  official: boolean;
  usd: number;
  unit: Unit;
  condition: string;
  resolution: string;
  url: string;
  source: string;
  read: string;
  lengths?: Lengths;
  approximate?: boolean;
  note?: string;
}
export interface Model {
  id: string;
  name: string;
  maker: string;
  kind: string;
  since?: string;
  offers: Offer[];
}

const format = new Intl.NumberFormat('en-US', {
  style: 'currency', currency: 'USD', maximumFractionDigits: 12,
});
export const dollars = (amount: number) => format.format(amount);

/** A flat fee covers one item. Only per-second rates use the requested duration. */
export function estimate(offer: Offer, count: number, seconds: number): number | undefined {
  const time = offer.unit === 'second' ? seconds : 1;
  const { lengths } = offer;
  if (offer.unit === 'second' && lengths &&
    (Array.isArray(lengths) ? !lengths.includes(time) : time < lengths.min || time > lengths.max)) return;
  const units = count * time;
  if (![time, count, units].every(n => Number.isSafeInteger(n) && n > 0)) return;
  return offer.usd * units;
}

export function allowedSeconds(lengths: Lengths) {
  if (!Array.isArray(lengths)) return `${lengths.min}–${lengths.max}`;
  const first = lengths[0]!, last = lengths[lengths.length - 1]!;
  return last - first + 1 === lengths.length && first !== last ? `${first}–${last}` : lengths.join(' or ');
}

/** Keep the published terms intact. A cheaper tier with different settings can't earn a badge here. */
function tiers(model: Model) {
  const byTerms = new Map<string, Offer[]>();
  for (const offer of model.offers) {
    const terms = `${offer.unit} · ${offer.condition}`;
    const rates = byTerms.get(terms) ?? [];
    rates.push(offer);
    byTerms.set(terms, rates);
  }
  return Array.from(byTerms, ([terms, rates]) => {
    const offers = rates.sort((a, b) => Number(b.official) - Number(a.official) || a.usd - b.usd);
    const exact = offers.filter(o => !o.approximate);
    const low = Math.min(...exact.map(o => o.usd));
    const high = Math.max(...exact.map(o => o.usd));
    const comparable = new Set(exact.map(o => o.provider)).size > 1;
    return { terms, offers, low, savings: comparable ? high - low : 0 };
  });
}

export type Row = ReturnType<typeof rows>[number];
export function rows(models: Model[], resolution: string) {
  return models.flatMap(model => {
    const choices = tiers(model).filter(t => !resolution || t.offers[0]?.resolution === resolution);
    if (!choices.length) return [];
    // Use the first published official tier for the row, never the minimum across unlike tiers.
    const main = choices.find(t => t.offers.some(o => o.official)) ?? choices[0]!;
    return [{ model, main, others: choices.filter(t => t !== main) }];
  });
}

/** Order only within the same task, billing unit and settings. */
export function compare(list: Row[], sort: Sort) {
  if (sort === 'newest' && list.length) return [{
    title: 'Newest listings first',
    items: list.toSorted((a, b) => (b.model.since ?? '').localeCompare(a.model.since ?? '') ||
      a.model.name.localeCompare(b.model.name)),
  }];
  const sections = new Map<string, Row[]>();
  for (const row of list) {
    const key = `${row.model.kind} · per ${row.main.terms}`;
    const items = sections.get(key) ?? [];
    items.push(row);
    sections.set(key, items);
  }
  return Array.from(sections, ([title, items]) => ({
    title,
    items: items.sort((a, b) => {
      if (sort === 'savings' && a.main.savings !== b.main.savings) return b.main.savings - a.main.savings;
      return a.main.low - b.main.low || a.model.name.localeCompare(b.model.name);
    }),
  }));
}

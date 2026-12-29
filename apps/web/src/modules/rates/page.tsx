import { officialProvider } from '@openheygen/providers';
import { BRAND } from '@openheygen/ui-theme';
import { ArrowRight, ArrowUpRight, Calculator, Laptop } from 'lucide-react';
import { useMemo, useState } from 'react';
import { Page, SearchBox, Select } from '../../pages/common/ui.tsx';
import { useRoute } from '../../router.ts';
import { useT } from '../../shell/language.ts';
import { useCatalog } from './catalog.ts';
import { allowedSeconds, compare, dollars, estimate, rows, type Model, type Row, type Sort } from './compare.ts';
import './rates.css';

interface Batch { count: number; seconds: number }

function Quotes({ tier, batch }: { tier: Row['main']; batch: Batch }) {
  return <ul className="mr-quotes">
    {tier.offers.map((offer, index) => {
      const total = estimate(offer, batch.count, batch.seconds);
      const cheapest = !offer.approximate && tier.savings > 0 && offer.usd === tier.low;
      return <li key={index}>
        <div className="mr-provider">
          <a href={offer.url} target="_blank" rel="noreferrer">
            {offer.provider} <ArrowUpRight size={14} aria-hidden="true" />
          </a>
          {offer.official && <span className="chip">Official</span>}
          {cheapest && <span className="chip chip-ok">Cheapest</span>}
        </div>
        <div>
          <strong>{offer.approximate && 'About '}{dollars(offer.usd)}</strong> per {offer.unit}
          <small>{offer.condition}</small>
          {offer.note && <small>{offer.note}</small>}
        </div>
        <div className="mr-total">
          {total === undefined ? <small>{offer.lengths && batch.count > 0
            ? `Choose ${allowedSeconds(offer.lengths)} seconds` : 'Check quantity'}</small>
            : <><strong>{offer.approximate && '≈ '}{dollars(total)}</strong><small>Estimated total</small></>}
        </div>
      </li>;
    })}
  </ul>;
}

function ModelCard({ row, batch }: { row: Row; batch: Batch }) {
  const { model, main, others } = row;
  const official = model.offers.some(offer => offer.official);
  const shown = new Set(main.offers.map(offer => offer.provider));
  const moreProviders = others.some(tier => tier.offers.some(o => !shown.has(o.provider)));
  return <article className="card mr-model">
    <header>
      <div>
        <h3>{model.name}</h3>
        <small>{[model.maker, model.since && 'Listed ' + model.since].filter(Boolean).join(' · ')}</small>
      </div>
      {official && <a href={'#/imagine?model=' + encodeURIComponent(model.id)} aria-label={'Open ' + model.name + ' in Model studio'}>
        Open model <ArrowRight size={15} aria-hidden="true" />
      </a>}
    </header>
    <Quotes tier={main} batch={batch} />
    {main.savings > 0 && <p className="mr-saving">Save {dollars(main.savings)} per {main.offers[0]!.unit} compared with the highest matching rate.</p>}
    {!!others.length && <details open={moreProviders}>
      <summary>Other settings and rates ({others.length})</summary>
      {others.map(tier => <Quotes key={tier.terms} tier={tier} batch={batch} />)}
    </details>}
    {model.kind === 'image' && model.name === 'Z-Image Turbo' &&
      <p className="mr-local"><Laptop size={16} aria-hidden="true" />Free on your own computer · Draft or full resolution
        <a href="#/settings?stage=image">Set up images</a></p>}
  </article>;
}

function Sources({ models }: { models: Model[] }) {
  const dates = new Map<string, Map<string, string>>();
  for (const model of models) for (const offer of model.offers) {
    const links = dates.get(offer.read) ?? new Map<string, string>();
    if (!links.has(offer.source)) {
      const page = new URL(offer.source).pathname.split('/').pop() || 'Pricing';
      links.set(offer.source, offer.official ? officialProvider + ' rates' : page[0]!.toUpperCase() + page.slice(1));
    }
    dates.set(offer.read, links);
  }
  return <footer className="mr-sources muted">
    {Array.from(dates, ([date, links]) => <p key={date}>
      Prices read from the providers’ public pages on <time dateTime={date}>{date}</time>.
      {Array.from(links, ([url, name]) => <a key={url} href={url} target="_blank" rel="noreferrer">{name}</a>)}
    </p>)}
    <p>{officialProvider} makes {BRAND.name}. The official provider appears first. Check the provider’s current price before you generate.</p>
  </footer>;
}

export default function RatesPage() {
  const { query } = useRoute();
  const t = useT();
  const { models, status } = useCatalog();
  const [text, search] = useState(() => query.get('model') ?? '');
  const [kind, filter] = useState('');
  const [resolution, chooseSize] = useState('');
  const [sort, order] = useState<Sort>('price');
  const [count, quantity] = useState('10');
  const [seconds, duration] = useState('8');
  const batch = { count: Number(count), seconds: Number(seconds) };
  const valid = [batch.count, batch.seconds, batch.count * batch.seconds].every(n => Number.isSafeInteger(n) && n > 0);
  const kinds = [...new Set(models.map(m => m.kind))];
  const sizes = [...new Set(models.filter(m => !kind || m.kind === kind)
    .flatMap(m => m.offers.map(o => o.resolution)).filter(Boolean))];
  const sections = useMemo(() => {
    const q = text.trim().toLowerCase();
    return compare(rows(models.filter(m => (!kind || kind === m.kind) &&
      [m.name, m.id, m.maker, ...m.offers.map(o => o.provider)].some(word => word.toLowerCase().includes(q))), resolution), sort);
  }, [models, text, kind, resolution, sort]);

  return <Page title={t('Models and rates')} className="mr-page"
    intro="Compare providers and estimate what your next batch of images or clips will cost in US dollars."
    toolbar={<>
      <SearchBox label="Search models or providers" value={text} onChange={search} />
      <Select label="Type of work" value={kind} onChange={v => { filter(v); chooseSize(''); }}>
        <option value="">All tasks</option>
        {kinds.map(k => <option key={k} value={k}>{k[0]!.toUpperCase() + k.slice(1)}</option>)}
      </Select>
      {sizes.length > 0 && <Select label="Resolution" value={resolution} onChange={chooseSize}>
        <option value="">All sizes</option>
        {sizes.map(size => <option key={size} value={size}>{size}</option>)}
      </Select>}
      <Select label="Sort models" value={sort} onChange={v => order(v as Sort)}>
        <option value="price">Lowest price</option>
        <option value="savings">Biggest savings</option>
        <option value="newest">Newest</option>
      </Select>
    </>}
    actions={<a className="btn btn-primary" href="#/imagine">{t('Model studio')} <ArrowRight size={16} aria-hidden="true" /></a>}>
    <section className="card mr-calculator" aria-label="Cost calculator">
      <h2><Calculator size={20} aria-hidden="true" />Cost calculator</h2>
      <label className="field"><span>Clips, images or edits</span>
        <input className="input" type="number" required min={1} step={1} value={count} onChange={e => quantity(e.target.value)} />
      </label>
      <label className="field"><span>Seconds per clip</span>
        <input className="input" type="number" required min={1} step={1} value={seconds} onChange={e => duration(e.target.value)} />
      </label>
      <p role="status">{valid
        ? <><strong>{count} {batch.count === 1 ? 'clip' : 'clips'} of {seconds} {batch.seconds === 1 ? 'second' : 'seconds'}</strong> · Length only changes prices billed by the second.</>
        : 'Enter a whole number of at least 1 in each field.'}</p>
    </section>
    <aside className="mr-local">
      <strong><Laptop size={18} aria-hidden="true" />Free on your own computer</strong>
      <a href="#/settings?stage=image">Images and edits</a>
      <a href="#/creative/video">Silent clips (3–5 seconds)</a>
      <a href="#/tool/talking-avatar">Illustrated avatars</a>
      <a href="#/upscale">Upscaling</a>
    </aside>
    <div className="mr-guide muted">
      <p role="status">{status}</p>
      <p>Prices and savings compare exact rates for matching tasks, settings and units. Estimates assume no reference footage.</p>
    </div>
    {sections.map(({ title, items }) => <section className="mr-group" key={title}>
      <h2>{title}</h2>
      {items.map(row => <ModelCard key={row.model.id} row={row} batch={batch} />)}
    </section>)}
    {!sections.length && <p role="status">No rates match your filters. <button type="button" className="btn" onClick={() => { search(''); filter(''); chooseSize(''); }}>Clear filters</button></p>}
    <Sources models={models} />
  </Page>;
}

import Fuse from 'fuse.js';
import { ArrowRight } from 'lucide-react';
import { useState } from 'react';
import { useApp } from '../../services.tsx';
import { KINDS, TOOLS } from '../../modules/integrations/registry.ts';

const search = new Fuse(TOOLS, { keys: ['name', 'text', 'kind'], threshold: 0.32, ignoreLocation: true });
export function Integrations() {
  const [query, filter] = useState(''),
    [kind, select] = useState('All');
  const hits = (query.trim() ? search.search(query.trim()).map((r) => r.item) : TOOLS).filter(
    (t) => kind === 'All' || t.kind === kind,
  );
  return (
    <section className="hp-directory">
      <small>Integrations</small>
      <h1>Connect OpenHeyGen to your tools</h1>
      <p>Import a spreadsheet, turn documents into drafts, or send a webhook for a finished video.</p>
      <input
        type="search"
        placeholder="Search integrations"
        aria-label="Search integrations"
        value={query}
        onChange={(e) => filter(e.target.value)}
      />
      <div className="hp-tabs">
        {KINDS.map((k) => (
          <button key={k} aria-pressed={kind === k} onClick={() => select(k)}>
            {k}
          </button>
        ))}
      </div>
      {!hits.length && <p>No matching tools. Try a different search.</p>}
      <div className="hp-grid">
        {hits.map(({ name, text, href, Icon, tint }) => (
          <a key={name} href={href ?? '#/integrations?tool=' + encodeURIComponent(name)}>
            <Icon style={{ background: tint }} />
            <b>{name}</b>
            {text}
          </a>
        ))}
      </div>
    </section>
  );
}

const money = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 4 });
export function Pricing() {
  const { providers } = useApp();
  const options = providers.filter((p) => p.talkingPhoto);
  const [provider, pick] = useState(options[0]?.manifest.id);
  const [duration, change] = useState(15);
  const [high, res] = useState(false);
  const [count, set] = useState(1);
  const model = options.find((p) => p.manifest.id === provider);
  const stage = model?.talkingPhoto;
  const resolution = high && stage?.resolutions.includes('720p') ? '720p' : (stage?.resolutions[0] ?? '480p');
  const seconds = stage ? Math.min(stage.maxSeconds, Math.max(duration, stage.minSeconds)) : duration;
  const estimate = stage?.estimate({ durationSec: seconds, resolution });
  return (
    <section className="hp-directory">
      <small>Open-source AI video studio</small>
      <h1>How much will your video cost?</h1>
      <p>
        Editing in your browser is free. Compare a still portrait with animation from a provider. Prices below use the estimates
        bundled with each adapter. Check your provider’s current rates before generating.
      </p>
      <div className="hp-tabs">
        {[1, 10, 100].map((n) => (
          <button key={n} aria-pressed={count === n} onClick={() => set(n)}>
            {n} video{n === 1 ? '' : 's'}
          </button>
        ))}
      </div>
      <div className="hp-grid">
        <article>
          <b>Studio</b>
          <strong>$0</strong>Use your own recording and a still image. Edit layouts, captions and scripts locally.
          <a className="hg-btn-cyan" href="#/platform/ai-studio">
            Start editing <ArrowRight size={15} />
          </a>
        </article>
        <article>
          <b>Animation</b>
          <strong aria-live="polite">{estimate?.usd == null ? 'Rate unavailable' : money.format(estimate.usd * count)}</strong>
          <label>
            Source
            <select value={provider} onChange={(e) => pick(e.target.value)}>
              {options.map((p) => (
                <option key={p.manifest.id} value={p.manifest.id}>
                  {p.manifest.name}
                </option>
              ))}
            </select>
          </label>
          <label>
            Seconds per video · {seconds}s
            <input
              type="range"
              min={stage?.minSeconds}
              max={stage?.maxSeconds}
              value={seconds}
              onChange={(e) => change(Number(e.target.value))}
            />
          </label>
          <label>
            Resolution
            <select value={resolution} onChange={(e) => res(e.target.value === '720p')}>
              {stage?.resolutions.map((r) => (
                <option key={r}>{r}</option>
              ))}
            </select>
          </label>
          <small>{estimate?.note} Animation only. Voice, writing and hardware costs are separate.</small>
          <a href="#/settings?stage=talking-photo" className="hg-btn-cyan">
            Configure source <ArrowRight size={15} />
          </a>
        </article>
        <article>
          <b>Local runner</b>
          <strong>Self-hosted</strong>Use your computer for model plugins. Hardware, electricity and model licensing costs depend on
          your setup.
          <a className="hg-btn-cyan" href="#/?section=hg-engine">
            See setup <ArrowRight size={15} />
          </a>
        </article>
      </div>
    </section>
  );
}

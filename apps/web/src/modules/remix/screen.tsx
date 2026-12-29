/** A clip gets a new look, or other people. The looks below can be tried in the card above. */
import { ArrowRight, Check, ImagePlus, Plus, Shuffle, Trash2 } from 'lucide-react';
import { useEffect, useLayoutEffect, useState } from 'react';
import { go, useRoute } from '../../router.ts';
import { Bust, CloudUp, Pair } from '../../shell/icons.tsx';
import { useMedia } from '../../shell/use-media.ts';
import { images, Output, useFile, useRender, useUrl } from '../common/files.tsx';
import { useApp } from '../../services.tsx';
import { useTask } from '../../pages/common/use-task.ts';
import { usePortraitService } from '../../pages/avatars/portrait-service.tsx';
import { EditBar, OpenEdit, useEdits } from '../common/edits.tsx';
import { ExampleFile } from '../common/example-file.tsx';
import { Compare } from './compare.tsx';
import { checkFrameRate, clearGrants, reviewReferences, watchReview, type Review, type SourceIds } from './grants.ts';
import { filterClip, paintModels, restyle, type PaintModel } from './style.ts';
import { initial, reopen, type Draft, type Edit, type Tab } from './draft.ts';
import credits from '../common/vision.LICENSE.txt?url';
import Fuse from 'fuse.js';
import { Float } from '../common/float.tsx';
import { useFaceEdit, validateFaceEdit, type Reference } from '../common/face-edit.tsx';
import { Halo, Pic } from '../common/parts.tsx';
import { AppPage } from '../frame.tsx';
import { Filters, LookPic, LOOKS, lookOf } from './looks.tsx';
import './remix.css';

const TABS = [{ id: 'restyle', name: 'Restyle', Icon: ImagePlus, text: 'Transform your clip with an art model or a quick filter. Keep the timing and sound.' }, { id: 'recast', name: 'Recast', Icon: Pair, text: 'Put up to three people from your photos in the place of people in the clip.' }] as const;
const CARDS = [['Impasto oil', 'Anime key drawing', 'Screen print', 'Pencil sketch'], ['Sumi-e ink', 'Neon nightclub', 'Sunny beach'], ['Painted anime', 'Claymation', 'Comic book'], ['Rainy Tokyo', 'Thunderstorm', 'Snow and lights'], ['Synthwave', 'Pencil and marker', 'Forest green paint'], ['Neon arcade', 'Optic white', 'Sand beige', 'Concrete loft']];
const MOVING = 3; const EVERY = 4000; const MOST = 3;
const styles = new Fuse(LOOKS, { keys: ['name'], threshold: .32, ignoreLocation: true });

function LookCard({ names, moves, onUse }: { names: string[]; moves: boolean; onUse: (name: string) => void }) {
  const [at, setAt] = useState(0); const [held, setHeld] = useState(false); const still = useMedia('(prefers-reduced-motion: reduce)'); const name = names[at]!; const run = moves && !held && !still;
  useEffect(() => { if (!run) return; const t = setInterval(() => setAt((i) => (i + 1) % names.length), EVERY); return () => clearInterval(t); }, [run, names.length]);
  return <article className="rx-look" onPointerEnter={() => setHeld(true)} onPointerLeave={() => setHeld(false)} onFocus={() => setHeld(true)} onBlur={() => setHeld(false)}>
    <div className="rx-view"><button type="button" className="rx-use" aria-label={`Use ${name}`} onClick={() => onUse(name)}><LookPic key={name} look={lookOf(name)} /></button><span className="rx-first" aria-hidden="true"><Pic of={lookOf(name).pic} at="50% 30%" />Original</span>
      <div className="rx-dots" role="group" aria-label="Styles on this card">{names.map((n, i) => <button key={n} type="button" aria-label={`Show ${n}`} aria-pressed={i === at} onClick={() => setAt(i)}><i /></button>)}</div></div>
    <footer><h3>{name}</h3><button type="button" className="md-btn" aria-label={`Use this style: ${name}`} onClick={() => onUse(name)}>Use this style</button></footer>
  </article>;
}
const Step = ({ n, now, children }: { n: number; now?: boolean; children: string }) => <h2 className={`rx-step ${now ? 'rx-now' : ''}`}><i>{n}</i>{children}</h2>;

type Saved = { edit: Edit; tab: Tab; blob: Blob; at: number };

export default function RemixScreen() {
  const tab: Tab = useRoute().id === 'recast' ? 'recast' : 'restyle';
  const setTab = (t: Tab) => go(t === 'recast' ? 'remix/recast' : 'remix');
  const { store, toast } = useApp();
  const edits = useEdits<Edit>(initial);
  const { patch, value } = edits;
  const { media, ...settings } = value;
  const { style, prompt, people, extra, paint, amount } = settings;
  const file = useFile();
  const original = useUrl(media?.blob);
  const edit = useFaceEdit(), service = usePortraitService(tab === 'recast');
  const review = useTask(), job = useRender('Restyled video', value);
  const [grants, grant] = useState(new Set<Reference>());
  const [sources] = useState(() => new WeakMap<Blob, SourceIds>());
  const [checked, setChecked] = useState<Review>();
  const [saved, setSaved] = useState<Saved>();
  const [restored, setRestored] = useState<Blob>();
  const [at, seek] = useState(0);
  const pending = saved?.edit === value && saved.tab === tab ? saved : undefined;
  const reviewing = review.busy || !!review.error;
  const result = reviewing ? undefined : restored ?? (tab === 'recast' ? edit.result : job.result);
  const busy = review.busy || edit.busy || job.busy;
  const ready = people.every(p => p.target.trim() && p.portrait && grants.has(p));
  const matches = prompt.trim() ? styles.search(prompt.trim()).map(hit => hit.item) : LOOKS;
  const selected = prompt.trim() ? matches[0] : LOOKS.find(l => l.name === style);
  const now = TABS.find(t => t.id === tab)!;

  const clearResult = () => {
    review.cancel();
    edit.reset();
    job.reset();
    setChecked(undefined);
    setRestored(undefined);
    seek(0);
  };
  const withdraw = () => {
    grant(new Set());
    clearResult();
  };

  // Keep the clip itself in history. A cancelled or invalid replacement leaves
  // the previous clip, including its settings and original bytes, untouched.
  useLayoutEffect(() => {
    if (!file.media) return;
    if (media) patch({ media: file.media });
    else edits.reset({ ...value, media: file.media });
    file.reset();
    setSaved(undefined);
  }, [file.media]);
  useLayoutEffect(() => { withdraw(); }, [media, tab]);
  useLayoutEffect(() => {
    clearResult();
    grant(prior => new Set(people.filter(person => prior.has(person))));
  }, [value]);
  useLayoutEffect(() => {
    if (!checked) return;
    return watchReview(store, checked, () => {
      withdraw();
      toast('Permission expired or changed. Review the clip and portraits before continuing.');
    });
  }, [checked, store]);
  // Keep the last successful render available after Undo or a tab switch.
  // Opening it still goes through the same permission checks as a saved draft.
  useLayoutEffect(() => {
    if (result) setSaved({ edit: value, tab, blob: result, at });
  }, [result, at]);

  const confirmPerson = (person: Reference, allowed: boolean) => {
    const next = new Set(grants);
    if (allowed) next.add(person);
    else next.delete(person);
    grant(next);
    clearResult();
  };
  const change = (person: Reference, field: Partial<Reference>) =>
    patch({ people: people.map(p => p === person ? { ...p, ...field } : p) });

  const restore = async (draft: Draft) => {
    const opened = await reopen(draft, sources);
    withdraw();
    edits.reset(opened.edit);
    setSaved(opened.result ? { edit: opened.edit, tab: draft.tab, blob: opened.result, at: opened.at } : undefined);
    setTab(draft.tab);
  };
  const restoreOriginal = () => {
    withdraw();
    patch({ ...initial, style: '' });
    toast('Original clip restored. Undo brings back your settings.');
  };
  const closeClip = () => {
    if (!window.confirm('Close the clip? Unsaved changes will be lost.')) return;
    withdraw();
    setSaved(undefined);
    edits.reset(initial);
  };

  const run = (existing?: Saved) => {
    if (!media || busy) return;
    clearResult();
    void review.run(async ({ signal }) => {
      const assignments = tab === 'recast' ? people.map(p => ({ ...p, agreed: grants.has(p) })) : [];
      const request = { kind: 'recast' as const, prompt: extra, people: assignments };
      if (tab === 'recast') {
        validateFaceEdit(media, request);
        const targets = people.map(p => p.target.trim().replace(/\s+/g, ' ').toLowerCase());
        if (new Set(targets).size !== targets.length) throw Error('Give each person a different description.');
        if (!existing) await checkFrameRate(media, signal);
      }
      // The paid edit asks about everyone in the clip and confirms charges in
      // useFaceEdit. A local review of an existing result never enters that path.
      if ((tab === 'restyle' || existing) && !window.confirm('Do all people in this video agree to the edit?')) {
        throw Error('Permission is required. Nothing was sent.');
      }
      signal.throwIfAborted();
      const reviewed = await reviewReferences(store, assignments, media, signal, {
        sources, share: tab === 'recast' && !existing,
      });
      signal.throwIfAborted();
      setChecked(reviewed);
      if (existing) {
        setRestored(existing.blob);
        seek(existing.at);
        return;
      }
      if (tab === 'recast') await edit.run(media, request, reviewed.verify);
      else await job.render(async (stop, progress) => {
        if (paint) return restyle(media, paint, amount / 100, stop, progress);
        if (!selected) throw Error('Choose a filter from the gallery.');
        return filterClip(media, selected, stop, progress);
      });
      // Another tab can withdraw permission while a long job is running.
      // Verify again before exposing a provider link, download or preview.
      signal.throwIfAborted();
      await reviewed.verify();
    });
  };

  const use = (name: string) => {
    patch({ style: name, prompt: '', paint: '' });
    setTab('restyle');
    scrollTo({ top: 0, behavior: 'smooth' });
  };

  return <AppPage title="Video Remix" className="md rx">
    <Filters /><Halo y={162} turn={.03} />
    {!media && <OpenEdit<Draft> id="remix" load={restore} />}
    <section className="md-cardglass rx-card" aria-label="Remix a clip">
      <div className="rx-tabs" role="tablist" aria-label="Kind of remix" onKeyDown={e => {
        if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
        const next = tab === 'restyle' ? 'recast' : 'restyle';
        setTab(next);
        e.currentTarget.querySelector<HTMLElement>('#rx-' + next)?.focus();
      }}>
        {TABS.map(({ id, name, Icon }) =>
          <button key={id} id={'rx-' + id} type="button" role="tab" aria-selected={id === tab}
            aria-controls="rx-panel" tabIndex={id === tab ? 0 : -1} onClick={() => setTab(id)}>
            <Icon size={16} aria-hidden="true" />{name}
          </button>)}
      </div>
      <div id="rx-panel" role="tabpanel" aria-labelledby={'rx-' + tab}>
        <p className="rx-text">{now.text}</p>
        <div className="rx-two" inert={busy && tab === 'restyle'}>
          <div>
            <Step n={1} now>Your clip</Step>
            {file.input}
            {media ? <div {...file.drop}>
              <video controls playsInline aria-label="Original clip" className="mg-preview" src={original || undefined} />
              <p className="mg-hint">{media.name} · {media.width} × {media.height} · {media.seconds.toFixed(2)} s</p>
              <button className="md-btn" onClick={file.choose}>Replace</button>
              {original && <a className="md-btn" href={original} download={media.name}>Download original</a>}
            </div> : <button className="rx-drop" {...file.drop} onClick={file.choose}>
              <b>Add the clip to remix</b><small>One short scene works best</small>
              <span className="md-glass"><CloudUp size={16} />Upload a clip</span>
            </button>}
            <button className="md-btn" onClick={file.library}>Library</button>
            {!media && <ExampleFile load={file.load} />}
          </div>
          {tab === 'restyle' ? <div className="rx-later">
            <Step n={2}>Pick a style</Step>
            <div className="rx-paint">
              <label>Style engine
                <select className="input" value={paint} onChange={e => patch({ paint: e.target.value as PaintModel | '' })}>
                  <option value="">Quick filters</option>
                  {paintModels.map(name => <option key={name} value={name}>{name} · local AI</option>)}
                </select>
              </label>
              {paint && <>
                <label>Style strength · {amount}%
                  <input type="range" min={5} max={100} value={amount} onChange={e => patch({ amount: +e.target.value })} />
                </label>
                <small>Each art style downloads a 6.7 MB model on first use. It paints a 224 × 224 copy of each frame and blends it with your original at full size. Your clip stays here. <a href={credits} download="vision.LICENSE.txt">Credits</a></small>
              </>}
            </div>
            {!paint && <div className="rx-now-look">
              {selected ? <LookPic look={selected} /> :
                <p className="rx-empty">Choose a filter or a local art style.</p>}
              <b>{selected?.name ?? (prompt.trim() ? 'No matching filter' : 'Original')}</b>
              <Float label="Switch style" name="Styles" gap={4} edge={16} width={832} above center className="md-glass rx-switch"
                panel="rx-styles" trigger={<><Shuffle size={16} aria-hidden="true" />Switch style</>}>
                {close => <>
                  <div className="rx-prompt"><h2>Find a filter</h2><em>{selected?.name ?? 'No match'}</em></div>
                  <input type="search" className="input" aria-label="Search filters" value={prompt}
                    onChange={e => patch({ prompt: e.target.value }, 'filter-search')} onBlur={edits.finishGesture} placeholder="Try watercolor or neon" />
                  <h2>Styles</h2>
                  {matches.length ? <div className="rx-grid" role="radiogroup" aria-label="Styles">{matches.map(look =>
                    <button key={look.name} type="button" role="radio" aria-checked={look === selected}
                      onClick={() => { patch({ style: look.name, prompt: '' }); close(); }}>
                      <LookPic look={look} />
                      {look === selected && <i aria-hidden="true"><Check size={12} strokeWidth={3} /></i>}
                      <b>{look.name}</b>
                    </button>)}
                  </div> : <p role="status">No matching filters. Clear your search to see them all.</p>}
                </>}
              </Float>
            </div>}
          </div> : <div className="rx-later">
            <Step n={2}>Who to swap</Step>
            <div className="rx-people">{people.map((person, i) => <div key={person.id} className="rx-person">
              <h3>Person {i + 1}
                {people.length > 1 && <button type="button" aria-label={'Remove person ' + (i + 1)}
                  onClick={() => patch({ people: people.filter(p => p !== person) })}>
                  <Trash2 size={14} aria-hidden="true" />
                </button>}
              </h3>
              <span>Who to replace</span><span className="rx-with">Replace with</span>
              <div className="md-box">
                <textarea aria-label={'Person ' + (i + 1) + ': who to replace'} placeholder="The speaker with the hat"
                  maxLength={300} value={person.target} onChange={e => change(person, { target: e.target.value })} />
              </div>
              <ArrowRight size={16} aria-hidden="true" />
              <Photo index={i} person={person} agreed={grants.has(person)}
                confirm={allowed => confirmPerson(person, allowed)} change={field => change(person, field)} />
            </div>)}</div>
            {people.length < MOST && <button type="button" className="md-btn rx-more"
              onClick={() => patch({ people: [...people, { id: crypto.randomUUID(), target: '' }] })}>
              <Plus size={14} aria-hidden="true" />Swap another person
            </button>}
          </div>}
        </div>
        {tab === 'recast' && <>
          <div className="rx-later rx-extra">
            <Step n={3}>Extra directions (optional)</Step>
            <div className="md-box">
              <textarea maxLength={1000} aria-label="Extra directions" disabled={busy} value={extra} onChange={e => patch({ extra: e.target.value })}
                placeholder="For example, keep the evening sun and the original camera movement" />
            </div>
          </div>
          {service.setup}
          {service.ready && !edit.ready && <a href="#/settings?stage=image&advanced=1">Connect fal in AI Sources to use paid video editing</a>}
          <p className="mg-hint">Recasting sends your clip and portraits to Kling through fal. It needs a paid fal account. Use a 3–10 second MP4 or MOV at 24–60 frames per second, 720–2160 pixels per side, up to 11 MB with photos.</p>
          <p className="mg-hint">Confirm permission separately for each portrait. Unchecking one stops the edit and hides the result. Already sent or saved copies cannot be recalled.</p>
        </>}
        {review.error && <p role="alert">{review.error}</p>}
        {review.busy && !job.busy && !edit.busy && <div className="pg-row">
          <span role="status">Checking the clip and permissions…</span>
          <button className="md-btn" onClick={clearResult}>Cancel</button>
        </div>}
        {pending && !result && <div className="pg-row">
          <button className="md-btn" disabled={busy || (tab === 'recast' && !ready)} onClick={() => run(pending)}>Open saved result</button>
          <small>Review permissions again to reopen the video locally without another charge.</small>
        </div>}
        <div className="rx-foot">
          <small>{tab === 'recast' ? 'New paid edit · Kling O1' : 'Local WebM · ' + (paint || selected?.name || 'Pick a style')}</small>
          <button type="button" className="md-rim" disabled={!media || busy ||
            (tab === 'recast' ? !service.ready || !edit.ready || !ready : !paint && !selected)} onClick={() => run()}>
            <span>Remix</span>
          </button>
        </div>
        {media && <>
          <EditBar edits={edits} id="remix" disabled={busy} onChange={withdraw}
            data={{ media, tab, settings: { ...settings, people: clearGrants(people) },
              sources: { clip: sources.get(media.blob), portraits: people.map(p => p.portrait && sources.get(p.portrait.blob)) },
              result: result ?? pending?.blob, at: result ? at : pending?.at } satisfies Draft} />
          <div className="pg-row">
            <button className="md-btn" onClick={restoreOriginal}>Restore original</button>
            {(result || grants.size > 0 || busy) && <button className="md-btn" onClick={withdraw}>Withdraw permission</button>}
            <button className="md-btn" onClick={closeClip}>Close clip</button>
          </div>
          <p className="mg-hint">Saving a draft keeps the original, settings, portraits and current result in this browser. Permission is never saved.</p>
        </>}
      </div>
    </section>
    {tab === 'recast' ? (!reviewing || edit.busy) && edit.status : (!reviewing || job.busy) && job.status}
    {restored && result && <Output blob={restored} title="Saved remix" />}
    {result && media && <Compare original={original} result={result} seconds={media.seconds} at={at} onSeek={seek} />}
    <h2 className="rx-head">Try a filter</h2>
    <div className="rx-looks" inert={busy}>{CARDS.map((names, i) =>
      <LookCard key={names[0]} names={names} moves={i < MOVING} onUse={use} />)}</div>
  </AppPage>;
}

function Photo({ index, person, agreed, confirm, change }: {
  index: number; person: Reference; agreed: boolean;
  confirm: (allowed: boolean) => void; change: (patch: Partial<Reference>) => void;
}) {
  const file = useFile(images);
  const url = useUrl(person.portrait?.blob);
  useLayoutEffect(() => {
    if (file.media) {
      change({ portrait: file.media });
      file.reset();
    }
  }, [file.media]);
  return <>
    <button type="button" className="rx-photo" {...file.drop} aria-label={'Add photo for person ' + (index + 1)} onClick={file.choose}>
      {url ? <img alt="Selected portrait" src={url} /> : <><i><Bust size={14} /></i>Add photo</>}
    </button>
    <div className="rx-portrait-options">
      {file.input}
      <button className="md-btn" onClick={file.library}>Choose from library</button>
      {person.portrait && <>
        <button className="md-btn" onClick={() => change({ portrait: undefined })}>Remove photo</button>
        <label className="small"><input type="checkbox" checked={agreed} onChange={e => confirm(e.target.checked)} />
          I have permission to upload and use this portrait for person {index + 1} in this clip.
        </label>
      </>}
    </div>
  </>;
}

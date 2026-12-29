/** A clip gets a new look, or other people. The looks below can be tried in the card above. */
import { ArrowRight, Check, ImagePlus, Plus, Shuffle, Trash2 } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { go, useRoute } from '../../router.ts';
import { Bust, CloudUp, Pair } from '../../shell/icons.tsx';
import { useMedia } from '../../shell/use-media.ts';
import {useFile,useRender,useUrl,images} from '../common/files.tsx';
import {convert} from '../common/convert.ts';
import Fuse from 'fuse.js';
import { Float } from '../common/float.tsx';
import {useFaceEdit,type Reference} from '../common/face-edit.tsx';
import { Halo, Pic } from '../common/parts.tsx';
import { AppPage } from '../frame.tsx';
import { Filters, LookPic, LOOKS, lookOf } from './looks.tsx';
import './remix.css';

const TABS = [{ id: 'restyle', name: 'Restyle', Icon: ImagePlus, text: 'The movement and the timing stay, only the look of the clip changes.' }, { id: 'recast', name: 'Recast', Icon: Pair, text: 'Put up to three people from your photos in the place of people in the clip.' }] as const;
type Tab = (typeof TABS)[number]['id'];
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

export default function RemixScreen() {
  const tab: Tab = useRoute().id === 'recast' ? 'recast' : 'restyle'; const setTab = (t: Tab) => go(t === 'recast' ? 'remix/recast' : 'remix'); const [style, setStyle] = useState('Anime'); const [query, setQuery] = useState(''); const [people, setPeople] = useState<Reference[]>([{id:'first',target:''}]); const [extra, setExtra] = useState('');
  const edit=useFaceEdit();
  const change=(id:string,patch:Partial<Reference>)=>setPeople(old=>old.map(p=>p.id===id?{...p,...patch}:p));
  const f=useFile();
  const revision = useMemo(() => ({media:f.media, style}), [f.media, style]);
  const job=useRender('Last filtered video', revision); const now = TABS.find((t) => t.id === tab)!;
  useEffect(() => { edit.reset(); }, [f.media, people, extra]);
  useEffect(() => { setPeople(list => list.map(person => ({...person, agreed:false}))); }, [f.media]);
  const selected = lookOf(style);
  const matches = query.trim() ? styles.search(query.trim()).map(hit => hit.item) : LOOKS;
  const render=()=>job.render(async(signal,progress)=>{
    if(!confirm('Do all people in this video agree to the edit?'))throw Error('Permission is required.');
    const colors=selected.wash?.match(/rgb\([^)]+\)/g);
    return convert(f.media!,{width:f.media!.width,height:f.media!.height,filter:selected.filter,paint:g=>{
      if(colors?.length===2){const wash=g.createLinearGradient(0,0,g.canvas.width,g.canvas.height);wash.addColorStop(0,colors[0]!);wash.addColorStop(1,colors[1]!);g.save();g.globalCompositeOperation='overlay';g.fillStyle=wash;g.fillRect(0,0,g.canvas.width,g.canvas.height);g.restore()}
    }},signal,progress)
  });
  const use = (name: string) => { setStyle(name); setQuery(''); setTab('restyle'); scrollTo({ top: 0, behavior: 'smooth' }); };
  return <AppPage title="Video Remix" className="md rx"><Filters /><Halo y={162} turn={.03} />
    <section className="md-cardglass rx-card" aria-label="Remix a clip" inert={job.busy || edit.busy}>
      <div className="rx-tabs" role="tablist" aria-label="Kind of remix" onKeyDown={(e) => { if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return; const next = tab === 'restyle' ? 'recast' : 'restyle'; setTab(next); e.currentTarget.querySelector<HTMLElement>(`#rx-${next}`)?.focus(); }}>{TABS.map(({ id, name, Icon }) => <button key={id} id={`rx-${id}`} type="button" role="tab" aria-selected={id === tab} aria-controls="rx-panel" tabIndex={id === tab ? 0 : -1} onClick={() => setTab(id)}><Icon size={16} aria-hidden="true" />{name}</button>)}</div>
      <div id="rx-panel" role="tabpanel" aria-labelledby={`rx-${tab}`}>
        <p className="rx-text">{now.text}</p>
        <div className="rx-two">
          <div><Step n={1} now>Your clip</Step>{f.input}{f.media?<div {...f.drop}><video controls className="mg-preview" src={f.url}/><button className="md-btn" onClick={f.reset}>Replace</button></div>:<button className="rx-drop" {...f.drop} onClick={f.choose}><b>Add the clip to remix</b><small>One short scene works best</small><span className="md-glass"><CloudUp size={16}/>Upload a clip</span></button>}<button className="md-btn" onClick={f.library}>Library</button></div>
          {tab === 'restyle' ? <div className="rx-later"><Step n={2}>Pick a style</Step><div className="rx-now-look"><LookPic look={selected} /><b>Example · {style}</b>
            <Float label="Switch style" name="Styles" gap={4} edge={16} width={832} above center className="md-glass rx-switch" panel="rx-styles" trigger={<><Shuffle size={16} aria-hidden="true" />Switch style</>}>{close => <>
              <div className="rx-prompt"><h2>Selected filter</h2><em>{style}</em></div>
              <input type="search" className="input" aria-label="Search filters" value={query} onChange={e => setQuery(e.target.value)} placeholder="Search filters, e.g. pencil" />
              {matches.length ? <div className="rx-grid" role="radiogroup" aria-label="Styles">{matches.map(l => {
                const on = l.name === style;
                return <button key={l.name} type="button" role="radio" aria-checked={on} onClick={() => { setStyle(l.name); setQuery(''); close(); }}>
                  <LookPic look={l} />{on && <i aria-hidden="true"><Check size={12} strokeWidth={3} /></i>}<b>{l.name}</b>
                </button>;
              })}</div> : <p role="status">No matching filters. Clear your search to see them all.</p>}
            </>}</Float></div></div>
            : <div className="rx-later"><Step n={2}>Who to swap</Step><div className="rx-people">{people.map((person, i) => <div key={person.id} className="rx-person"><h3>Person {i + 1}{i ? <button type="button" aria-label={`Remove person ${i + 1}`} onClick={() => setPeople(people.filter((_, k) => k !== i))}><Trash2 size={14} aria-hidden="true" /></button> : null}</h3>
              <span>Who to replace</span><span className="rx-with">Replace with</span><div className="md-box"><textarea aria-label={`Person ${i + 1}: who to replace`} placeholder="Say who you mean, for example the man with the hat" maxLength={300} value={person.target} onChange={e=>change(person.id,{target:e.target.value})} /></div><ArrowRight size={16} aria-hidden="true" /><Photo index={i} person={person} change={patch=>change(person.id,patch)}/></div>)}</div>
              {people.length < MOST ? <button type="button" className="md-btn rx-more" onClick={() => setPeople([...people, {id:crypto.randomUUID(),target:''}])}><Plus size={14} aria-hidden="true" />Swap another person</button> : null}</div>}
        </div>
        {tab === 'recast' ? <div className="rx-later rx-extra"><Step n={3}>Extra directions (optional)</Step><div className="md-box"><textarea maxLength={1000} aria-label="Extra directions" value={extra} onChange={(e) => setExtra(e.target.value)} placeholder="Name anything that should change or stay as it is, for example: keep the evening sun" /></div></div> : null}
        {tab==='recast' && !edit.ready && <a href="#/settings?stage=image&advanced=1">Connect fal in AI Sources to use paid video editing</a>}
        <div className="rx-foot">{tab==='recast'?<><small>Paid fal edit · 3–10 sec MP4 or MOV · 720–2160 pixels on each side · 24–60 fps · 11 MB total</small><button type="button" className="md-rim" disabled={!edit.ready||edit.busy||!f.media} onClick={()=>f.media&&edit.run(f.media,{kind:'recast',prompt:extra,people})}><span>Remix</span></button></>:<><small>Local filter · {style}</small><button className="md-rim" disabled={!f.media||job.busy} onClick={()=>void render()}><span>Remix</span></button></>}</div>
      </div>
    </section>
    {(tab === 'recast' || edit.busy) && edit.status}
    {(tab === 'restyle' || job.busy) && job.status}
    <h2 className="rx-head">Try a style</h2>
    <div className="rx-looks" inert={job.busy || edit.busy}>{CARDS.map((names, i) => <LookCard key={names[0]} names={names} moves={i < MOVING} onUse={use} />)}</div>

  </AppPage>;
}

function Photo({index,person,change}:{index:number;person:Reference;change:(patch:Partial<Reference>)=>void}){
 const f=useFile(images);const url=useUrl(person.portrait?.blob);
 useEffect(()=>{if(f.media)change({portrait:f.media,agreed:false})},[f.media]);
 return <>
 {f.input}
 <button type="button" className="rx-photo" aria-label={`Add photo for person ${index+1}`} onClick={f.choose}>{url?<img alt="Selected" style={{height:45}} src={url}/>:<><i><Bust size={14}/></i>Add photo</>}</button>
 {person.portrait&&<label className="small" style={{gridColumn:"1 / -1"}}><input type="checkbox" checked={person.agreed??false} onChange={e=>change({agreed:e.target.checked})}/> I have permission to upload and use this portrait in the clip.</label>}
 </>
}

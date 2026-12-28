/** The left card: ways to say how the video should look. */
import type { BrandKit } from '@openheygen/contracts';
import { ChevronLeft, MonitorUp, Plus } from 'lucide-react';
import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { inspectClip, type Style, type Reference } from './style.ts';
import { useTask } from '../common/use-task.ts';
import { Photo, type PhotoName } from '../apps/photo.tsx';
import { Switch } from '../creative/drop.tsx';
import { lengthName, LENGTHS, STYLES, type PlanRequest } from './brief.ts';

type Part = 'Recreate' | 'Intros' | 'Captions' | 'Format' | 'Brand';
/** A tall part of a wide picture: the number is where its middle lies, in percent. */
const Tall = ({ of, at }: { of: PhotoName; at: number }) => <Photo of={of} style={{ objectPosition: `${at}% 50%` }} />;
const COVERS: Array<{ name: Part; of: PhotoName; at: number }> = [{ name: 'Intros', of: 'coffee', at: 24 }, { name: 'Captions', of: 'ocean', at: 10 }, { name: 'Format', of: 'maker', at: 48 }, { name: 'Brand', of: 'lens', at: 40 }];
const LINES: Record<Part, string> = { Recreate: 'Bring a clip you like and make it yours.', Intros: 'Choose what people see in the first seconds.', Captions: 'Choose how the spoken words are shown.', Format: 'Choose how the story is told, and how long.', Brand: 'Choose the colors and the logo to use.' };
type Tile = [name: string, of: PhotoName, at: number, look: number];
const TILES: Record<'Intros' | 'Captions', Tile[]> = {
  Intros: [['Rising title', 'maker', 48, 1], ['Quiet frame', 'lens', 42, 2], ['Paper label', 'presenter', 50, 3], ['Big stack', 'coffee', 32, 4], ['Deep water', 'ocean', 8, 2], ['Soft light', 'coffee', 78, 1], ['One question', 'presenter', 50, 4], ['Workshop door', 'maker', 12, 3], ['Slow reveal', 'ocean', 72, 2]],
  Captions: [['Highlighted words', 'presenter', 50, 4], ['Bottom line', 'maker', 48, 2], ['Marker', 'coffee', 32, 3], ['Large and centered', 'ocean', 72, 1], ['Two colors', 'maker', 70, 4], ['Paper', 'lens', 42, 2]],
};
interface LookProps { look: Style; patch: (value:Style)=>void; follow: (clip:Reference)=>void; style: PlanRequest['style']; seconds: number; onChange: (patch: Partial<PlanRequest>) => void; /** A script source is ready, so style and length count. */ writes: boolean; kits: BrandKit[]; kit: BrandKit | undefined; onKit: (id: string | null) => void }
export function Look(props: LookProps) {
  const { kit, onKit } = props;
  const [part, setPart] = useState<Part | null>(null); const card = useRef<HTMLElement>(null); const came = useRef<Part | null>(null);
  // The button that was pressed goes away, so the focus moves along: into the part, and back to its tile.
  useEffect(() => { if (part) card.current?.querySelector<HTMLElement>('.ag-back')?.focus({ preventScroll: true }); else if (came.current) card.current?.querySelector<HTMLElement>(`[data-part='${came.current}']`)?.focus({ preventScroll: true }); came.current = part; }, [part]);
  return <section ref={card} className="ag-look" aria-label="Add inspiration">{part ? <><button type="button" className="ag-back" onClick={() => setPart(null)}><ChevronLeft size={20} aria-hidden="true" />Back</button><h2>{part === 'Recreate' ? 'Recreate Video' : part}</h2><p className="ag-one">{LINES[part]}</p><Inside part={part} {...props} onKit={(id) => { onKit(id); setPart(null); }} /></>
    : <><h2 className="ag-first">Add inspiration</h2><p>Show how it should look, how it starts and which style it follows.</p><div className="ag-covers">
      <button type="button" className="ag-recreate" data-part="Recreate" onClick={() => setPart('Recreate')}><Plus size={32} strokeWidth={1.5} aria-hidden="true" /><b>Recreate</b><span>Start from<br />any clip.<br />Make it yours.</span></button>
      {COVERS.map(({ name, of, at }) => <button key={name} type="button" data-part={name} aria-label={name === 'Brand' ? `Brand system: ${kit?.name ?? 'None'}` : `${name}, explore`} onClick={() => setPart(name)}><Tall of={of} at={at} /><b>{name}</b><i>Explore</i></button>)}</div></>}</section>;
}
function Pick({ on, name, note, disabled, onClick, children, style }: { on: boolean; name: string; note?: string; disabled?: boolean; onClick: () => void; children?: ReactNode; style?: CSSProperties }) {
  return <button type="button" aria-pressed={on} disabled={disabled} title={note} style={style} onClick={onClick}>{children}<b>{name}</b></button>;
}
function Inside({ part, look, patch, follow, style, seconds, onChange, writes, kits, kit, onKit }: LookProps & { part: Part }) {
  const picker = useRef<HTMLInputElement>(null); const task = useTask();
  const read = (file?:File) => { if (file) void task.run(async ({signal}) => {
    const clip = await inspectClip(file,signal); signal.throwIfAborted(); follow(clip);
  }); };
  if (part === 'Recreate') return <div className="ag-inside">
    <input type="file" accept="video/*" ref={picker} hidden onChange={e=>{read(e.target.files?.[0]);e.target.value='';}} />
    <button type="button" className="ag-drop" disabled={task.busy} onClick={()=>picker.current?.click()} onDragOver={e=>e.preventDefault()} onDrop={e=>{e.preventDefault();read(e.dataTransfer.files[0]);}}>
      <i><MonitorUp size={32}/></i><b>{task.busy ? 'Reading locally…' : 'Add your inspiration video'}</b><span>Match shape, color and movement</span><em>Browse files</em><small>Six samples from the opening. The clip stays here.</small></button>
    {task.error && <p role="alert">{task.error}</p>}
    {look.clip && <p>Applied {look.clip.aspect} · {look.clip.seconds}s · {look.clip.color} · {look.clip.moving?'Zoom':'Still'}</p>}
    <h3>Or start from a clip here</h3><p>See what happens to a clip when another person speaks in it, step by step.</p><a className="ag-example" href="#/remix" aria-label="Open the remix app"><Photo of="maker" /></a></div>;
  if (part === 'Format') return <div className="ag-inside"><div className="ag-tiles">{STYLES.map((s, i) => <Pick key={s.id} on={s.id === style} name={s.name} note={s.guide} disabled={!writes} onClick={() => onChange({ style: s.id })}><Tall of={(['presenter', 'coffee', 'maker', 'ocean'] as const)[i]!} at={[50, 32, 48, 72][i]!} /></Pick>)}</div>
    <h3>Length</h3><Switch label="Length" value={seconds} onChange={(n) => onChange({ seconds: n })} options={LENGTHS.map((s) => ({ value: s, name: lengthName(s), label: lengthName(s).replace('seconds', 's').replace(/minutes?/, 'min'), disabled: !writes }))} />
    {writes ? null : <p>Format and length count once a script source writes the scenes. <a href="#/settings?stage=script">Choose one</a></p>}</div>;
  if (part === 'Brand') return <div className="ag-inside"><div className="ag-tiles"><Pick on={!kit} name="None" onClick={() => onKit(null)} />{kits.map((k) => <Pick key={k.id} on={k.id === kit?.id} name={k.name} onClick={() => onKit(k.id)} style={{ background: `linear-gradient(${[...k.colors, k.colors[0] ?? '#4e5666'].map((c, i, all) => `${c} ${(100 * i) / all.length}% ${(100 * (i + 1)) / all.length}%`).join(', ')})` }} />)}</div><p><a href="#/brand">Open brand systems</a></p></div>;
  return <div className="ag-inside"><div className="ag-tiles ag-tilt">{TILES[part].map(([name, of, at, tile]) => <button type="button" key={name} aria-pressed={(part==='Intros'?look.intro:look.captions)===name}
        onClick={()=>patch(part==='Intros'?{intro:look.intro===name?undefined:name}:{captions:look.captions===name?undefined:name})} aria-label={name} className={`ag-t${tile}`}><Tall of={of} at={at} /><b>{name}</b></button>)}</div></div>;
}

/** The choices around the idea: who speaks, in which shape, and small windows for more. */
import { Button, Modal } from '@openheygen/ui-theme';
import type { Aspect, Avatar, BrandKit, VoiceChoice } from '@openheygen/contracts';
import { ArrowUpRight, AudioLines, BookA, BookOpen, Check, ChevronDown, FolderOpen, Plus, Smartphone, Sparkles, Square, TextAlignStart, WandSparkles } from 'lucide-react';
import { useState, type ReactNode } from 'react';
import { Lying, Screen, Somebody } from '../../shell/icons.tsx';
import { AvatarPhoto, ChooseAvatar } from '../batch/choose.tsx';
import { useVoices, voiceChoice } from '../common/sources.tsx';
import { Drop, Item, type Sign } from '../creative/drop.tsx';

const tick = (on: boolean) => (on ? <Check className="ag-tick" size={16} aria-hidden="true" /> : null);
/** The window sits next to the button, so it has to stay outside of the form. */
export function AvatarPart({ avatars, value, onChange }: { avatars: Avatar[]; value: Avatar | undefined; onChange: (id: string | null) => void }) {
  const [open, setOpen] = useState(false);
  return <><button type="button" className="ag-chip ag-part ag-who" aria-label={`Avatar: ${value?.name ?? 'Choose later'}`} aria-haspopup="dialog" onClick={() => setOpen(true)}><i>{value ? <AvatarPhoto assetId={value.photoAssetId} /> : <Somebody size={16} aria-hidden="true" />}</i><b>{value?.name ?? 'Auto'}</b></button>
    <ChooseAvatar wide open={open} onClose={() => setOpen(false)} avatars={avatars} used={value ? [value.id] : []} onPick={(id) => { onChange(id); setOpen(false); }} onNone={value ? () => { onChange(null); setOpen(false); } : undefined} /></>;
}
export function VoicePart({ value, onChange }: { value: VoiceChoice | null; onChange: (v: VoiceChoice | null) => void }) {
  return <Drop label={`Voice: ${value?.name ?? 'Choose later'}`} className="ag-chip ag-voice" align="start" width={260} panel="dr-dark ag-voices" trigger={<><AudioLines size={16} aria-hidden="true" /><b>{value?.name ?? 'Auto'}</b></>}>{(close) => <Voices value={value} onPick={(v) => { onChange(v); close(); }} />}</Drop>;
}
/** Asks the chosen source for its voices only once the list is opened. */
function Voices({ value, onPick }: { value: VoiceChoice | null; onPick: (v: VoiceChoice | null) => void }) {
  const { source, voices, loading, error } = useVoices(); const id = source?.adapter.manifest.id;
  return <><Item on={!value} name="Auto" end={tick(!value)} onClick={() => onPick(null)} />
    {loading ? <p role="status">Getting the voice list</p> : error ? <p role="alert">{error}</p> : voices && !voices.length ? <p>This source has no voices.</p> : null}
    {id ? voices?.map((v) => { const on = v.id === value?.voiceId && id === value.providerId; return <Item key={v.id} on={on} name={v.name} end={tick(on)} onClick={() => onPick(voiceChoice(id, v))} />; }) : null}
    <Item href={id ? '#/voices' : '#/settings?stage=voice'} name={id ? 'Listen to voices' : 'Set up a voice source'} /></>;
}
const SHAPES: Array<{ value: Aspect | null; name: string; icon: Sign }> = [{ value: null, name: 'Auto', icon: Screen }, { value: '9:16', name: 'Portrait', icon: Smartphone }, { value: '16:9', name: 'Landscape', icon: Lying }, { value: '1:1', name: 'Square', icon: Square }];
export function ShapePart({ value, onChange }: { value: Aspect | null; onChange: (v: Aspect | null) => void }) {
  const { name } = SHAPES.find((s) => s.value === value) ?? SHAPES[0]!;
  return <Drop label={`Shape: ${name}`} className="ag-chip" width={128} panel="dr-dark" trigger={<><Screen /><b>{name}</b></>}>{(close) => SHAPES.map((s) => <Item key={s.name} on={s.value === value} icon={s.icon} name={s.name} end={tick(s.value === value)} onClick={() => { onChange(s.value); close(); }} />)}</Drop>;
}
export function FilmSwitch({ on, onChange }: { on: boolean; onChange: (on: boolean) => void }) { return <button type="button" role="switch" className="ag-film" aria-checked={on} aria-label="Cinematic" title="Use a gentle zoom and fade" onClick={() => onChange(!on)}>Cinematic<small>{on ? 'ON' : 'OFF'}</small></button>; }
export function MorePart({ children,attach,link }: { children: ReactNode;attach:(kind:string)=>void;link:()=>void }) {
  return <Drop label="Add more" className="ag-plus" box gap={4} width={145.7} panel="ag-more" trigger={<Plus size={18} aria-hidden="true" />}>{(close) => <><button type="button" onClick={()=>{close();attach('assets')}}><FolderOpen size={16}/>Assets</button><button type="button" onClick={()=>{close();attach('documents')}}><BookOpen size={16}/>Knowledge</button><button type="button" onClick={()=>{close();link()}}><ArrowUpRight size={16}/>Text link</button><a href="#/glossary"><BookA size={16} aria-hidden="true" />Glossary<ArrowUpRight size={16} aria-hidden="true" /></a>{children}</>}</Drop>;
}
export function ModePart({chat,choose}:{chat:boolean;choose:(value:boolean)=>void}) {
  const mode = chat ? 'Chat' : 'Auto-pilot';
  return <Drop label={'Way of working: ' + mode} className="ag-pill" above box width={201.7} panel="dr-dark ag-modes" trigger={<><WandSparkles size={16} aria-hidden="true" />{mode}<ChevronDown size={16} aria-hidden="true" /></>}>{(close) => <><Item on={chat} icon={TextAlignStart} name="Chat" note="Talk it through first." onClick={()=>{choose(true);close();}} /><Item on={!chat} icon={WandSparkles} name="Auto-pilot" note="Plan all scenes at once." onClick={()=>{choose(false);close();}} /></>}</Drop>;
}
/** Writes a first text into the field. That needs a script source, so without one it leads to the choice. */
export function WriterPart({ writes, busy, onWrite, enable }: { writes: boolean; busy: boolean; onWrite: (idea: string) => void; enable?: () => void }) {
  const [idea, setIdea] = useState('');
  return <Drop label="Script Writer" className="ag-pill" align="start" above gap={10} box width={400} panel="ag-writer" trigger={<><Sparkles size={16} fill="currentColor" aria-hidden="true" />Script Writer</>}>{(close) => <><label htmlFor="ag-idea">Describe your script</label>
    <textarea id="ag-idea" placeholder="A tour of our new workshop in five short scenes, for people who visit us the first time" value={idea} onChange={(e) => setIdea(e.target.value)} />
    {writes ? <button type="button" disabled={!idea.trim() || busy} onClick={() => { close(); onWrite(idea); }}>Generate</button>
      : enable ? <button type="button" disabled={busy} onClick={enable}>Turn off exact wording to use the writer</button>
      : <a href="#/settings?stage=script">Choose a script source first</a>}</>}</Drop>;
}


export function BriefOptions({kits,kit,onKit,notes,onNotes,attach,count,writes,disabled}:{
  kits:BrandKit[];kit?:BrandKit;onKit:(id:string|null)=>void;
  notes:string;onNotes:(text:string)=>void;attach:()=>void;count:number;writes:boolean;disabled:boolean;
}) {
  const [show,open]=useState(false);
  const [draft,edit]=useState('');
  return <div className="ag-options">
    {!!kits.length && <select className="ag-pill" aria-label="Brand system" value={kit?.id??''} disabled={disabled} onChange={e=>onKit(e.target.value || null)}>
      <option value="">{kits.length?'No brand':'Brand'}</option>
      {kits.map(b=><option value={b.id} key={b.id}>{b.name}</option>)}
    </select>}
    {!kits.length && <a href="#/brand">Add brand</a>}
    <button type="button" className="ag-pill" disabled={disabled} onClick={()=>{edit(notes);open(true);}}>{notes?'Edit instructions':'Instructions'}</button>
    <button type="button" className="ag-pill" disabled={disabled} onClick={attach}>Attach files{count?' ('+count+')':''}</button>
    <Modal title="Writing instructions" open={show} onClose={()=>open(false)}>
      <p>Tell the writer how the words should sound. Instructions stay separate from the narration.</p>
      {!writes && <p>Select a writer in <a href="#/settings?stage=script">AI Sources</a> and turn off exact wording to apply instructions.</p>}
      <textarea className="input" data-focus="" rows={5} maxLength={1000} aria-label="Writing instructions" value={draft} onChange={e=>edit(e.target.value)} />
      <Button variant="primary" type="button" onClick={()=>{onNotes(draft.trim());open(false);}}>Save instructions</Button>
    </Modal>
  </div>;
}

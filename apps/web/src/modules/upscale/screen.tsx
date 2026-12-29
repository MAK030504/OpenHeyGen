/** A drop area and three settings in one glass card. */
import { ArrowUp, Check, ChevronDown, Circle, Image, Sparkles, WandSparkles } from 'lucide-react';
import { useState, type ReactNode } from 'react';
import { CloudUp, Dial } from '../../shell/icons.tsx';
import {videos,images,useFile,useRender} from '../common/files.tsx';
import {convert,enlarge,dimensions} from '../common/convert.ts';
import { Float } from '../common/float.tsx';
import { Halo, Note, RimButton, Switch } from '../common/parts.tsx';
import { AppPage } from '../frame.tsx';
import './upscale.css';

const MODELS = [
  { name: 'High detail upscaler', tag: 'Precise', text: 'Lanczos 3 with fine edge sharpening.', max: '4K' },
  { name: 'Quick upscaler', tag: 'Fast', text: 'Fast Hamming resampling.', max: '4K' },
  { name: 'All-round upscaler', tag: 'Standard', text: 'Magic Kernel Sharp for photos up to 8K.', max: '8K' },
];
const SIZES = ['Original size', '1080p', '4K', '8K'];
const words = (list: string[]) => list.map((value) => ({ value }));
const Mark = ({ on }: { on: boolean }) => (on ? <Check size={14} aria-hidden="true" /> : <Circle className="up-dot" size={14} fill="currentColor" aria-hidden="true" />);
const chip = (icon: ReactNode, text: string) => <>{icon}{text}<ChevronDown size={10} strokeWidth={3} aria-hidden="true" /></>;

export default function UpscaleScreen() {
  const [model, setModel] = useState(MODELS[0]!); const [sharp, setSharp] = useState('3'); const [rate, setRate] = useState('Original'); const [slow, setSlow] = useState('Off'); const [size, setSize] = useState('4K'); const f=useFile(images+','+videos),job=useRender();
 const enhance=()=>job.render(async(signal,tick)=>{
 const media=f.media!;
 if(!media.video)return enlarge(media,size,MODELS.indexOf(model),Number(sharp),signal);
 return convert(media,{...dimensions(media,size),rate:Number(rate)||undefined,slow:parseInt(slow)||1,filter:`contrast(${1+Number(sharp)*[.025,.012,.018][MODELS.indexOf(model)]!})`},signal,tick);
 });
  return <AppPage title="Upscale Images and Videos" className="md"><p className="md-sub">Give your pictures and videos a finer, larger look.</p><Halo y={344} />
    <section className="md-cardglass up-card" aria-label="Upscale">
      <div className="pg-row"><a href="#/imagine?kind=enhance">Enhance a photo online</a><a href="#/imagine?kind=upscale">Upscale video online</a><a href="#/rates">Compare rates</a></div>
      {f.input}
      {f.media?<div {...f.drop}><div className="pg-row">{f.media.name} · {f.media.width} × {f.media.height}<button className="md-btn" onClick={f.reset}>Replace</button></div>{f.media.video?<video className="mg-preview" src={f.url} controls/>:<img className="mg-preview" src={f.url} alt="Original"/>}</div>:<div className="up-drop" {...f.drop}><CloudUp size={32} aria-hidden="true" /><button onClick={f.choose} className="up-add">Choose a picture or clip to improve</button><p>Old family photos, soft phone clips and small web pictures</p><button onClick={f.library} className="md-glass up-library"><Image size={16} aria-hidden="true" />Choose from library</button></div>}
      <div className="up-foot">
        <Float label={`Model: ${model.name}`} name="Model" width={400} above className="up-chip" panel="up-panel" trigger={chip(<Sparkles size={14} aria-hidden="true" />, model.name)}>{() => <>
          <h2>Upscale</h2><div role="radiogroup" aria-label="Upscale">{MODELS.map((m) => <button key={m.name} type="button" role="radio" aria-checked={m === model} onClick={() => { setModel(m); if (m.max === '4K' && size === '8K') setSize('4K'); }}><Mark on={m === model} /><span><b>{m.name}<em>{m.tag}</em></b><small>{m.text}</small></span><small className="up-max">Up to {m.max}</small></button>)}</div>
          <div className="up-sharp"><h3>Sharpness</h3><Switch label="Sharpness" className="md-switch-s" value={sharp} onChange={setSharp} options={words(['1', '2', '3', '4', '5'])} /><p>A low number keeps the picture soft.</p></div></>}</Float>
        <Float name="Frame rate" width={360} above className="up-chip" panel="up-panel" trigger={chip(<Dial size={14} aria-hidden="true" />, 'Frame rate')}>{() => <div className="up-rates"><h3>Frame rate</h3><Switch label="Frame rate" className="md-switch-s" value={rate} onChange={setRate} options={words(['Original', '60', '120', '240'])} /><h3>Slow motion</h3><Switch label="Slow motion" className="md-switch-s" value={slow} onChange={setSlow} options={words(['Off', '2×', '4×', '8×', '16×'])} /></div>}</Float>
        <Float label={`Resolution: ${size}`} name="Resolution" width={360} above className="up-chip" panel="up-panel" trigger={chip(<WandSparkles size={14} aria-hidden="true" />, size)}>{() => <><h2>Resolution</h2><div role="radiogroup" aria-label="Resolution">{SIZES.map((s) => { const off = s === '8K' && model.max === '4K'; return <button key={s} type="button" role="radio" aria-checked={s === size} disabled={off} onClick={() => setSize(s)}><Mark on={s === size} /><span><b>{s}</b>{off ? <small className="up-why">Up to 4K with this upscaler</small> : null}</span></button>; })}</div></>}</Float>
        <button type="button" className="md-rim up-go" disabled={!f.media||job.busy} onClick={()=>void enhance()}><span>Enhance<ArrowUp size={16} aria-hidden="true" /></span></button>
      </div>
    </section>
    <p className="mg-hint">Local resampling and sharpening. Video uses WebM, contrast enhancement and up to 4K. Slow motion removes audio. Frame rate settings apply to video only.</p>{job.status}
  </AppPage>;
}

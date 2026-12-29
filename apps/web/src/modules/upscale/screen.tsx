import { ExampleFile } from '../common/example-file.tsx';
/** A drop area and three settings in one glass card. */
import { ArrowUp, Check, ChevronDown, Circle, Image, Sparkles, WandSparkles } from 'lucide-react';
import { useMemo, type ReactNode } from 'react';
import { CloudUp, Dial } from '../../shell/icons.tsx';
import {videos,images,useFile,useRender,type Media} from '../common/files.tsx';
import {convert,enlarge,dimensions} from '../common/convert.ts';
import {EditBar,OpenEdit,useEdits} from '../common/edits.tsx';
import {enhanceDetail,outputSize,sizeError} from './detail.ts';
import {processFrames} from '../common/process-frames.ts';
import credits from '../common/vision.LICENSE.txt?url';
import { Float } from '../common/float.tsx';
import { Halo, Switch } from '../common/parts.tsx';
import { AppPage } from '../frame.tsx';
import './upscale.css';

const MODELS = [
  { name: 'High detail upscaler', tag: 'Precise', text: 'Keep edges crisp on photos.', max: '4K' },
  { name: 'Quick upscaler', tag: 'Fast', text: 'Resize quickly with gentle sharpening.', max: '4K' },
  { name: 'All-round upscaler', tag: 'Standard', text: 'Balanced detail for large pictures.', max: '8K' },
  { name: 'Neural detail', tag: 'Local AI', text: 'Restore fine detail on photos and video. Downloads 240 KB once.', max: '3×' },
];
const initial = {index:0,sharp:'3',contrast:'Auto',rate:'Original',slow:'Off',size:'4K',blend:false};
type Draft = {media:Media; settings:typeof initial};
const SIZES = ['Original size', '1080p', '4K', '8K'];
const words = (list: string[]) => list.map((value) => ({ value }));
const Mark = ({ on }: { on: boolean }) => (on ? <Check size={14} aria-hidden="true" /> : <Circle className="up-dot" size={14} fill="currentColor" aria-hidden="true" />);
const chip = (icon: ReactNode, text: string) => <>{icon}{text}<ChevronDown size={10} strokeWidth={3} aria-hidden="true" /></>;

export default function UpscaleScreen() {
  const f=useFile(images+','+videos);
  const {media}=f;
  const edits=useEdits(initial);
  const {patch,value}=edits;
  const {index,sharp,contrast,rate,slow,size:requested,blend}=value;
  const model=MODELS[index]!, neural=index===3;
  const sizes=neural ? ['2×','3×','1080p','4K','8K'] : SIZES;
  const issue=(choice:string)=>choice==='8K' && model.max==='4K' ? 'Up to 4K with this upscaler'
    : f.media ? sizeError(f.media,choice,neural) : '';
  const size = !issue(requested) ? requested : sizes.findLast(s => !issue(s)) ?? requested;
  const output=media && outputSize(media,size);
  const revision=useMemo(()=>({media,value}),[media,value]);
  const job=useRender('Enhanced result', revision);
  const enhance=()=>job.render(async(signal,tick)=>{
    if (!media) throw Error('Choose a picture or clip first.');
    if (issue(size)) throw Error(issue(size));
    const options={size,rate:Number(rate)||undefined,slow:parseInt(slow)||1,sharp:Number(sharp),interpolate:blend};
    if (neural) return enhanceDetail(media,options,signal,tick);
    if (!media.video) return enlarge(media,size,index,Number(sharp),signal);
    const boost=contrast==='Auto' ? Number(sharp)*[.025,.012,.018][index]! : parseInt(contrast)/100;
    const params={...dimensions(media,size),...options,filter:boost ? `contrast(${1+boost})` : undefined};
    if (!blend) return convert(media,params,signal,tick);
    return processFrames(media,params,async(source,target)=>{
      if (params.filter && !('filter' in target)) throw Error('Choose zero contrast or use a browser with video filter support.');
      target.filter=params.filter ?? 'none';
      target.drawImage(source,0,0,params.width,params.height);
    },signal,tick);
  });
  return <AppPage title="Upscale Images and Videos" className="md"><p className="md-sub">Make a small photo or video larger and bring out fine detail.</p><Halo y={344} />
    {!f.media && <div className="pg-row"><ExampleFile load={f.load} photo/><ExampleFile load={f.load}/></div>}
    {!f.media && <OpenEdit<Draft> id="upscale" load={async ({media,settings})=>{
      await f.load(media.blob,media.name);
      edits.reset({...initial,...settings});
    }}/>}
    <section inert={job.busy} className="md-cardglass up-card" aria-label="Upscale">
      <div className="pg-row"><a href="#/imagine?kind=enhance">Enhance a photo online</a><a href="#/imagine?kind=upscale">Upscale video online</a><a href="#/rates">Compare rates</a></div>
      {f.input}
      {media ? <div {...f.drop}>
        <div className="pg-row">{media.name} · {media.width} × {media.height}
          <button className="md-btn" onClick={f.reset}>Replace</button>
        </div>
        {f.url && (media.video ? <video className="mg-preview" src={f.url} controls/> : <img className="mg-preview" src={f.url} alt="Original"/>)}
      </div> : <div className="up-drop" {...f.drop}>
        <CloudUp size={32} aria-hidden="true" /><button onClick={f.choose} className="up-add">Choose a picture or clip to improve</button>
        <p>Old family photos, soft phone clips and small web pictures</p>
        <button onClick={f.library} className="md-glass up-library"><Image size={16} aria-hidden="true" />Choose from library</button>
      </div>}
      <div className="up-foot">
        <Float label={`Model: ${model.name}`} name="Model" width={400} above className="up-chip" panel="up-panel" trigger={chip(<Sparkles size={14} aria-hidden="true" />, model.name)}>{() => <>
          <h2>Upscale</h2><div role="radiogroup" aria-label="Upscale">{MODELS.map((m) => <button key={m.name} type="button" role="radio" aria-checked={m === model} onClick={() => { patch({index:MODELS.indexOf(m),size:m.max==='3×' ? '2×' : neural||m.max==='4K' && size==='8K' ? '4K' : size}); }}><Mark on={m === model} /><span><b>{m.name}<em>{m.tag}</em></b><small>{m.text}</small></span><small className="up-max">Up to {m.max}</small></button>)}</div>
          {media?.video && !neural ? <div className="up-sharp"><h3>Contrast</h3>
            <Switch label="Contrast" className="md-switch-s" value={contrast} onChange={contrast=>patch({contrast})} options={words(['Auto','0%', '3%', '5%', '8%', '12%'])} />
            {contrast==='Auto' && <>
              <p>Automatic contrast uses the selected model and strength.</p>
              <Switch label="Strength" className="md-switch-s" value={sharp} onChange={sharp=>patch({sharp})} options={words(['1', '2', '3', '4', '5'])} />
            </>}
          </div> : <div className="up-sharp"><h3>Sharpness</h3>
            <Switch label="Sharpness" className="md-switch-s" value={sharp} onChange={sharp=>patch({sharp})} options={words(['1', '2', '3', '4', '5'])} />
            <p>A low number keeps the picture soft.</p>
          </div>}</>}</Float>
        {f.media?.video && <Float name="Frame rate" width={360} above className="up-chip" panel="up-panel" trigger={chip(<Dial size={14} aria-hidden="true" />, 'Frame rate')}>{() => <div className="up-rates"><h3>Frame rate</h3><Switch label="Frame rate" className="md-switch-s" value={rate} onChange={rate=>patch({rate,blend:rate==='Original'?false:blend})} options={words(['Original', '60', '120', '240'])} /><label style={{display:'block',marginTop:12}}><input type="checkbox" checked={blend} onChange={e=>patch({blend:e.target.checked,rate:e.target.checked&&rate==='Original'?'60':rate})}/> Blend adjacent frames</label>
          <p>Higher rates repeat frames unless you enable blending. Original keeps the source frames. Slow motion exports without sound.</p><h3>Slow motion</h3><Switch label="Slow motion" className="md-switch-s" value={slow} onChange={slow=>patch({slow})} options={words(['Off', '2×', '4×', '8×', '16×'])} /></div>}</Float>}
        <Float label={`Resolution: ${size}`} name="Resolution" width={360} above className="up-chip" panel="up-panel" trigger={chip(<WandSparkles size={14} aria-hidden="true" />, size)}>{() => <><h2>Resolution</h2><div role="radiogroup" aria-label="Resolution">{sizes.map((s) => { const off = issue(s); return <button key={s} type="button" role="radio" aria-checked={s === size} disabled={!!off} onClick={() => patch({size:s})}><Mark on={s === size} /><span><b>{s}</b>{off ? <small className="up-why">{off}</small> : null}</span></button>; })}</div></>}</Float>
        <button type="button" className="md-rim up-go" disabled={!f.media||job.busy||!!issue(size)} onClick={()=>void enhance()}><span>Enhance<ArrowUp size={16} aria-hidden="true" /></span></button>
      </div>
    </section>
    {f.media && <EditBar edits={edits} disabled={job.busy} id="upscale" data={{media:f.media,settings:value}}/>}
    {issue(size) ? <p className="mg-hint" role="alert">{issue(size)}</p> : output &&
      <p className="mg-hint" role="status">Output · {output.width} × {output.height} · {media?.video ?
        'WebM · '+(rate==='Original'?'Source frames':rate+' fps')+' · '+(slow==='Off'?'Keeps the source audio':slow+' slower, without sound')+(blend?' · Frame blending':'') : 'PNG · '+model.name}</p>}
    {neural && <p className="mg-hint">Neural detail processes each frame here. The first use downloads a 240 KB model. Your files stay on this device. <a href={credits} download="vision.LICENSE.txt">Credits</a></p>}
    {job.status}
  </AppPage>;
}

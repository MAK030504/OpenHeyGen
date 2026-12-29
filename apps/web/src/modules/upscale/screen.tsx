import { ArrowUp, Check, ChevronDown, Circle, Image, Sparkles, WandSparkles } from 'lucide-react';
import { useMemo, useState, type ReactNode } from 'react';
import { CloudUp, Dial } from '../../shell/icons.tsx';
import { videos, images, useFile, useRender } from '../common/files.tsx';
import { convert, enlarge, dimensions } from '../common/convert.ts';
import { Float } from '../common/float.tsx';
import { Halo, Switch } from '../common/parts.tsx';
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
  const [model, setModel] = useState(MODELS[0]!);
  const [sharp, setSharp] = useState('3');
  const [contrast, setContrast] = useState('5%');
  const [rate, setRate] = useState('Original');
  const [slow, setSlow] = useState('Off');
  const [requested, setSize] = useState('4K');
  const f = useFile(images + ',' + videos);
  const { media } = f;
  const options = SIZES.map(size => {
    const output = media && dimensions(media, size);
    const reason = media?.video && output && (size === '8K' || output.width * output.height > 3840 * 2160)
      ? 'Video is limited to the pixel count of a 4K frame.'
      : !media?.video && model.max === '4K' && size === '8K' ? 'Choose the all-round upscaler for 8K.' : '';
    return { size, output, reason };
  });
  const selected = options.find(o => o.size === requested && !o.reason) ??
    options.findLast(o => o.size !== '8K' && !o.reason)!;
  const revision = useMemo(() => ({media, model, sharp, contrast, rate, slow, size: selected.size}),
    [media, model, sharp, contrast, rate, slow, selected.size]);
  const job = useRender('Last export', revision);
  const enhance = () => job.render(async (signal, tick) => {
    if (!media || !selected.output) throw Error('Choose a picture or clip first.');
    if (!media.video) return enlarge(media, selected.size, MODELS.indexOf(model), Number(sharp), signal);
    return convert(media, {
      ...selected.output, rate: Number(rate) || undefined, slow: parseInt(slow) || 1,
      filter: contrast === '0%' ? undefined : `contrast(${1 + parseInt(contrast) / 100})`,
    }, signal, tick);
  });
  return <AppPage title="Upscale Images and Videos" className="md">
    <p className="md-sub">Resize a photo or video and adjust sharpness or contrast on this device.</p><Halo y={344} />
    <section className="md-cardglass up-card" aria-label="Upscale" inert={job.busy}>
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
        {media?.video ? <>
          <Float name="Contrast" width={320} above className="up-chip" panel="up-panel"
            trigger={chip(<Sparkles size={14}/>, 'Contrast +' + contrast)}>{() =>
            <div className="up-sharp"><h3>Contrast</h3>
              <Switch label="Contrast" className="md-switch-s" value={contrast} onChange={setContrast} options={words(['0%', '3%', '5%', '8%', '12%'])} />
            </div>}
          </Float>
          <Float name="Frame rate" width={360} above className="up-chip" panel="up-panel"
            trigger={chip(<Dial size={14}/>, 'Frame rate')}>{() => <div className="up-rates">
            <h3>Output frames per second</h3>
            <Switch label="Frame rate" className="md-switch-s" value={rate} onChange={setRate} options={words(['Original', '60', '120', '240'])} />
            <h3>Slow motion</h3>
            <Switch label="Slow motion" className="md-switch-s" value={slow} onChange={setSlow} options={words(['Off', '2×', '4×', '8×', '16×'])} />
            <p className="small muted">Higher rates repeat frames. Original keeps the source frames and spaces them out for slow motion.</p>
          </div>}</Float>
        </> : media && <Float label={`Model: ${model.name}`} name="Model" width={400} above className="up-chip" panel="up-panel"
          trigger={chip(<Sparkles size={14}/>, model.name)}>{() => <>
          <h2>Upscale</h2><div role="radiogroup" aria-label="Upscale">{MODELS.map(m =>
            <button key={m.name} type="button" role="radio" aria-checked={m === model} onClick={() => setModel(m)}>
              <Mark on={m === model} /><span><b>{m.name}<em>{m.tag}</em></b><small>{m.text}</small></span>
              <small className="up-max">Up to {m.max}</small>
            </button>)}</div>
          <div className="up-sharp"><h3>Sharpness</h3>
            <Switch label="Sharpness" className="md-switch-s" value={sharp} onChange={setSharp} options={words(['1', '2', '3', '4', '5'])} />
            <p>A low number keeps the picture soft.</p>
          </div>
        </>}</Float>}
        {media && <Float label={`Resolution: ${selected.size}`} name="Resolution" width={360} above className="up-chip" panel="up-panel"
          trigger={chip(<WandSparkles size={14}/>, selected.size)}>{() => <>
          <h2>Resolution</h2><div role="radiogroup" aria-label="Resolution">{options.map(({size, reason}) =>
            <button key={size} type="button" role="radio" aria-checked={size === selected.size} disabled={!!reason} onClick={() => setSize(size)}>
              <Mark on={size === selected.size} /><span><b>{size}</b>{reason && <small className="up-why">{reason}</small>}</span>
            </button>)}</div>
        </>}</Float>}
        <button type="button" className="md-rim up-go" disabled={!media || job.busy} onClick={() => void enhance()}><span>Enhance<ArrowUp size={16} aria-hidden="true" /></span></button>
      </div>
    </section>
    {media && selected.output && <p className="mg-hint" role="status">
      {selected.output.width} × {selected.output.height} · {media.video
        ? `WebM · ${rate === 'Original' ? 'Source frames' : rate + ' fps'}${slow === 'Off' ? '' : ' · ' + slow + ' slower, without sound'}`
        : 'PNG · ' + model.name}
    </p>}
    {job.status}
  </AppPage>;
}

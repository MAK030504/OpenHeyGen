import { Button } from '@openheygen/ui-theme';
import { useUrl } from '../../modules/common/files.tsx';
import type { DubOptions } from './dubbing.ts';
import { tracks } from './dub-mix.ts';
import notice from './vendor/audio-wav.LICENSE.txt?url';

type Props = {
  options: DubOptions; update: (change:Partial<DubOptions>) => void;
  disabled:boolean; fail:(message:string)=>void;
};

function Sound({file, title}:{file:File; title:string}) {
  const src = useUrl(file);
  return <>
    <span style={{overflowWrap:'anywhere'}}>{file.name}</span>
    <audio src={src || undefined} controls preload="metadata" aria-label={title+' preview'} style={{maxWidth:'100%'}}/>
  </>;
}

export function BackgroundAudio({ options, update, disabled, fail }: Props) {
  return <details>
    <summary>Background audio · {tracks.filter(t => options[t.kind]).length} of 2 tracks</summary>
    <p className="small muted">Add separate tracks you have permission to use. Each starts at zero and ends with the file or video. The original soundtrack is replaced, including any voices or music mixed into it.</p>
    {tracks.map(({kind, level, title, initial}) => {
      const file = options[kind];
      const value = Math.round((options[level] ?? initial)*100);
      return <div key={kind} className="pg-row" style={{marginBlock:12}}>
        <label className="btn pg-file">{file?'Replace':'Add'} {title.toLowerCase()}
          <input className="sr-only" type="file" accept="audio/*" disabled={disabled}
            onChange={e=>{
              const audio = e.target.files?.[0];
              e.target.value = '';
              if (!audio) return;
              if (!audio.type.startsWith('audio/') || !audio.size || audio.size > 64*1024**2)
                return fail('Choose a playable audio file under 64 MB.');
              update({[kind]:audio});
            }}/>
        </label>
        {file && <>
          <Sound file={file} title={title}/>
          <label>{title} volume · {value}%
            <input type="range" min={0} max={100} step={1} value={value} disabled={disabled}
              onChange={e=>update({[level]:Number(e.target.value)/100})}/>
          </label>
          <Button variant="quiet" disabled={disabled} onClick={()=>update({[kind]:undefined})}>Remove {title.toLowerCase()}</Button>
        </>}
      </div>;
    })}
    <a className="small muted" href={notice} download="audio-wav.LICENSE.txt">WAV encoder license</a>
  </details>;
}

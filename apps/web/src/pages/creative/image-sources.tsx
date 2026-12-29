import {money} from '../common/format.ts';
import {Check,ChevronDown} from 'lucide-react';
import {modelLabel} from '../../lib/device.ts';
import {useApp} from '../../services.tsx';
import {Drop} from './drop.tsx';
import {Mark} from './models.tsx';

export function ImageSources({pixel,onPixel}:{pixel:boolean;onPixel:(value:boolean)=>void}) {
  const app=useApp();
  const source=app.bound('image');
  const local=app.providers.find(p=>p.imageRunner && !p.imageRunner.keyVariable);
  const pair=app.credentialsFor(local?.manifest.id??'');
  const paid=app.providers.filter(p=>p.image && p.manifest.location==='remote' && app.isReady(p));
  const device=app.device;
  const models=local && device?.comfy && pair.token && pair.origin ? device.models : [];
  const selected=!pixel && source?.adapter===local ? pair.model : '';
  const name=pixel?'Mini Pixel Art · Free':selected?modelLabel(selected):source?.adapter.manifest.name??'Set up an image source';
  const select=(image:string)=>{
    app.updateSettings({sources:{...app.settings.sources,image}});
    onPixel(false);
  };
  function selectLocal(model:string){
    if(!device || !pair.token || !pair.origin || !local || !models.includes(model))return;
    app.connectDevice(device,{token:pair.token,origin:pair.origin},model);
    select(local.manifest.id);
  }
  return <div className="cr-source">
    <a className="cr-model" href="#/settings?stage=image"><Mark look={pixel?'green':'blue'} size={16}/><b>{name}</b></a>
    <Drop label="Choose an image model" className="cr-source-open" align="end" width={420} box
      panel="cm cm-list-image" trigger={<ChevronDown size={15}/>}>
      {close=><>
        <h2>Image models</h2>
        <div className="cm-scroll">
          <div>
            <h3>In this browser</h3>
            <button type="button" aria-pressed={pixel} onClick={()=>{onPixel(true);close();}}>
              <Mark look="green" size={16}/><span><b>Mini Pixel Art</b><small>Free · 16 × 16 · 36 MB on first use</small></span>
              {pixel && <Check size={16}/>}
            </button>
          </div>
          {!!models.length && <div>
            <h3>On this computer</h3>
            {models.map(model=>{
              const restricted=device?.manualOptions?.some(p=>p.name===model) || /^(sd_xl_base_1\.0|v1-5-pruned-emaonly)\.safetensors$/i.test(model);
              return <button type="button" key={model} aria-pressed={selected===model} onClick={()=>{selectLocal(model);close();}}>
                <Mark look="blue" size={16}/><span><b>{modelLabel(model)}</b><small>Installed · {restricted?'Usage restrictions':'Uses your hardware'}</small></span>
                {selected===model && <Check size={16}/>}
              </button>;
            })}
          </div>}
          {!!paid.length && <div>
            <h3>Connected accounts</h3>
            {paid.map(p=><button type="button" key={p.manifest.id} aria-pressed={!pixel && source?.adapter===p} onClick={()=>{select(p.manifest.id);close();}}>
              <Mark look="amber" size={16}/><span><b>{p.manifest.name}</b><small>{money(p.image!.estimate())}</small></span>
              {!pixel && source?.adapter===p && <Check size={16}/>}
            </button>)}
          </div>}
        </div>
        <a className="cr-source-setup" href="#/imagine?kind=image" onClick={close}>Browse online models</a>
        <a className="cr-source-setup" href="#/rates" onClick={close}>Compare rates</a>
        <a className="cr-source-setup" href="#/settings?stage=image" onClick={close}>Set up more image models</a>
      </>}
    </Drop>
  </div>;
}

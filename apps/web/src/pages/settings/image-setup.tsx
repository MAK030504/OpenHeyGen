import { GenerationSetup } from './generation.tsx';
import type { ImageModel, ImageRunnerStatus } from '@openheygen/contracts';
import { BRAND, BrandMark, Button, Notice } from '@openheygen/ui-theme';
import { ArrowRight, Check, ChevronDown, Download, Laptop, Sparkles } from 'lucide-react';
import { useEffect, useState } from 'react';
import { automaticImage, installed, launched, modelLabel } from '../../lib/device.ts';
import { go } from '../../router.ts';
import { useApp } from '../../services.tsx';
import { useTask } from '../common/use-task.ts';
import './settings.css';

export function DownloadModel({pick,busy,install}:{
  pick:ImageModel; busy:boolean; install:(accepted:boolean)=>void;
}) {
  const [approved,setApproved] = useState(false);
  const free = automaticImage(pick);
  if (pick.id==='z-image' && !free) return <Notice tone="warn">The model details changed. Update the local app and check again.</Notice>;
  return <div className="qs-download">
    <strong>{modelLabel(pick.name)} · {pick.gb} GB</strong>
    <a href={pick.url} target="_blank" rel="noreferrer">{free?'Free to use':'Manual only · Usage restrictions'} · {pick.license}</a>
    {!free && <label className="qs-check">
      <input type="checkbox" checked={approved} disabled={busy} onChange={e=>setApproved(e.target.checked)}/>
      I accept the model license and download size.
    </label>}
    <Button variant={free?'primary':'default'} disabled={busy || (!free && !approved)} onClick={()=>install(!free && approved)}>
      <Download size={16}/>Download model
    </Button>
  </div>;
}

export function ProviderStart() {
  const names=useApp().providers.filter(p=>p.imageRunner?.keyVariable)
    .map(p=>p.manifest.name.replace(' via image runner',''));
  const choices=new Intl.ListFormat('en',{type:'disjunction'}).format(names);
  return <p>On your computer, check the unzipped OpenHeyGen folder for <strong>Start with provider</strong>.
    Older downloads may lack this shortcut. If you see it, open it.
    Use the arrow keys to pick {choices || 'your provider'} and press Enter. Paste your key in the hidden prompt.
    Keep that window open for this session. Your provider may charge for each image.</p>;
}

function modelChoices(device:ImageRunnerStatus) {
  const picks = [device.recommendation,...(device.manualOptions ?? [])];
  return picks.filter((p,i): p is ImageModel => !!p && picks.findIndex(r=>r?.id===p.id)===i);
}
function canInstall(device:ImageRunnerStatus,pick:ImageModel) {
  return device.comfy && device.diskGB!==null && device.diskGB>=Math.ceil(pick.gb)+1 && !pick.installed;
}
const DESKTOP_POLLS = 30;
function deviceGuidance(device:ImageRunnerStatus,canLaunch:boolean) {
  if (!device.comfy && device.desktop) {
    if (device.desktop==='install') return <>Install <a href="https://www.comfy.org/download" target="_blank" rel="noreferrer">ComfyUI</a>, open it and finish setup. Then check again.</>;
    if (device.desktop==='restart') return 'Close and reopen OpenHeyGen to connect to ComfyUI.';
    if (device.desktop==='start' && canLaunch) return 'Start ComfyUI to use full-size image models on this computer.';
    if (device.desktop==='opening' && canLaunch) return 'ComfyUI is taking longer than expected. Finish any setup in its window, then check again.';
    return 'Open ComfyUI separately on this computer, then check again.';
  }
  if (!device.comfy) return <>Open <a href="https://www.comfy.org/download" target="_blank" rel="noreferrer">ComfyUI</a> on this computer, then check again. You can still edit videos in your browser.</>;
  if (device.diskGB===null) return 'The app could not find a place to save a model. Reopen the local app after opening ComfyUI, or check Advanced.';
  if (device.diskGB<14) return 'Free up at least 14 GB of space for the recommended model, then check again.';
  return 'No automatic match for this computer. Choose a model manually or use the browser tools.';
}

/** Only explicit choices can trigger installation. Status polling never resubmits the download. */
export function ImageSetup({first=false,advanced}:{first?:boolean; advanced:()=>void}) {
  const app = useApp();
  const {device,settings} = app;
  const local = app.providers.find(p=>p.imageRunner && !p.imageRunner.keyVariable);
  const saved = app.credentialsFor(local?.manifest.id ?? '');
  const launcher = launched();
  const pair = saved.token ? {token:saved.token, origin:saved.origin!} : launcher;
  const canLaunch = !!launcher && pair?.token===launcher.token && pair.origin===launcher.origin && !!local?.imageRunner?.startDesktop;
  const source = app.bound('image');
  const provider = source?.adapter.imageRunner?.keyVariable ? source.adapter.manifest.name.replace(' via image runner','') : '';
  const active = source && source.adapter===local ? saved.model : '';
  const [mode,choose] = useState<'auto'|'manual'>();
  const [message,say] = useState('');
  const [target,track] = useState('');
  const [attempts,countPolls] = useState(0);
  const task = useTask();
  const pick = device?.recommendation;
  const busy = task.busy || app.checking;
  const manual = mode==='manual';
  const showDetails = !first || mode || device?.installing;
  const opening = !!showDetails && canLaunch && !device?.comfy && device?.desktop==='opening' && attempts<DESKTOP_POLLS && !task.error;
  const locked = busy || !!device?.installing || opening;

  function activate(status:ImageRunnerStatus,name:string) {
    if (!pair || !local || !name || !status.comfy || !status.models.includes(name)) return;
    app.connectDevice(status,pair,name);
    app.updateSettings({sources:{...settings.sources,image:local.manifest.id}});
    say(modelLabel(name)+' selected for image creation.');
    if (first) go('creative/image');
  }
  function check(action:'auto'|'poll'|'download'|'start'|'desktop',offer?:ImageModel,accepted=false) {
    say('');
    if (!pair || !local?.imageRunner) {
      say('No local model is connected for this task. You can still use the browser tool below.');
      return;
    }
    const runner = local.imageRunner;
    if (action!=='desktop') countPolls(0);
    const requested = action==='download' ? offer?.name : action==='poll' ? target : '';
    void task.run(async ({signal})=>{
      const ctx = {credentials:{...pair},signal};
      if (action==='start') {
        if (!canLaunch || !runner.startDesktop || device?.desktop!=='start' || device.comfy || locked) return;
        await runner.startDesktop(ctx);
        signal.throwIfAborted();
        app.connectDevice({...device,desktop:'opening'},pair,saved.model);
        return;
      }
      if (action==='download') {
        if (!offer || !device || !canInstall(device,offer) || (!automaticImage(offer) && !accepted)) return;
        await runner.install(offer.id,accepted,ctx);
        track(offer.name);
      }
      const status = await runner.status(ctx);
      signal.throwIfAborted();
      if (action==='desktop') countPolls(n=>n+1);
      if (!status.installing) {
        track('');
        const wanted = requested ? status.models.includes(requested) && status.comfy ? requested : '' : installed(status);
        if (wanted && (action==='auto' || !status.error) && !(action==='desktop' && manual)) return activate(status,wanted);
        if (!status.error && status.comfy) {
          const choice = status.recommendation;
          say(manual && action==='desktop' ? 'Choose an image model below.' : choice && automaticImage(choice) && canInstall(status,choice)
            ? 'This model fits your computer. Download it once to start.'
            : 'No installed image model is ready.');
        }
      }
      app.connectDevice(status,pair,saved.model);
    });
  }
  useEffect(()=>{
    if (!opening || busy || device?.installing) return;
    const timer = window.setTimeout(()=>check('desktop'),2000);
    return ()=>window.clearTimeout(timer);
  },[device,opening,busy,attempts]);
  useEffect(()=>{
    if (!device?.installing || busy || task.error) return;
    const timer = window.setTimeout(()=>check('poll'),1500);
    return ()=>window.clearTimeout(timer);
  },[device,busy,task.error,target]);

  return <section className="qs-main">
    <span className="qs-state"><Laptop size={17}/>{app.checking?'Checking your computer…':device?'Connected to this computer':'In your browser'}</span>
    <div className="pg-row"><a href="#/imagine?kind=image">Browse online models</a><a href="#/rates">Compare rates</a></div>
    {first && provider ? <h1>Use {provider} for images?</h1> : first ? <h1>Which image model would you like to use?</h1> : <h2>Images</h2>}
    {provider ? <>
      <p>{provider} is selected for this session. When you generate an image, {provider} receives your description and may charge your account. Check your price first.</p>
      <a className="btn btn-primary" href="#/creative/image">Create an image<ArrowRight size={16}/></a>
    </> : first ? <p>Start with a free model that fits your computer, or choose one yourself.</p>
      : <p>{active?'Using '+modelLabel(active)+' on your computer.':source?source.adapter.manifest.name+' is selected. Your account may be charged when you generate.':'Automatic selection checks this device. It never chooses a paid service or starts a download.'}</p>}
    <div className="qs-inline">
      <Button variant={provider?'default':'primary'} disabled={locked} onClick={()=>{choose('auto');check('auto');}}>
        <Sparkles size={16}/>{first?'Use the best model for my computer':'Pick the best available model'}
      </Button>
      <Button aria-expanded={manual} disabled={locked} onClick={()=>{choose(manual?undefined:'manual');say('');}}>
        Choose a model <ChevronDown size={16}/>
      </Button>
    </div>
    {manual && <section className="qs-download" aria-label="Use your own provider">
      <strong>Use your own provider</strong>
      <ProviderStart/>
      {!launcher && <a href="https://github.com/imagine-art/OpenHeyGen/releases/latest" target="_blank" rel="noreferrer">Get the desktop download</a>}
      {app.providers.filter(p=>p.imageRunner?.keyVariable && app.isReady(p) && p!==source?.adapter).map(p=>
        <Button key={p.manifest.id} disabled={locked} onClick={()=>{
          app.updateSettings({sources:{...settings.sources,image:p.manifest.id}});
          choose(undefined); say('');
        }}>Choose {p.manifest.name.replace(' via image runner','')}</Button>)}
    </section>}
    {manual && <a className="qs-next" href="https://github.com/imagine-art/OpenHeyGen#use-your-own-provider-account" target="_blank" rel="noreferrer">
      Missing the shortcut? See the provider setup guide <ArrowRight size={16}/>
    </a>}
    {opening ? <p role="status">Opening ComfyUI… Finish any setup in its window. We’ll check again automatically.</p>
      : busy && !device?.installing && <p role="status">Checking your computer…</p>}
    {message && !task.error && <p role="status">{message}</p>}
    {(task.error || (app.connectionFailed && !device)) && <>
      <Notice tone="warn">{device && !device.comfy ? 'Open ComfyUI separately on this computer, then check again.' : 'The computer did not finish this request. Check your connection and available space, then try again.'}</Notice>
      <Button disabled={busy} onClick={()=>check(target?'poll':'auto')}>Check again</Button>
    </>}
    {showDetails && device && (!provider || mode || device.installing) && (device.installing ?
      <div className="qs-transfer" role="status">
        <strong>Downloading {target ? modelLabel(target) : 'model'} · {Math.round(device.progress)}%</strong>
        <progress aria-label="Download progress" max={100} value={device.progress}/>
        <p>Keep this window open. The files will be checked before use.</p>
      </div> : <>
      {device.error && <Notice tone="warn">The download stopped. Check your internet connection and free space, then try the download again.</Notice>}
      {manual && device.comfy && <div className="qs-choices">{device.models.map(name=>
        <Button key={name} disabled={locked} onClick={()=>activate(device,name)}>
          {active===name && <Check size={16}/>}{modelLabel(name)}
          {modelChoices(device).some(p=>p.name===name && !automaticImage(p)) || /^(sd_xl_base_1\.0|v1-5-pruned-emaonly)\.safetensors$/i.test(name)
            ? ' · Usage restrictions' : null}
        </Button>)}</div>}
      {modelChoices(device).filter(p=>canInstall(device,p) && (manual || automaticImage(p))).map(p=>
        <DownloadModel key={p.id} pick={p} busy={locked} install={accepted=>check('download',p,accepted)}/>)}
      {!task.error && !opening && (!device.comfy || ((!pick || !automaticImage(pick) || !canInstall(device,pick)) && !installed(device) && !active)) && <>
        <p>{deviceGuidance(device,canLaunch)}</p>
        {canLaunch && !device.comfy && device.desktop==='start' &&
          <Button variant="primary" disabled={locked} onClick={()=>check('start')}>Start ComfyUI</Button>}
        <Button disabled={locked} onClick={()=>check('auto')}>Check again</Button>
      </>}
      {manual && <Button onClick={advanced}>More options and paid services</Button>}
    </>)}
    {manual && !device && <Button onClick={advanced}>More options and paid services</Button>}
    {(!first || manual || showDetails) && !device?.installing && <a className="qs-next" href="#/creative/image?mode=pixel">Make pixel art in this browser · 36 MB<ArrowRight size={16}/></a>}
    {!first && source && !provider && !device?.installing && <a className="qs-next" href="#/creative/image">Create an image<ArrowRight size={16}/></a>}
  </section>;
}

export default function FirstLaunch() {
  const {device,checking}=useApp();
  const [manual,setManual]=useState(false);
  const advanced = ()=>go('settings?stage=image&advanced=1');
  return <main className="qs-launch">
    <div className="qs">
      <div className="qs-logo"><BrandMark size={32}/>{BRAND.name}</div>
      <p>Make videos from a script, photos or a recording. You can edit and export without downloading a model.</p>
      {manual || checking || device?.installing || (device && (installed(device) || device.providers.length)) ? <ImageSetup first advanced={advanced}/> : <GenerationSetup stage="image" more={()=>setManual(true)}/>}
      <a className="qs-next" href="#/tool/text-to-video">Try a first project with captions <ArrowRight size={16}/></a>
      <div className="qs-links"><a href="#/home">Continue without a model</a><button type="button" onClick={advanced}>Advanced</button></div>
    </div>
  </main>;
}

import { useEffect, useState } from 'react';
import { ArrowRight, Check, ChevronDown, Download, Laptop, Sparkles } from 'lucide-react';
import { Button, Notice } from '@openheygen/ui-theme';
import type { Stage } from '@openheygen/contracts';
import { installed, launched, modelLabel } from '../../lib/device.ts';
import { useApp } from '../../services.tsx';
import { Colab } from '../common/colab.tsx';
import { useTask } from '../common/use-task.ts';

const jobs = {
  image: ['Images','Turn a photo into a video','#/tool/image-to-video','Create an image','#/creative/image'],
  voice: ['Voice','Record narration','#/tool/audio-to-video-converter','Create a voiceover','#/creative/voice'],
  'talking-photo': ['Animation','Animate an illustration','#/tool/talking-avatar','Choose an avatar','#/avatars'],
  script: ['Writing','Summarize your notes','#/slides?write=1','Draft a script','#/agent'],
  translate: ['Translation','Add a translation','#/translate','Translate a video','#/translate'],
} as const;
const stages = Object.keys(jobs) as Stage[];
const release = 'https://github.com/imagine-art/OpenHeyGen/releases/latest';
const instructions = () => {
  const os = navigator.userAgent;
  if (/iPhone|iPad|Android/.test(os) || (/Macintosh/.test(os) && navigator.maxTouchPoints>1))
    return 'Open the download on a computer to use local image models.';
  const file = /Windows/.test(os) ? 'Start OpenHeyGen.cmd' : /Mac/.test(os) ? 'Start OpenHeyGen.command' : 'Start OpenHeyGen.sh';
  return 'Download the version for your computer, unzip it and open '+file+'.';
};

export function QuickSetup({stage,advanced}:{stage:Stage;advanced:(stage:Stage)=>void}) {
  const app = useApp();
  const {device,providers,settings} = app;
  const local = providers.find(p=>p.imageRunner && !p.imageRunner.keyVariable);
  const saved = app.credentialsFor(local?.manifest.id ?? '');
  const session = saved.token ? {token:saved.token, origin:saved.origin!} : launched();
  const selected = app.bound(stage);
  const [manual,show] = useState(false);
  const [choice,setChoice] = useState('');
  const [accepted,accept] = useState('');
  const task = useTask();
  const [job,free,freePath,action,path] = jobs[stage];
  const pick = device?.recommendation;
  const image = stage==='image';
  const model = selected?.adapter.imageRunner && !selected.adapter.imageRunner.keyVariable ? saved.model : '';
  const use = (id:string) => app.updateSettings({sources:{...settings.sources,[stage]:id}});
  const refresh = (download=false,auto=true) => void task.run(async({signal})=>{
    if (!session || !local?.imageRunner) return;
    const ctx = {credentials:{...session},signal};
    if (download && pick && accepted===pick.id) {
      await local.imageRunner.install(pick.id,true,ctx);
      accept('');
    }
    const result = await local.imageRunner.status(ctx);
    signal.throwIfAborted();
    const wanted = installed(result,auto?'':saved.model);
    app.connectDevice(result,session,wanted);
    if (auto && wanted) {
      use(local.manifest.id);
      setChoice(modelLabel(wanted)+' selected for image creation.');
    } else setChoice(result.comfy?'No installed image model is ready.':'Your image workspace is connected. Start the image service to create pictures.');
  });
  useEffect(()=>{
    if (!image || !device?.installing || task.busy || task.error) return;
    const timer = setTimeout(()=>refresh(false,true),1800);
    return ()=>clearTimeout(timer);
  },[device,task.busy,task.error,image]);
  const auto = () => {
    show(false); setChoice(''); task.cancel();
    if (image && session) return refresh();
    void task.run(async({signal})=>{
      // Never probe a paid service or an arbitrary remote address in automatic mode.
      for (const provider of providers) {
        if (!provider.availableStages || provider.manifest.location!=='local' || !provider.manifest.stages.includes(stage) || !app.isReady(provider)) continue;
        const credentials = app.credentialsFor(provider.manifest.id);
        if (credentials.url && !/^http:\/\/(?:127\.0\.0\.1|localhost):\d+\/?$/.test(credentials.url)) continue;
        try {
          const available = await provider.availableStages({credentials,signal:AbortSignal.any([signal,AbortSignal.timeout(4000)])});
          signal.throwIfAborted();
          if (available.includes(stage)) {
            use(provider.manifest.id); setChoice('Using the '+job.toLowerCase()+' model on this computer.'); return;
          }
        } catch { signal.throwIfAborted(); }
      }
      const browser = providers.find(p=>p.manifest.location==='browser' && p.manifest.stages.includes(stage) && app.isReady(p));
      if (browser) {
        use(browser.manifest.id);
        setChoice(browser.manifest.name+' selected. Use an illustrated avatar for mouth movement.');
      } else setChoice('No local model is connected for this task. You can still use the browser tool below.');
    });
  };
  return <div className="qs">
    <nav aria-label="Choose a task">{stages.map(s=><a key={s} href={'#/settings?stage='+s} aria-current={stage===s?'page':undefined}>{jobs[s][0]}</a>)}</nav>
    <section className="qs-main">
      <span className="qs-state"><Laptop size={17}/>{app.checking?'Checking your computer…':device?'Connected to this computer':'In your browser'}</span>
      <h2>{job}</h2>
      <p>{model?'Using '+modelLabel(model)+' on your computer.':selected?selected.adapter.manifest.name+(selected.adapter.manifest.location==='remote'?' is selected. Your account may be charged when you generate.':' is selected.'):'Automatic selection checks this device. It never chooses a paid service or starts a download.'}</p>
      <div className="qs-inline">
        <Button variant="primary" disabled={task.busy||app.checking||Boolean(device?.installing)} onClick={auto}><Sparkles size={16}/>Pick the best available model</Button>
        <Button aria-expanded={manual} disabled={task.busy} onClick={()=>show(!manual)}>Choose a model <ChevronDown size={16}/></Button>
      </div>
      {manual && <div className="qs-choices">
        {image && device?.comfy && local && session && device.models.map(name=>
          <Button key={name} onClick={()=>{app.connectDevice(device,session,name);use(local.manifest.id);setChoice(modelLabel(name)+' selected.');}}>
            {model===name && <Check size={16}/>}{modelLabel(name)}
          </Button>)}
        {providers.filter(p=>p.manifest.stages.includes(stage) && !p.imageRunner?.keyVariable && !p.imageRunner).map(p=>
          <Button key={p.manifest.id} onClick={()=>{
            use(p.manifest.id);
            if (p.manifest.location!=='browser') advanced(stage);
            setChoice('');
          }}>{p.manifest.name}{p.manifest.location==='remote'?' · May cost money':''}</Button>)}
        <Button onClick={()=>advanced(stage)}>More options and paid services</Button>
      </div>}
      {task.busy && <p role="status">Checking your computer…</p>}
      {choice && !task.error && <p role="status">{choice}</p>}
      {(task.error || (app.connectionFailed && !device)) && <Notice tone="warn">Could not reach your computer. Reopen the local app and try automatic selection again.</Notice>}
      {selected && <a className="qs-next" href={path}>{action}<ArrowRight size={16}/></a>}
    </section>
    <div className="qs-grid">
      <section className="card">
        <h3>Use your browser</h3>
        <p>No setup or account needed.</p>
        <a className="qs-next" href={freePath}>{free} <ArrowRight size={16}/></a>
        {stage==='voice' && <a className="qs-next" href="#/apps/ai-speech-cleanup">Clean up a recording <ArrowRight size={16}/></a>}
      </section>
      {image && <section className="card">
        {device ? <>
          <h3>{device.installing?'Downloading model':model?'Ready on this computer':'Set up image creation'}</h3>
          {device.installing ? <progress aria-label="Download progress" max={100} value={device.progress}/> :
            pick && !pick.installed && device.diskGB!==null && device.comfy ? <>
              <p>{modelLabel(pick.name)} fits this computer. Download size is {pick.gb} GB.</p>
              <a href={pick.url} target="_blank" rel="noreferrer">Read {pick.license}</a>
              <label className="qs-check"><input type="checkbox" checked={accepted===pick.id} onChange={e=>accept(e.target.checked?pick.id:'')}/>I accept the model license and download size.</label>
              <Button disabled={accepted!==pick.id||task.busy} onClick={()=>refresh(true)}>Download model</Button>
            </> :
              <p>{model?'The selected model runs locally.':!device.comfy?'Start the local image service, then pick the best available model again.':'No automatic download is available. Try Google Colab or check Advanced.'}</p>}
          {device.error && <Notice tone="warn">The download stopped. Check free space and review Advanced.</Notice>}
        </> : <>
          <h3>Generate on your computer</h3>
          <p>{instructions()}</p>
          <a className="qs-next" href={release} target="_blank" rel="noreferrer"><Download size={16}/>Download OpenHeyGen</a>
        </>}
        <Colab/>
      </section>}
    </div>
  </div>;
}

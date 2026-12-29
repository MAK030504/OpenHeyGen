import { useState } from 'react';
import { ArrowRight, ChevronDown, Download, Laptop, Sparkles } from 'lucide-react';
import { Button, Notice } from '@openheygen/ui-theme';
import type { Stage } from '@openheygen/contracts';
import { ImageSetup } from './image-setup.tsx';
import { useApp } from '../../services.tsx';
import { Colab } from '../common/colab.tsx';
import { useTask } from '../common/use-task.ts';

const jobs = {
  image: ['Images','Turn a photo into a video','#/tool/image-to-video','Create an image','#/creative/image'],
  voice: ['Voice','Record narration','#/tool/audio-to-video-converter','Create a voiceover','#/creative/voice'],
  'talking-photo': ['Animation','Animate an illustration','#/tool/talking-avatar','Pick a presenter','#/avatars'],
  script: ['Writing','Summarize your notes','#/slides?write=1','Draft a script','#/agent'],
  translate: ['Translation','Start a language version','#/translate','Make a translation','#/translate'],
} as const;
const stages = Object.keys(jobs) as Stage[];
const release = 'https://github.com/imagine-art/OpenHeyGen/releases/latest';
const instructions = () => {
  const os = navigator.userAgent;
  if (/iPhone|iPad|Android/.test(os) || (/Macintosh/.test(os) && navigator.maxTouchPoints>1))
    return 'Open the download on a computer to use local image models.';
  return 'Download the version for your computer, unzip it and open the studio launcher.';
};

export function QuickSetup({stage,advanced}:{stage:Stage;advanced:(stage:Stage)=>void}) {
  const app = useApp();
  const {device,providers,settings} = app;
  const selected = app.bound(stage);
  const [manual,show] = useState(false);
  const [choice,setChoice] = useState('');
  const task = useTask();
  const [job,free,freePath,action,path] = jobs[stage];
  const image = stage==='image';
  const use = (id:string) => app.updateSettings({sources:{...settings.sources,[stage]:id}});
  const auto = () => {
    show(false); setChoice(''); task.cancel();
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
        setChoice(browser.manifest.name+' selected. '+(stage==='voice' || stage==='script'?browser.manifest.dataSent:'Use an illustrated avatar for mouth movement.'));
      } else setChoice('No local model is connected for this task. You can still use the browser tool below.');
    });
  };
  return <div className="qs">
    <nav aria-label="Choose a task">{stages.map(s=><a key={s} href={'#/settings?stage='+s} aria-current={stage===s?'page':undefined}>{jobs[s][0]}</a>)}</nav>
    {image ? <ImageSetup advanced={()=>advanced(stage)}/> : <section className="qs-main">
      <span className="qs-state"><Laptop size={17}/>{app.checking?'Checking your computer…':device?'Connected to this computer':'In your browser'}</span>
      <h2>{job}</h2>
      <p>{selected?selected.adapter.manifest.name+(selected.adapter.manifest.location==='remote'?' is selected. Your account may be charged when you generate.':' is selected.'):'Automatic selection checks this device. It never chooses a paid service or starts a download.'}</p>
      <div className="qs-inline">
        <Button variant="primary" disabled={task.busy||app.checking} onClick={auto}><Sparkles size={16}/>Pick the best available model</Button>
        <Button aria-expanded={manual} disabled={task.busy} onClick={()=>show(!manual)}>Choose a model <ChevronDown size={16}/></Button>
      </div>
      {manual && <div className="qs-choices">
        {providers.filter(p=>p.manifest.stages.includes(stage) && (!p.imageRunner || p.imageRunner.keyVariable)).map(p=>
          <Button key={p.manifest.id} onClick={()=>{
            use(p.manifest.id);
            if (p.manifest.location!=='browser') advanced(stage);
            setChoice(p.manifest.location==='browser'?p.manifest.dataSent:'');
          }}>{p.manifest.name}{p.manifest.location==='remote'?' · May cost money':''}</Button>)}
        <Button onClick={()=>advanced(stage)}>More options and paid services</Button>
      </div>}
      {task.busy && <p role="status">Checking your computer…</p>}
      {choice && !task.error && <p role="status">{choice}</p>}
      {(task.error || (app.connectionFailed && !device)) && <Notice tone="warn">Could not reach your computer. Reopen the local app and try automatic selection again.</Notice>}
      {selected && <a className="qs-next" href={path}>{action}<ArrowRight size={16}/></a>}
    </section>}
    <div className="qs-grid">
      <section className="card">
        <h3>Use your browser</h3>
        <p>No setup or account needed.</p>
        <a className="qs-next" href={freePath}>{free} <ArrowRight size={16}/></a>
        {stage==='voice' && <a className="qs-next" href="#/apps/ai-speech-cleanup">Clean up a recording <ArrowRight size={16}/></a>}
      </section>
      {image && <section className="card">
        {!device ? <>
          <h3>Generate on your computer</h3>
          <p>{instructions()}</p>
          <a className="qs-next" href={release} target="_blank" rel="noreferrer"><Download size={16}/>Download OpenHeyGen</a>
        </> : <><h3>Use a different computer</h3><p>Import a picture created in your own online notebook.</p></>}
        <Colab/>
      </section>}
    </div>
  </div>;
}

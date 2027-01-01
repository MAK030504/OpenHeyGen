import { imageComparison, videoComparison, officialProviderId, textServiceId, defaultTextServer } from '@openheygen/providers';
import type { Stage } from '@openheygen/contracts';
import { Button } from '@openheygen/ui-theme';
import { ArrowUpRight, Cloud, Cpu } from 'lucide-react';
import { useState } from 'react';
import { useApp } from '../../services.tsx';
import { useRoute } from '../../router.ts';
import { installed } from '../../lib/device.ts';
import { Connection } from './connection.tsx';
import './generation.css';

const jobs = {
  image: ['Images & video', '#/creative/image'],
  script: ['Writing', '#/agent'],
  translate: ['Translation', '#/translate'],
  voice: ['Voice', '#/creative/voice'],
  'talking-photo': ['Animation', '#/avatars'],
} as const;
function Command({mode}: {mode:string}) {
  const [feedback, setFeedback] = useState('');
  const command = 'node runtime/setup.mjs ' + mode;
  return <div className="gs-command">
    <p>In the OpenHeyGen source folder, run this with Node.js 22.23 or later. Keep the terminal open.</p>
    <code>{command}</code>
    <Button variant="primary" onClick={async()=>{
      try { await navigator.clipboard.writeText(command); setFeedback('Copied'); }
      catch { setFeedback('Select the command above to copy it.'); }
    }}>Copy command</Button>
    {feedback && <span role="status">{feedback}</span>}
  </div>;
}

export function GenerationSetup({stage, more}: {stage:Stage; more:()=>void}) {
  const app = useApp();
  const {providers, settings, device} = app;
  const [route, show] = useState<'start'|'api'|'gpu'>('start');
  const [selected, select] = useState('');
  const {query} = useRoute();
  const [video, setVideo] = useState(stage==='image' && query.get('kind')==='video');
  const image = stage === 'image';
  const writing = stage === 'script' || stage === 'translate';
  const current = app.bound(stage);
  const comparison = video ? videoComparison : imageComparison;
  const price = (id?:string) => image && id ? comparison.usd.get(id) : undefined;
  const choices = providers.filter(p=>p.manifest.location==='remote' && p.manifest.stages.includes(stage))
    .filter(p=>!video || price(p.imageRunner?.provider)!==undefined)
    .sort((a,b)=>(price(a.imageRunner?.provider) ?? Infinity)-(price(b.imageRunner?.provider) ?? Infinity));
  const chosen = choices.find(p=>p.manifest.id===selected);
  const runner = chosen?.imageRunner?.provider;
  const local = providers.find(p=>p.imageRunner && !p.imageRunner.keyVariable);
  const activate = (id:string) => app.updateSettings({ sources: {...settings.sources, [stage]:id} });
  const [title, path] = jobs[stage];
  const useLocal = () => image ? show('gpu') : more();
  return <div className="qs gs">
    <nav aria-label="Choose a task">{(Object.keys(jobs) as Stage[]).map(key=>
      <a key={key} href={'#/settings?stage='+key} aria-current={key===stage?'page':undefined}>{jobs[key][0]}</a>)}</nav>
    <section className="gs-panel">
      {route!=='start' && <button type="button" className="gs-link" data-route="start" onClick={()=>{show('start');select('');}}>← Back</button>}
      <h2>{route==='start'?'How do you want to create?':route==='gpu'?'Run on your own GPU':'Choose an API'}</h2>
      {route==='start' && <>
        <div className="gs-choices">
          <button data-route="api" onClick={()=>show('api')}><Cloud/><span>Use API<small>Connect a provider once. Pay per run.</small></span><ArrowUpRight/></button>
          <button data-route="gpu" onClick={useLocal}><Cpu/><span>{image?'Run on your own GPU':'Run on this device'}<small>{image?'Install a compatible model with one command.':'Check local models and browser tools.'}</small></span><ArrowUpRight/></button>
        </div>
        {current && !video && <a href={path}>Continue with {current.adapter.manifest.name} →</a>}
        <button className="gs-link" onClick={more}>Browser tools and manual setup</button>
      </>}
      {image && route!=='start' && <div className="qs-inline">{['Image','Video'].map((label,i)=>
        <button key={label} data-kind={i} aria-pressed={video===!!i} onClick={()=>{setVideo(!!i);select('');}}>{label}</button>)}</div>}
      {route==='gpu' && <>
        <b>{video?'Wan 2.1 Compact · 4.4 GB':'Z-Image Turbo · 12.2 GB'}</b>
        {device && !video && installed(device) && local && <a href={path} onClick={()=>activate(local.manifest.id)}>Use installed model →</a>}
        <p>Checks your GPU and free space, installs ComfyUI and the model, then opens the studio. Requires Git and Python or uv. No provider fee.</p>
        <Command key={String(video)} mode={video?'video':'image'}/>
      </>}
      {route==='api' && <>
        {image && <p>{comparison.label}</p>}
        {choices.map(({manifest:m,imageRunner},i)=>{
          const cost = price(imageRunner?.provider);
          return <button className="gs-provider" key={m.id} data-provider={imageRunner?.provider ?? m.id}
            aria-pressed={selected===m.id} onClick={()=>select(m.id)}>
            <b>{cost && (i+1)+'. '}{m.name.replace(' via image runner','')}</b>
            {cost && cost<comparison.reference.usd && <em>{Math.round(100*(1-cost/comparison.reference.usd))}% less than {comparison.reference.name}</em>}
            {cost && <strong>${String(cost)}</strong>} <ArrowUpRight size={17}/>
          </button>;
        })}
        {image && <small>Example prices. Your tool may use a different model or size. <a href="#/rates">Compare rates</a></small>}
        {chosen && <>
          {runner && !device?.providers.includes(runner) ? <>
            <p><a href={chosen.manifest.keyUrl} target="_blank" rel="noreferrer">Get a key ↗</a> · Enter it once at the hidden terminal prompt. All supported tools share it for this session.</p>
            <Command key={runner} mode={'api '+runner+(video?' --video':'')}/>
          </> : video ? <a href={runner===officialProviderId?'#/imagine?kind=video':'#/creative/video'}>Create video →</a> : <>
            {!runner && <Connection key={selected} provider={chosen} fields={writing?['apiKey','textModel','baseUrl']:undefined}/>}
            <p>{chosen.manifest.dataSent}</p>
            <div className="qs-inline">
              <Button variant="primary" disabled={!app.isReady(chosen) || (selected===textServiceId && app.credentialsFor(selected).baseUrl===defaultTextServer && !app.credentialsFor(selected).apiKey)}
                onClick={()=>{activate(selected);app.toast(chosen.manifest.name+' selected for '+title.toLowerCase());}}>Use for {image?"images":title.toLowerCase()}</Button>
              {current?.adapter.manifest.id===selected && <a href={path}>Continue →</a>}
            </div>
          </>}
        </>}
      </>}
    </section>
  </div>;
}

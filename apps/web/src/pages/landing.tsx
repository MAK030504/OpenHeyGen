/** Start a project, resume a draft, or open a specific tool. */
import type { Aspect } from '@openheygen/contracts';
import { BRAND, Modal, Button, Notice } from '@openheygen/ui-theme';
import {
  ArrowLeft, ArrowRight, Globe, Menu, Pause, Play, X,
} from 'lucide-react';
import { lazy, useEffect, useRef, useState } from 'react';
import { useApp, useCollection } from '../services.tsx';
import { ImportScript } from '../shell/import-script.tsx';
import { applyStyle, inspectClip, type Reference } from './agent/style.ts';
import { handBrief } from './agent/brief.ts';
import { SHOWCASE, exampleRows, openStoryboard } from './landing/showcase.ts';
import { useAttachments, openWithFiles } from './common/attachments.tsx';
import { useTabDraft } from './common/tab-draft.ts';
import { parseScript } from './common/script-text.ts';
import { readLink } from './agent/reference.ts';
import { hasConsent } from '@openheygen/studio-core';
import { messageOf, useTask } from './common/use-task.ts';
import { openNew } from './common/projects.ts';
import { templates } from './templates-data.ts';
import { projectFromTemplate } from './templates/build.ts';
import { starters, type Starter } from './avatars/starters.ts';
import { StarterPortrait } from './avatars/starter-portrait.tsx';
import './landing.css';
import './feature-front.css';

import { ComposerControls } from './landing/controls.tsx';
import { screens, type Screen } from './platform/routes.ts';
const featuredPresenters = starters.filter(({ id }) => ['amara', 'jo', 'ellis', 'yuki'].includes(id));
const PublicAvatars = lazy(async () => ({ default:(await import('./avatars/public.tsx')).PublicAvatars }));
const Product = lazy(() => import('./platform/product.tsx'));

type MegaId = 'platform' | 'use-cases' | 'developers' | 'resources';
const blankBrief = { text:'', avatarId:'', aspect:'' as Aspect|'', seconds:30, localOnly:false };
const LENGTHS = [[15, '15s'], [30, '30s'], [60, '1m'], [120, '2m']] as const;

export default function Landing({screen}:{screen?:Screen}) {
  const swipe = useRef<{x:number;y:number} | null>(null);
  const { store, toast, bound } = useApp();
  const avatars = useCollection('avatars')?.filter(hasConsent) ?? [];
  const { draft, patch, clear } = useTabDraft('landing-video', blankBrief, entry =>
    entry.text.length <= 20000 && ['', '16:9','9:16','1:1'].includes(entry.aspect) && LENGTHS.some(([n])=>n===entry.seconds));
  const { text:prompt, aspect, avatarId, localOnly, seconds } = draft;
  const setPrompt = (text:string) => patch({text});
  const setAvatarId = (avatarId:string) => patch({avatarId});
  const setAspect = (aspect:Aspect|'') => patch({aspect});
  const setSeconds = (seconds:number) => patch({seconds});
  const setLocalOnly = (localOnly:boolean) => patch({localOnly});
  const [adding, setAdding] = useState(false);
  const [choosing, setChoosing] = useState(false);
  const [portrait, setPortrait] = useState<Starter>();
  const [url, setUrl] = useState('');
  const request = useTask();
  const [reference,setReference]=useState<Reference>();
  const clipInput=useRef<HTMLInputElement>(null);
  const inspect=(file:File)=>void request.run(async({signal})=>{
    const clip=await inspectClip(file,signal);
    signal.throwIfAborted();setReference(clip);setAdding(false);
  });
  const files = useAttachments(request.busy, () => { setAdding(false); setUrl(''); }, 'Documents join your script.');
  const writer = bound('script')?.adapter.manifest.name;
  const imagesOnly = files.attached && !prompt.trim() && files.files.every(f=>'picture' in f);
  const direct = () => request.run(async ({signal}) => {
    if (files.busy) return;
    const selected = avatarId ? await store.avatars.get(avatarId) : null;
    if (avatarId && (!selected || !hasConsent(selected))) throw Error('Select an available presenter with confirmed permission or choose Avatar.');
    const text = prompt.trim() || (files.attached ? '' : activeSlide.prompt);
    await openWithFiles(store, { scripts:parseScript(text),aspect:aspect || reference?.aspect || '16:9', avatarId:selected?.id ?? null, voice:selected?.voice }, files.files, signal,project=>{if(reference)applyStyle(project,{clip:reference},false)});
    clear();
  });
  const submit = () => {
    if (files.busy) return;
    if (imagesOnly) { void direct(); return; }
    handBrief({showcase: !prompt.trim() && !files.attached && (localOnly || !writer) ? activeSlide.id : undefined, text:prompt.trim() || (files.attached?'':activeSlide.prompt), aspect:aspect || reference?.aspect || (!prompt.trim()&&!files.attached?activeSlide.aspect:undefined), reference, seconds:reference?.seconds??seconds, avatarId:avatarId || null, files:files.files, localOnly});
  };
  const [importing, setImporting] = useState(false);
  const [slide, setSlide] = useState(1);
  const [paused, setPaused] = useState(() => matchMedia('(prefers-reduced-motion: reduce)').matches);
  const pinned = useRef<HTMLButtonElement|null>(null);
  const returnHome=()=>{setMega(null);setMobMenu(false);pinned.current=null;if(!screen)document.getElementById('hg-hero-prompt')?.scrollIntoView({block:'center',behavior:'instant'})};
  const [mega, setMega] = useState<MegaId | null>(null);
  const [mobMenu, setMobMenu] = useState(false);

  useEffect(() => { document.title = `${BRAND.name}: ${screen ? screens[screen] : 'Open-Source AI Video Studio'}`; }, [screen]);
  useEffect(() => {
    if (paused || screen) return;
    const t = setInterval(() => setSlide((s) => (s + 1) % SHOWCASE.length), 6500);
    return () => clearInterval(t);
  }, [paused, screen]);
  useEffect(() => {
    const dismiss=(e:PointerEvent)=>{if(!(e.target as Element).closest('.hg-nav-wrap')){pinned.current=null;setMega(null);setMobMenu(false)}};
    addEventListener('pointerdown',dismiss);
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') { setMega(null); setMobMenu(false); pinned.current?.focus({preventScroll:true}); pinned.current=null; } };
    addEventListener('keydown', onKey);
    return () => {removeEventListener('keydown', onKey);removeEventListener('pointerdown',dismiss)};
  }, []);

  const prevIdx = (slide - 1 + SHOWCASE.length) % SHOWCASE.length;
  const nextIdx = (slide + 1) % SHOWCASE.length;
  const activeSlide = SHOWCASE[slide]!;

  const openTemplate = (templateId: string) => {
    const found = templates.find(t => t.id === templateId);
    if (!found) { toast('That template is unavailable. Choose another one.'); return; }
    const selected = avatars.find(a => a.id === avatarId);
    if (avatarId && !selected) { toast('Choose a presenter with current permission first.'); return; }
    const project = projectFromTemplate(found, selected?.id ?? null);
    if (reference) applyStyle(project, {clip: reference}, false);
    openNew(store, project).catch((e: unknown) => toast(messageOf(e)));
  };

  const openShowcaseTemplate = () => {
    if (files.busy) return;
    void request.run(async ({signal}) => {
      const selected = avatarId ? await store.avatars.get(avatarId) : null;
      if (avatarId && (!selected || !hasConsent(selected))) throw Error('Choose a presenter with current permission first.');
      await openStoryboard(store, {
        title: activeSlide.label, aspect: aspect || reference?.aspect || activeSlide.aspect,
        avatarId: selected?.id ?? null, voice: selected?.voice,
      }, exampleRows(activeSlide), [], signal, project => {
        if (reference) applyStyle(project, {clip: reference}, false);
      });
    });
  };

  const repoHref = (subpath = '') => (BRAND.repoUrl ? `${BRAND.repoUrl}${subpath}` : '#/settings');

  const navigation = <div className="hg-nav-wrap" onMouseLeave={() => {if(!pinned.current)setMega(null)}} onBlur={(e)=>{if(e.relatedTarget && !e.currentTarget.contains(e.relatedTarget)){pinned.current=null;setMega(null);setMobMenu(false);}}}>
        <header className={`hg-nav-shell ${mega || mobMenu ? 'open' : ''}`}>
          <div className="hg-nav">
            <a className="hg-logo" href="#/" aria-label={BRAND.name} onClick={returnHome}><img src="./icon.svg" alt="" width="26" height="26"/><span>{BRAND.name}</span></a>
            <i className="hg-nav-div" aria-hidden="true" />
            <nav className="hg-nav-links" aria-label="Primary">
              {([['platform', 'Platform'], ['use-cases', 'Project ideas'], ['developers', 'Developer links'], ['resources', 'Resources']] as const).map(([id, label]) => (
                <button key={id} type="button" className="hg-nav-btn" aria-expanded={mega === id}
                  onPointerEnter={(e) => { if(e.pointerType === 'mouse'&&!pinned.current) setMega(id); }} onClick={(e)=>{const close=pinned.current===e.currentTarget;pinned.current=close?null:e.currentTarget;setMega(close?null:id)}}>
                  {label}
                </button>
              ))}

              <a className="hg-nav-btn" href="#/tool">Video tools</a>
              <a className="hg-nav-btn" href="#/projects">My projects</a>
              <a className="hg-nav-btn" href="#/rates">Rates</a>
            </nav>
            <div className="hg-nav-actions">
              <a className="hg-lang" href="#/platform/video-translate"><Globe size={15} aria-hidden="true" />Translate</a>
              {BRAND.repoUrl ? <a className="hg-btn-soft" href={BRAND.repoUrl} target="_blank" rel="noreferrer">GitHub</a> : null}
              <a className="hg-btn-cyan" href="#/home">Open Studio <ArrowRight size={15} /></a>
              <button type="button" className="hg-mob-toggle" aria-label={mobMenu ? 'Close menu' : 'Open menu'} aria-expanded={mobMenu} onClick={() => setMobMenu((v) => !v)}>
                {mobMenu ? <X size={18} /> : <Menu size={18} />}
              </button>
            </div>
          </div>

          {mega === 'platform' ? <div className="hg-mega" role="region" aria-label="Platform menu">
            <div className="hg-mega-cols">
              <div className="hg-mega-col">
                <div className="hg-mega-head">Products</div>
                <div className="hg-mega-list">
                  <a className="hg-mega-item" href="#/platform/video-agent" onClick={() => setMega(null)}><b>Scene planner</b><small>Multi-scene storyboards from prompts</small></a>
                  <a className="hg-mega-item" href="#/platform/video-translate" onClick={() => setMega(null)}><b>Language versions</b><small>Translate scripts with side-by-side review</small></a>
                  <a className="hg-mega-item" href="#/platform/avatars" onClick={() => setMega(null)}><b>Presenter gallery</b><small>Review who may appear in a project</small></a>
                  <a className="hg-mega-item" href="#/platform/permissions"><b>Portrait permissions</b><small>Review photo permissions for every look</small></a>
                  <a className="hg-mega-item" href="#/mcp"><b>Studio for agents</b><small>Bring a storyboard from your AI agent</small></a>
                  <a className="hg-mega-item" href="#/platform/ai-studio" onClick={() => setMega(null)}><b>Scene editor</b><small>Edit scenes, layers, music, and captions</small></a>
                  <a className="hg-mega-item" href="#/videos" onClick={() => setMega(null)}><b>Exported Videos</b><small>MP4 or WebM, depending on your browser</small></a>
                </div>
              </div>

              <div className="hg-mega-col">
                <div className="hg-mega-head">Stages &amp; Models</div>
                <div className="hg-mega-list">
                  <a className="hg-mega-item" href="#/settings?stage=talking-photo" onClick={() => setMega(null)}><b>Portrait animation</b><small>Choose how your portrait moves</small></a>
                  <a className="hg-mega-item" href="#/settings?stage=voice" onClick={() => setMega(null)}><b>Voice Synthesis</b><small>Voices from a service or your own computer</small></a>
                  <a className="hg-mega-item" href="#/settings?stage=script" onClick={() => setMega(null)}><b>Script &amp; Translate</b><small>Scene writing with a service or your own address</small></a>
                  <a className="hg-mega-item" href="#/settings?stage=image" onClick={() => setMega(null)}><b>Pictures</b><small>Backgrounds and pictures for your scenes</small></a>
                </div>
              </div>

              <div className="hg-mega-col">
                <div className="hg-mega-head">Create</div>
                <div className="hg-mega-list two">
                  <a className="hg-mega-item" href="#/tool"><b>All video tools</b><small>Browse the tools directory</small></a>
                  <a className="hg-mega-item" href="#/podcast"><b>Video Podcast</b><small>Plan a two-person conversation</small></a>
                  <a className="hg-mega-item" href="#/slides"><b>Narrated slides</b><small>Build scenes from slides</small></a>
                  <a className="hg-mega-item" href="#/interactive"><b>Viewer choices</b><small>Design viewer choices</small></a>
                  <a className="hg-mega-item" href="#/agent" onClick={() => setMega(null)}><b>Storyboard builder</b><small>Turn scripts into captioned videos</small></a>
                  <a className="hg-mega-item" href="#/avatars?new=video" onClick={() => setMega(null)}><b>Presenter photo</b><small>Give a portrait a speaking role</small></a>
                  <a className="hg-mega-item" href="#/tool/text-to-video" onClick={() => setMega(null)}><b>Scripted scenes</b><small>Draft scenes from a brief or outline</small></a>
                  <a className="hg-mega-item" href="#/tool/image-to-video" onClick={() => setMega(null)}><b>Photo in motion</b><small>Make a clip with a photo and audio</small></a>
                  <a className="hg-mega-item" href="#/tool/ai-captions" onClick={() => setMega(null)}><b>Captions</b><small>Edit, style and export subtitles</small></a>
                  <a className="hg-mega-item" href="#/voices" onClick={() => setMega(null)}><b>Voice Studio</b><small>Hear the voices of your source</small></a>
                  <a className="hg-mega-item" href="#/tool/recording-cleanup" onClick={() => setMega(null)}><b>Recording cleanup</b><small>Cut pauses and clean up audio</small></a>
                  <a className="hg-mega-item" href="#/tool/talking-avatar" onClick={() => setMega(null)}><b>Talking Avatar</b><small>Animate a cartoon with your voice</small></a>
                  <a className="hg-mega-item" href="#/tool/audio-to-video-converter" onClick={() => setMega(null)}><b>Narrated picture</b><small>Add a voiceover to a picture</small></a>
                  <a className="hg-mega-item" href="#/templates?tab=recommended" onClick={() => setMega(null)}><b>Templates</b><small>Landscape, portrait and square layouts</small></a>
                  <a className="hg-mega-item" href="#/brand" onClick={() => setMega(null)}><b>Brand Kits</b><small>Your colors and logo, one click away</small></a>
                  <button type="button" className="hg-mega-item" onClick={() => { setMega(null); setImporting(true); }}><b>Import Script</b><small>Open .txt, .md, .srt, or .vtt files</small></button>
                </div>
              </div>
            </div>
            <a className="hg-mega-foot" href="#/home" onClick={() => setMega(null)}>
              <span className="hg-mega-pill"><i aria-hidden="true" />Browser studio</span>
              <b>Meet {BRAND.name} Studio</b>
              <span>Work in this browser. Connect your computer for local models or choose a service.</span>
            </a>
          </div> : null}

          {mega === 'use-cases' ? <div className="hg-mega" role="region" aria-label="Project ideas menu">
            <div className="hg-mega-cols cols-3">
              <div className="hg-mega-col">
                <div className="hg-mega-head">Marketing &amp; Growth</div>
                <div className="hg-mega-list">
                  <button type="button" className="hg-mega-item" onClick={() => { setMega(null); openTemplate('product-tour'); }}><b>Product Tours</b><small>Walk through launches with title cards</small></button>
                  <button type="button" className="hg-mega-item" onClick={() => { setMega(null); openTemplate('vertical-tip'); }}><b>Social Shorts (9:16)</b><small>Tall videos with captions</small></button>
                  <button type="button" className="hg-mega-item" onClick={() => { setMega(null); openTemplate('event-invite'); }}><b>Event Invites</b><small>Square announcements ready to share</small></button>
                </div>
              </div>
              <div className="hg-mega-col">
                <div className="hg-mega-head">Teams &amp; Training</div>
                <div className="hg-mega-list">
                  <button type="button" className="hg-mega-item" onClick={() => { setMega(null); openTemplate('welcome-aboard'); }}><b>Employee Onboarding</b><small>Greet new people and explain their first days</small></button>
                  <button type="button" className="hg-mega-item" onClick={() => { setMega(null); openTemplate('short-lesson'); }}><b>Micro-Learning</b><small>Structured step-by-step explainer lessons</small></button>
                  <button type="button" className="hg-mega-item" onClick={() => { setMega(null); openTemplate('quick-update'); }}><b>Weekly Updates</b><small>Fast status recaps without studio gear</small></button>
                </div>
              </div>
              <div className="hg-mega-col">
                <div className="hg-mega-head">Global &amp; Private</div>
                <div className="hg-mega-list">
                  <a className="hg-mega-item" href="#/translate" onClick={() => setMega(null)}><b>Multilingual Copies</b><small>Translate and proofread scripts cleanly</small></a>
                  <a className="hg-mega-item" href="#/settings" onClick={() => setMega(null)}><b>Local-First Privacy</b><small>Projects and media are kept in your browser</small></a>
                  <a className="hg-mega-item" href="#/projects" onClick={() => setMega(null)}><b>Portable Backups</b><small>Save a project as a file and open it elsewhere</small></a>
                </div>
              </div>
            </div>
          </div> : null}

          {mega === 'developers' ? <div className="hg-mega" role="region" aria-label="Developer links menu">
            <div className="hg-mega-cols cols-2">
              <div className="hg-mega-col">
                <div className="hg-mega-head">Architecture &amp; Contracts</div>
                <div className="hg-mega-list">
                  <a className="hg-mega-item" href="#/platform/integrations"><b>Integrations</b><small>Explore connected services</small></a>
                  <a className="hg-mega-item" href="#/mcp"><b>Local MCP server</b><small>Validate a storyboard in your agent</small></a>
                  <a className="hg-mega-item" href={repoHref('/blob/main/ARCHITECTURE.md')} target="_blank" rel="noreferrer"><b>Modular Architecture (L0 to L4)</b><small>Provider-neutral contracts and automated boundaries</small></a>
                  <a className="hg-mega-item" href={repoHref('/blob/main/docs/architecture/stages-and-providers.md')} target="_blank" rel="noreferrer"><b>Stage &amp; Provider Matrix</b><small>Compare adapters, limits, and browser CORS status</small></a>
                  <a className="hg-mega-item" href={repoHref('/blob/main/docs/architecture/safety-and-licences.md')} target="_blank" rel="noreferrer"><b>Open Model Licence Audit</b><small>Commercial clearance and dependency traps</small></a>
                </div>
              </div>
              <div className="hg-mega-col">
                <div className="hg-mega-head">Local Runner &amp; Plugins</div>
                <div className="hg-mega-list">
                  <a className="hg-mega-item" href={repoHref('/blob/main/apps/runner/README.md')} target="_blank" rel="noreferrer"><b>Local Runner (Node 22.18 or later)</b><small>Nothing to install, open only to your own computer</small></a>
                  <a className="hg-mega-item" href="#/settings"><b>Connect a model</b><small>Use your computer or your own service</small></a>
                  <a className="hg-mega-item" href={repoHref()} target="_blank" rel="noreferrer"><b>GitHub Repository</b><small>Apache-2.0 source, tests, and CI workflows</small></a>
                </div>
              </div>
            </div>
          </div> : null}

          {mega === 'resources' ? <div className="hg-mega" role="region" aria-label="Resources menu">
            <div className="hg-mega-cols cols-2">
              <div className="hg-mega-col">
                <div className="hg-mega-head">Getting Started</div>
                <div className="hg-mega-list">
                  <a className="hg-mega-item" href="#/settings" onClick={() => setMega(null)}><b>Connect AI Sources</b><small>Set up keys or local runner per stage</small></a>
                  <a className="hg-mega-item" href="#/templates?tab=recommended" onClick={() => setMega(null)}><b>Templates Gallery</b><small>Choose an editable layout</small></a>
                  <a className="hg-mega-item" href="#/avatars" onClick={() => setMega(null)}><b>Photo Guidelines</b><small>How to pick clear photos that animate cleanly</small></a>
                </div>
              </div>
              <div className="hg-mega-col">
                <div className="hg-mega-head">Trust &amp; Portability</div>
                <div className="hg-mega-list">
                  <a className="hg-mega-item" href={repoHref('/blob/main/docs/architecture/data-and-deletion.md')} target="_blank" rel="noreferrer"><b>Data &amp; Deletion Spec</b><small>Browser IndexedDB storage and consent stripping</small></a>
                  <a className="hg-mega-item" href={repoHref('/blob/main/docs/architecture/pages-and-runner.md')} target="_blank" rel="noreferrer"><b>GitHub Pages vs Runner</b><small>Browser codecs, session keys, and hardware profiles</small></a>
                  <a className="hg-mega-item" href="#/apps" onClick={() => setMega(null)}><b>Apps Hub</b><small>Find a tool for your next project</small></a>
                </div>
              </div>
            </div>
          </div> : null}

          {mobMenu ? <div className="hg-mob-menu">
            <div className="hg-mob-grid">
              <a href="#/platform/ai-studio" onClick={() => setMobMenu(false)}>Scene editor</a>
              <a href="#/platform/video-agent" onClick={() => setMobMenu(false)}>Scene planner</a>
              <a href="#/platform/avatars" onClick={() => setMobMenu(false)}>Avatars</a>
              <a href="#/voices" onClick={() => setMobMenu(false)}>Voices</a>
              <a href="#/templates?tab=recommended" onClick={() => setMobMenu(false)}>Templates</a>
              <a href="#/tool">Tools</a><a href="#/tool/ai-captions">Captions</a>
              <a href="#/brand" onClick={() => setMobMenu(false)}>Brand</a>
              <a href="#/platform/video-translate" onClick={() => setMobMenu(false)}>Translate</a>
              <a href="#/settings" onClick={() => setMobMenu(false)}>AI Sources</a>
              <a href="#/platform/integrations">Integrations</a><a href="#/tool/ai-video-generator">Generate video</a>
              <a href="#/tool/ai-animation-generator">Animation</a><a href="#/projects">Projects</a>
              <a href="#/mcp">MCP</a><a href="#/tool/ai-voice-generator">Make a voiceover</a>
              <a href="#/platform/permissions">Portrait permissions</a><a href="#/slides">Narrated slides</a>
              <a href="#/podcast">Video Podcast</a><a href="#/interactive">Viewer choices</a>
              <a href="#/rates">Rates</a>
            </div>
            {BRAND.repoUrl ? <a className="hg-btn-soft" href={BRAND.repoUrl} target="_blank" rel="noreferrer">View on GitHub</a> : null}
          </div> : null}
        </header>
      </div>;

  return <div className={`hg-page ${paused ? 'hg-paused' : ''}`}>
    <div className="hg-inner-nav">{navigation}</div>
    {screen ? <Product screen={screen}/> : <>
    <div className="hg-hero-bg">

      <section className="hg-hero">
        <span className="hg-free">Free &amp; open source</span>
        <h1>Write a script. <span>Pick a presenter.</span></h1>
        <p className="hg-hero-sub">Turn your words, slides or photos into a narrated video.</p>
        <div className="hg-cast" role="group" aria-label="Choose a sample presenter">
          {featuredPresenters.map(person => {
            const saved = avatars.find(avatar => avatar.starterId === person.id);
            return <button type="button" key={person.id}
              aria-label={'Choose ' + person.name + ' as presenter'}
              aria-pressed={!!saved && saved.id === avatarId}
              onClick={() => saved ? setAvatarId(saved.id) : setPortrait(person)}>
              <img src={person.photo} alt="" />
              <span>{person.name}</span>
            </button>;
          })}
        </div>
        <nav className="hg-quick-start" aria-label="Start a video">
          <a href="#/tool/text-to-video">Try a first project</a>
          <a href="#/avatars?new=video">Animate a portrait</a>
          <a href="#/tool/ai-captions">Add captions</a>
          <a href="#/settings">Set up AI <ArrowRight size={15}/></a>
        </nav>
      </section>
      {portrait && <StarterPortrait person={portrait} close={() => setPortrait(undefined)} onPick={setAvatarId} />}
        <form className="hg-composer" onSubmit={(e) => { e.preventDefault(); submit(); }} onDragOver={e=>e.preventDefault()} onDrop={e=>{e.preventDefault();if(!files.busy)void files.add(Array.from(e.dataTransfer.files));}}>
          <label className="sr-only" htmlFor="hg-hero-prompt">Describe your video or paste a script</label>
          <textarea id="hg-hero-prompt" rows={2} maxLength={20_000} value={prompt} onChange={(e) => setPrompt(e.target.value)}
            placeholder={files.attached ? 'Add instructions or continue with your files' : activeSlide.prompt}
            onKeyDown={(e) => { if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) { e.preventDefault(); e.currentTarget.form?.requestSubmit(); } }} />

          <small>{writer && !localOnly ? 'Review your plan before sending anything to ' + writer + '. It may charge for writing.' :
            <>Paste a script with a blank line between scenes, or try the example below. <a href="#/settings?stage=script">Choose a writer for ideas</a></>}</small>
          {files.picker}
          {reference&&<div className="hg-direct" role="status"><span style={{background:reference.color,width:20,height:20,borderRadius:5}}/><small>Reference · {reference.aspect} · {reference.seconds}s · {reference.moving?'Zoom':'Still'} · {reference.color}</small><button type="button" className="hg-pill-btn" onClick={()=>setReference(undefined)}>Remove style</button></div>}
          {!adding && request.error && <Notice tone="danger">{request.error}</Notice>}
          <div className="hg-composer-bar">
            <ComposerControls avatars={avatars} avatarId={avatarId} aspect={aspect} localOnly={localOnly} busy={files.busy} onFiles={()=>setAdding(true)} onGallery={()=>setChoosing(true)} onAvatar={setAvatarId} onAspect={setAspect} onLocal={setLocalOnly}/>
            <div className="hg-composer-right">
              <a className="hg-connect-pill" href="#/templates?tab=recommended">Start with a template</a>
              <button type="submit" disabled={files.busy} className="hg-btn-cyan">{imagesOnly ? 'Open Studio' : 'Plan my video'} <ArrowRight size={15} aria-hidden="true" /></button>
            </div>
          </div>
          {(prompt.trim() || files.attached) && !imagesOnly && <div className="hg-direct">
            <button type="button" className="hg-pill-btn" disabled={files.busy} onClick={()=>void direct()}>Open in Studio <ArrowRight size={14}/></button>
            <small>Use my words. A blank line starts a new scene.</small>
            {prompt && <button type="button" className="hg-pill-btn" disabled={files.busy} onClick={()=>{clear();setReference(undefined)}}>Clear draft</button>}
          </div>}
          {(avatarId || aspect || localOnly || seconds!==30) && <small>{[avatars.find(a=>a.id===avatarId)?.name,aspect,localOnly?'My words':'',seconds!==30 ? seconds+'s':''].filter(Boolean).join(' · ')}</small>}
        </form>

      <Modal open={adding} title="Bring in a file or URL" onClose={()=>{request.cancel();setAdding(false)}}>
        <div className="hg-attach">
          <Button onClick={()=>files.choose()} disabled={files.busy}>Choose pictures or documents</Button>
          <small>JPEG, PNG or WebP up to 20 MB. TXT, Markdown, SRT or VTT up to 1 MB.</small>
          <input hidden ref={clipInput} type="file" accept="video/mp4,video/webm,video/quicktime" aria-label="Reference video" onChange={e=>{const f=e.target.files?.[0];e.target.value='';if(f)inspect(f)}}/>
          <Button onClick={()=>clipInput.current?.click()} disabled={files.busy}>Match a reference video</Button>
          <small>Use the frame shape, color and movement of a local video up to 250 MB. The clip stays on this device. A selected frame shape overrides the reference.</small>
          <a href="#/settings">Connect AI sources</a>
          <form onSubmit={e=>{e.preventDefault();void request.run(async({signal})=>{const text=await readLink(url,signal);signal.throwIfAborted();await files.add([text]);});}}>
            <label>Direct text or Markdown link<input type="url" className="input" required placeholder="https://example.org/brief.txt" value={url} onChange={e=>setUrl(e.target.value)}/></label>
            <small>Your browser will contact this address without cookies. Only publicly readable text files work.</small>
            <Button type="submit" disabled={!url.trim()||files.busy}>Attach link</Button>
          </form>
          {request.error && <Notice tone="danger">{request.error}</Notice>}
          {files.error && <Notice tone="danger">{files.error}</Notice>}
          <label>Target length<select className="input" value={seconds} onChange={e=>setSeconds(Number(e.target.value))}>{LENGTHS.map(([val,lbl])=><option value={val} key={val}>{lbl}</option>)}</select></label>
          <small>{writer?'Auto uses '+writer+' after your approval.':'Auto divides your words locally until you connect a writer.'} My words always keeps your script local.</small>
        </div>
      </Modal>
      <Modal open={choosing} title="Public avatars" onClose={()=>setChoosing(false)}>
        {choosing && <PublicAvatars list onPick={id=>{setAvatarId(id);setChoosing(false)}}/>}
      </Modal>

      <nav className="hg-more-tools" aria-label="More video tools">
        <a href="#/slides">Narrated slides</a>
        <a href="#/translate">Translate a video</a>
        <a href="#/podcast">Video podcast</a>
        <a href="#/tool/image-to-video">Animate a photo</a>
        <a href="#/tool">All tools <ArrowRight size={15}/></a>
      </nav>
      <div className="hg-carousel-wrap" aria-label="Interactive showcase">
        <div className="hg-carousel-track" onTouchStart={e=>{const t=e.touches[0];swipe.current=e.touches.length===1 && t ? {x:t.clientX,y:t.clientY}: null;}}
          onTouchEnd={e=>{const t=e.changedTouches[0],start=swipe.current;swipe.current=null;if(!t||!start)return;const dx=t.clientX-start.x;if(Math.abs(dx)>48 && Math.abs(dx)>Math.abs(t.clientY-start.y)*1.3)setSlide(dx>0?prevIdx:nextIdx);}}>
          <button type="button" className="hg-slide side" aria-label={`Show ${SHOWCASE[prevIdx]!.label}`} onClick={() => setSlide(prevIdx)}>
            <img className="hg-slide-media" src={SHOWCASE[prevIdx]!.image} alt="" loading="eager" />
            <span className="hg-slide-aspect">{SHOWCASE[prevIdx]!.aspect}</span>
          </button>

          <div className="hg-slide main" data-format={activeSlide.aspect} role="group" aria-label={activeSlide.label}>
            {activeSlide.aspect!=='16:9'&&<img className="hg-slide-media hg-ambient" src={activeSlide.image} alt=""/>}
            <img key={activeSlide.id} className="hg-slide-media hg-motion" src={activeSlide.image} alt={`${activeSlide.category}: ${activeSlide.label}`} />
            <span className="hg-slide-aspect">{activeSlide.aspect}</span>
            <div className="hg-slide-foot">
              <span className="hg-slide-meta"><i aria-hidden="true" /><span>{activeSlide.category} · {activeSlide.label}</span></span>
              <div className="hg-slide-right">
                <button type="button" className="hg-slide-cta" style={{ border: 0 }} disabled={files.busy} onClick={openShowcaseTemplate}>
                  Use in Studio <ArrowRight size={13} />
                </button>
                <button type="button" className="hg-glass-ico" aria-label={paused ? 'Start the example carousel' : 'Stop the example carousel'} onClick={() => setPaused((p) => !p)}>
                  {paused ? <Play size={14} /> : <Pause size={14} />}
                </button>
              </div>
            </div>
          </div>

          <button type="button" className="hg-slide side" aria-label={`Show ${SHOWCASE[nextIdx]!.label}`} onClick={() => setSlide(nextIdx)}>
            <img className="hg-slide-media" src={SHOWCASE[nextIdx]!.image} alt="" loading="eager" />
            <span className="hg-slide-aspect">{SHOWCASE[nextIdx]!.aspect}</span>
          </button>
        </div>

        <div className="hg-carousel-nav">
          <button type="button" className="hg-arrow-btn" aria-label="Previous showcase" onClick={() => setSlide(prevIdx)}><ArrowLeft size={16} /></button>
          <div className="hg-pager" role="group" aria-label="Showcase slides">
            {SHOWCASE.map((s, i) => (
              <button key={s.id} type="button" aria-label={s.label} aria-current={i === slide ? 'true' : undefined} onClick={() => setSlide(i)} />
            ))}
          </div>
          <button type="button" className="hg-arrow-btn" aria-label="Next showcase" onClick={() => setSlide(nextIdx)}><ArrowRight size={16} /></button>
          <button type="button" className="hg-arrow-btn" aria-label={paused ? 'Resume auto-play' : 'Pause auto-play'} onClick={() => setPaused((p) => !p)}>
            {paused ? <Play size={15} /> : <Pause size={15} />}
          </button>
        </div>
        <button type="button" className="hg-carousel-note" disabled={files.busy} onClick={openShowcaseTemplate}>Use this example template in Studio <ArrowRight size={14}/></button>
      </div>
    </div>

      <section className="hg-open">
        <h2>Free and open source</h2>
        <div>
          <article><h3>Free to use</h3><p>The studio costs nothing. You only pay when you choose an online model, at the price that service lists.</p><a href="#/rates">Compare rates</a></article>
          <article><h3>Open code</h3><p>Read the code, change it or run your own copy. {BRAND.name} is published under the Apache 2.0 license.</p><a href={repoHref()} target="_blank" rel="noreferrer">View on GitHub</a></article>
          <article><h3>Built together</h3><p>Found a problem or have an idea? Tell us, or send the change yourself.</p><a href={repoHref('/blob/main/CONTRIBUTING.md')} target="_blank" rel="noreferrer">How to contribute</a></article>
        </div>
      </section>
    </>}
    <footer className="hg-footer">
      <div className="hg-footer-in">
        <div className="hg-footer-cols">
          <div>
            <h3>Studio</h3>
            <ul>
              <li><a href="#/home">Workspace Home</a></li><li><a href="#/platform/ai-studio">Scene editor</a></li>
              <li><a href="#/projects">Projects</a></li>
              <li><a href="#/agent">Scene planner</a></li>
              <li><a href="#/apps">Apps Hub</a></li>
            </ul>
          </div>
          <div>
            <h3>Assets</h3>
            <ul>
              <li><a href="#/avatars">Presenter photos</a></li>
              <li><a href="#/voices">Voices</a></li>
              <li><a href="#/templates?tab=recommended">Templates</a></li>
              <li><a href="#/brand">Brand Kits</a></li>
            </ul>
          </div>
          <div>
            <h3>Tools</h3>
            <ul>
              <li><a href="#/translate">Language versions</a></li>
              <li><a href="#/videos">Exported Videos</a></li>
              <li><a href="#/settings">AI Sources</a></li>
              <li><a href="#/avatars?new=video">Animate a portrait</a></li>
            </ul>
          </div>
          <div>
            <h3>Developer links</h3>
            <ul>
              <li><a href={repoHref()} target={BRAND.repoUrl ? '_blank' : undefined} rel="noreferrer">GitHub Repository</a></li>
              <li><a href={repoHref('/blob/main/ARCHITECTURE.md')} target={BRAND.repoUrl ? '_blank' : undefined} rel="noreferrer">Architecture Spec</a></li>
              <li><a href={repoHref('/blob/main/apps/runner/README.md')} target={BRAND.repoUrl ? '_blank' : undefined} rel="noreferrer">Local Runner Guide</a></li>
              <li><a href={repoHref('/blob/main/docs/architecture/safety-and-licences.md')} target={BRAND.repoUrl ? '_blank' : undefined} rel="noreferrer">Model Licences</a></li>
            </ul>
          </div>
          <div>
            <h3>Project files</h3>
            <ul>
              <li><a href={repoHref('/blob/main/LICENSE')} target={BRAND.repoUrl ? '_blank' : undefined} rel="noreferrer">Apache-2.0 License</a></li>
              <li><a href="#/settings">Where keys are kept</a></li>
              <li><a href="#/platform/permissions">Portrait permissions</a></li>
              <li><a href="#/tool/ai-voice-generator">Make a voiceover</a></li>
              <li><a href="#/projects">Find a saved project</a></li>
            </ul>
          </div>
        </div>
        <div className="hg-footer-bot">
          <a href="#/" aria-label={BRAND.name} onClick={returnHome} style={{ display: 'inline-flex', alignItems: 'center', gap: 9, color: '#ffffff', fontWeight: 700,textDecoration:'none' }}><img src="./icon.svg" alt="" width="22" height="22"/> {BRAND.name}</a>
          <span>Independent open-source project (Apache-2.0). Not affiliated with HeyGen.</span>
        </div>
      </div>
    </footer>

    <ImportScript open={importing} onClose={() => setImporting(false)} />
  </div>;
}

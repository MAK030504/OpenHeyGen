/** Public landing page at #/ with expanding rainbow mega-menu navbar, animated showcase, and a prompt box that hands over to the video agent. It may only promise what works today: docs/todo.md lists the rest. */
import type { Aspect } from '@openheygen/contracts';
import { BRAND, BrandMark, Modal, Button, Notice } from '@openheygen/ui-theme';
import {
  ArrowLeft, ArrowRight, AudioLines, Captions, Check, Clapperboard, Cpu, EyeOff, FileCheck2,
  Globe, ImagePlus, Languages, Menu, Palette, Pause, Play, Plus, ShieldCheck, Sparkles, Terminal, UserRound, X,
} from 'lucide-react';
import { lazy, useEffect, useRef, useState } from 'react';
import { useApp, useCollection } from '../services.tsx';
import { ImportScript } from '../shell/import-script.tsx';
import { applyStyle, inspectClip, type Reference } from './agent/style.ts';
import { handBrief } from './agent/brief.ts';
import { openNew } from './common/projects.ts';
import { useAttachments, openWithFiles } from './common/attachments.tsx';
import { useTabDraft } from './common/tab-draft.ts';
import { parseScript } from './common/script-text.ts';
import { readLink } from './agent/reference.ts';
import { hasConsent } from '@openheygen/studio-core';
import { messageOf, useTask } from './common/use-task.ts';
import { templates } from './templates-data.ts';
import { projectFromTemplate } from './templates/build.ts';
import './landing.css';

import { ComposerControls } from './landing/controls.tsx';
import { screens, type Screen } from './platform/routes.ts';
const PublicAvatars = lazy(async () => ({ default:(await import('./avatars/public.tsx')).PublicAvatars }));
const Product = lazy(() => import('./platform/product.tsx'));

type MegaId = 'platform' | 'use-cases' | 'developers' | 'resources';
/** Words with a hyphen stay on one line. */
const keep = (title: string) => title.split(/(\S+-\S+)/).map((part, i) => (i % 2 ? <span key={i} className="hg-keep">{part}</span> : part));
const blankBrief = { text:'', avatarId:'', aspect:'' as Aspect|'', seconds:30, localOnly:false };
const LENGTHS = [[15, '15s'], [30, '30s'], [60, '1m'], [120, '2m']] as const;

const SHOWCASE = [
  {
    id: 'presenter-loft',
    image: './showcase/hero-studio.jpg',
    aspect: '16:9' as Aspect,
    category: 'Presenter',
    label: 'Studio keynote',
    prompt: 'Founder keynote: welcome viewers to our open-source presenter video studio in 30 seconds.',
    templateId: 'quick-update',
  },
  {
    id: 'commercial-ad',
    image: './showcase/hero-commercial.jpg',
    aspect: '16:9' as Aspect,
    category: 'Marketing',
    label: 'Cinematic product ad',
    prompt: 'Cinematic ad: introduce a new espresso machine in a sunlit kitchen.',
    templateId: 'product-tour',
  },
  {
    id: 'ocean-doc',
    image: './showcase/hero-ocean.jpg',
    aspect: '16:9' as Aspect,
    category: 'Storytelling',
    label: 'Visual explainer',
    prompt: 'Short explainer: narrate a deep-sea exploration story with word-highlighted subtitles.',
    templateId: 'short-lesson',
  },
  {
    id: 'avatar-office',
    image: './showcase/avatar-presenter.jpg',
    aspect: '16:9' as Aspect,
    category: 'Photo Avatar',
    label: 'Team onboarding',
    prompt: 'Welcome aboard: greet a new teammate and walk through their first week in 45 seconds.',
    templateId: 'welcome-aboard',
  },
  {
    id: 'cinema-models',
    image: './showcase/model-cinema.jpg',
    aspect: '16:9' as Aspect,
    category: 'Reporting',
    label: 'Quarterly recap',
    prompt: 'Quarterly recap: highlight key milestones with bold title cards.',
    templateId: 'results-recap',
  },
  {id:'quick-tip',image:'./showcase/hero-ocean.jpg',aspect:'9:16' as Aspect,category:'Social',label:'One quick tip',prompt:'Write a vertical video about reducing plastic waste on a beach trip.',templateId:'vertical-tip'},
  {id:'event',image:'./showcase/hero-studio.jpg',aspect:'1:1' as Aspect,category:'Events',label:'Square invitation',prompt:'Create a square invitation for an open studio evening.',templateId:'event-invite'},
  {id:'three-reasons',image:'./showcase/hero-commercial.jpg',aspect:'9:16' as Aspect,category:'Product',label:'Three reasons',prompt:'List three reasons to make espresso at home in a short vertical video.',templateId:'three-reasons'},
] as const;

const WORKFLOWS = [
  {
    num: '01', label: 'AI Studio', title: 'Direct every scene on a live canvas',
    desc: 'Write scripts scene by scene, place text, shapes and pictures, add background music that steps back while someone speaks, and preview in real time.',
    bullets: ['Eleven editing panels including screen recording, captions, layers and interactivity', 'Shared canvas renderer keeps preview, thumbnails, and export identical', 'Each scene keeps its own take, so changing one never charges you for the others', 'Full undo/redo history that never discards paid takes'],
    image: './showcase/hero-studio.jpg', href: '#/home', cta: 'Open AI Studio',
  },
  {
    num: '02', label: 'Video Agent', title: 'Turn a rough brief into a multi-scene storyboard',
    desc: 'Pick a style, length, shape and presenter. Review and tweak every scene before opening AI Studio.',
    bullets: ['Explainer, product launch, training, and social short presets', 'Writes the scenes with your script source, or divides your own text without one', 'Edit, reorder, or expand scenes before generating any media', 'Opens in AI Studio with one click'],
    image: './showcase/hero-commercial.jpg', href: '#/agent', cta: 'Try Video Agent',
  },
  {
    num: '03', label: 'Photo Avatars', title: 'Animate any consented portrait photo',
    desc: 'Add one clear photo of yourself, a consenting teammate, or a synthetic character and turn it into a reusable presenter.',
    bullets: ['Location and camera details removed in your browser', 'Permission has to be confirmed before a face is animated', 'Full-frame, close-up, and circular cut-out framing controls', 'Works with a still photo, a hosted service or a plugin you add to the local runner'],
    image: './showcase/avatar-presenter.jpg', href: '#/avatars', cta: 'Create an avatar',
  },
  {
    num: '04', label: 'Voices & Audio', title: 'Generate speech or record your own voice',
    desc: 'Browse the voices of your chosen source and hear samples, or upload and record your own voice in the studio.',
    bullets: ['Record with your microphone in the studio', 'Permission of the speaker is asked for every recording', 'Long recordings are divided at quiet moments', 'Background music repeats and gets quieter under speech'],
    image: './showcase/model-cinema.jpg', href: '#/voices', cta: 'Browse voices',
  },
  {
    num: '05', label: 'Video Translate', title: 'Translate projects with side-by-side proofreading',
    desc: 'Duplicate any project into another language, proofread every scene side by side, and generate it again without losing your layout.',
    bullets: ['Side-by-side original and translated script editor', 'Preserves avatars, elements, brand kits, and caption styling', 'Old voices and takes are left out, so nothing plays in the wrong language', 'Download SRT subtitles for every copy'],
    image: './showcase/hero-ocean.jpg', href: '#/translate', cta: 'Open Translate',
  },
] as const;

const CREATOR_TOOLS = [
  { icon: Sparkles, title: 'Text to Video', desc: 'Turn an idea or a full script into a storyboard, then open it in the studio.', href: '#/tool/text-to-video' },
  { icon: ImagePlus, title: 'Photo to Video', desc: 'Turn a single portrait into a speaking presenter with your chosen animation source.', href: '#/avatars?new=video' },
  { icon: AudioLines, title: 'Audio to Video', desc: 'Add a voiceover to your artwork, preview the waveform and export a video.', href: '#/tool/audio-to-video-converter' },
  { icon: Captions, title: 'Captions', desc: 'Time and style subtitles, download SRT or VTT and burn captions into the video.', href: '#/tool/ai-captions' },
  { icon: Palette, title: 'Brand Kits', desc: 'Save your colors and logo once and reach them from every project.', href: '#/brand' },
  { icon: Languages, title: 'Video Translation', desc: 'Translate the script of a project and proofread it before you generate.', href: '#/translate' },
] as const;

export default function Landing({screen}:{screen?:Screen}) {
  const swipe = useRef<{x:number;y:number} | null>(null);
  const { store, providers, toast, bound } = useApp();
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
    handBrief({text:prompt.trim() || (files.attached?'':activeSlide.prompt), aspect:aspect || reference?.aspect || (!prompt.trim()&&!files.attached?activeSlide.aspect:undefined), reference, seconds:reference?.seconds??seconds, avatarId:avatarId || null, files:files.files, localOnly});
  };
  const [importing, setImporting] = useState(false);
  const [slide, setSlide] = useState(1);
  const [paused, setPaused] = useState(() => matchMedia('(prefers-reduced-motion: reduce)').matches);
  const [avatarPaused, setAvatarPaused] = useState(false);
  const [way, setWay] = useState(0);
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
  const activeWay = WORKFLOWS[way]!;

  const openShowcaseTemplate = (templateId: string) => {
    const found = templates.find((t) => t.id === templateId) ?? templates[0]!;
    const selected=avatars.find(a=>a.id===avatarId);
    if (avatarId&&!selected){toast('Choose a presenter with current permission first.');return;}
    const project=projectFromTemplate(found,selected?.id??null);
    if(reference)applyStyle(project,{clip:reference},false);
    openNew(store, project).catch((e: unknown) => toast(messageOf(e)));
  };

  const scrollToSection = (id: string) => {
    setMega(null);
    setMobMenu(false);
    if (screen) { location.hash = '/?section=' + id; return; }
    document.getElementById(id)?.scrollIntoView({ behavior: 'smooth' });
  };

  useEffect(() => {
    const section = new URLSearchParams(location.hash.split('?')[1]).get('section');
    if (!screen && section?.startsWith('hg-')) document.getElementById(section)?.scrollIntoView();
  }, [screen]);

  const repoHref = (subpath = '') => (BRAND.repoUrl ? `${BRAND.repoUrl}${subpath}` : '#/settings');

  const navigation = <div className="hg-nav-wrap" onMouseLeave={() => {if(!pinned.current)setMega(null)}} onBlur={(e)=>{if(e.relatedTarget && !e.currentTarget.contains(e.relatedTarget)){pinned.current=null;setMega(null);setMobMenu(false);}}}>
        <header className={`hg-nav-shell ${mega || mobMenu ? 'open' : ''}`}>
          <div className="hg-nav">
            <a className="hg-logo" href="#/" aria-label={BRAND.name} onClick={returnHome}><img src="./icon.svg" alt="" width="26" height="26"/><span>{BRAND.name}</span></a>
            <i className="hg-nav-div" aria-hidden="true" />
            <nav className="hg-nav-links" aria-label="Primary">
              {([['platform', 'Platform'], ['use-cases', 'Use cases'], ['developers', 'Developers'], ['resources', 'Resources']] as const).map(([id, label]) => (
                <button key={id} type="button" className="hg-nav-btn" aria-expanded={mega === id}
                  onPointerEnter={(e) => { if(e.pointerType === 'mouse'&&!pinned.current) setMega(id); }} onClick={(e)=>{const close=pinned.current===e.currentTarget;pinned.current=close?null:e.currentTarget;setMega(close?null:id)}}>
                  {label}
                </button>
              ))}

              <a className="hg-nav-btn" href="#/platform/enterprise">Enterprise</a>
              <a className="hg-nav-btn" href="#/platform/mcp">MCP</a>
              <a className="hg-nav-btn" href="#/platform/research">Research</a>
              <a className="hg-nav-btn" href="#/platform/pricing">Pricing</a>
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
                  <a className="hg-mega-item" href="#/platform/video-agent" onClick={() => setMega(null)}><b>Video Agent</b><small>Multi-scene storyboards from prompts</small></a>
                  <a className="hg-mega-item" href="#/platform/video-translate" onClick={() => setMega(null)}><b>Video Translate</b><small>Translate scripts with side-by-side review</small></a>
                  <a className="hg-mega-item" href="#/platform/avatars" onClick={() => setMega(null)}><b>AI Avatars</b><small>Photo and recording permission gates</small></a>
                  <a className="hg-mega-item" href="#/platform/identity-vault"><b>Identity Vault</b><small>Review photo permissions for every look</small></a>
                  <a className="hg-mega-item" href="#/platform/mcp"><b>Studio for agents</b><small>Bring a storyboard from your AI agent</small></a>
                  <a className="hg-mega-item" href="#/platform/ai-studio" onClick={() => setMega(null)}><b>AI Studio</b><small>Edit scenes, layers, music, and captions</small></a>
                  <a className="hg-mega-item" href="#/videos" onClick={() => setMega(null)}><b>Exported Videos</b><small>MP4 or WebM, depending on your browser</small></a>
                </div>
              </div>

              <div className="hg-mega-col">
                <div className="hg-mega-head">Stages &amp; Models</div>
                <div className="hg-mega-list">
                  <a className="hg-mega-item" href="#/settings?stage=talking-photo" onClick={() => setMega(null)}><b>Talking Photo</b><small>480p and 720p face animation providers</small></a>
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
                  <a className="hg-mega-item" href="#/slides"><b>PPT to Video</b><small>Build scenes from slides</small></a>
                  <a className="hg-mega-item" href="#/interactive"><b>Interactive Video</b><small>Design viewer choices</small></a>
                  <a className="hg-mega-item" href="#/agent" onClick={() => setMega(null)}><b>AI Video Generator</b><small>Turn scripts into captioned videos</small></a>
                  <a className="hg-mega-item" href="#/avatars?new=video" onClick={() => setMega(null)}><b>Photo Avatar</b><small>Animate any consented portrait photo</small></a>
                  <a className="hg-mega-item" href="#/tool/text-to-video" onClick={() => setMega(null)}><b>Text to Video</b><small>Draft scenes from a brief or outline</small></a>
                  <a className="hg-mega-item" href="#/tool/image-to-video" onClick={() => setMega(null)}><b>Image to Video</b><small>Make a clip with a photo and audio</small></a>
                  <a className="hg-mega-item" href="#/tool/ai-captions" onClick={() => setMega(null)}><b>Captions</b><small>Edit, style and export subtitles</small></a>
                  <a className="hg-mega-item" href="#/voices" onClick={() => setMega(null)}><b>Voice Studio</b><small>Hear the voices of your source</small></a>
                  <a className="hg-mega-item" href="#/tool/talking-avatar" onClick={() => setMega(null)}><b>Talking Avatar</b><small>Animate a cartoon with your voice</small></a>
                  <a className="hg-mega-item" href="#/tool/audio-to-video-converter" onClick={() => setMega(null)}><b>Audio to Video</b><small>Add a voiceover to a picture</small></a>
                  <a className="hg-mega-item" href="#/platform/templates" onClick={() => setMega(null)}><b>Templates</b><small>8 landscape, portrait, and square layouts</small></a>
                  <a className="hg-mega-item" href="#/brand" onClick={() => setMega(null)}><b>Brand Kits</b><small>Your colors and logo, one click away</small></a>
                  <button type="button" className="hg-mega-item" onClick={() => { setMega(null); setImporting(true); }}><b>Import Script</b><small>Open .txt, .md, .srt, or .vtt files</small></button>
                </div>
              </div>
            </div>
            <a className="hg-mega-foot" href="#/home" onClick={() => setMega(null)}>
              <span className="hg-mega-pill"><i aria-hidden="true" />Open Source</span>
              <b>Meet {BRAND.name} Studio</b>
              <span>Run directly in your browser with BYOK or connect your local runner with zero markup.</span>
            </a>
          </div> : null}

          {mega === 'use-cases' ? <div className="hg-mega" role="region" aria-label="Use cases menu">
            <div className="hg-mega-cols cols-3">
              <div className="hg-mega-col">
                <div className="hg-mega-head">Marketing &amp; Growth</div>
                <div className="hg-mega-list">
                  <button type="button" className="hg-mega-item" onClick={() => { setMega(null); openShowcaseTemplate('product-tour'); }}><b>Product Tours</b><small>Walk through launches with title cards</small></button>
                  <button type="button" className="hg-mega-item" onClick={() => { setMega(null); openShowcaseTemplate('vertical-tip'); }}><b>Social Shorts (9:16)</b><small>Tall videos with captions</small></button>
                  <button type="button" className="hg-mega-item" onClick={() => { setMega(null); openShowcaseTemplate('event-invite'); }}><b>Event Invites</b><small>Square announcements ready to share</small></button>
                </div>
              </div>
              <div className="hg-mega-col">
                <div className="hg-mega-head">Teams &amp; Training</div>
                <div className="hg-mega-list">
                  <button type="button" className="hg-mega-item" onClick={() => { setMega(null); openShowcaseTemplate('welcome-aboard'); }}><b>Employee Onboarding</b><small>Greet new people and explain their first days</small></button>
                  <button type="button" className="hg-mega-item" onClick={() => { setMega(null); openShowcaseTemplate('short-lesson'); }}><b>Micro-Learning</b><small>Structured step-by-step explainer lessons</small></button>
                  <button type="button" className="hg-mega-item" onClick={() => { setMega(null); openShowcaseTemplate('quick-update'); }}><b>Weekly Updates</b><small>Fast status recaps without studio gear</small></button>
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

          {mega === 'developers' ? <div className="hg-mega" role="region" aria-label="Developers menu">
            <div className="hg-mega-cols cols-2">
              <div className="hg-mega-col">
                <div className="hg-mega-head">Architecture &amp; Contracts</div>
                <div className="hg-mega-list">
                  <a className="hg-mega-item" href="#/platform/integrations"><b>Integrations</b><small>Explore connected services</small></a>
                  <a className="hg-mega-item" href="#/platform/mcp"><b>Local MCP server</b><small>Validate a storyboard in your agent</small></a>
                  <a className="hg-mega-item" href={repoHref('/blob/main/ARCHITECTURE.md')} target="_blank" rel="noreferrer"><b>Modular Architecture (L0 to L4)</b><small>Provider-neutral contracts and automated boundaries</small></a>
                  <a className="hg-mega-item" href={repoHref('/blob/main/docs/architecture/stages-and-providers.md')} target="_blank" rel="noreferrer"><b>Stage &amp; Provider Matrix</b><small>Compare adapters, limits, and browser CORS status</small></a>
                  <a className="hg-mega-item" href={repoHref('/blob/main/docs/architecture/safety-and-licences.md')} target="_blank" rel="noreferrer"><b>Open Model Licence Audit</b><small>Commercial clearance and dependency traps</small></a>
                </div>
              </div>
              <div className="hg-mega-col">
                <div className="hg-mega-head">Local Runner &amp; Plugins</div>
                <div className="hg-mega-list">
                  <a className="hg-mega-item" href={repoHref('/blob/main/apps/runner/README.md')} target="_blank" rel="noreferrer"><b>Local Runner (Node 22.18 or later)</b><small>Nothing to install, open only to your own computer</small></a>
                  <button type="button" className="hg-mega-item" onClick={() => scrollToSection('hg-engine')}><b>Plugin Contract (plugin.json)</b><small>Connect your own voice or animation model</small></button>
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
                  <a className="hg-mega-item" href="#/platform/templates" onClick={() => setMega(null)}><b>Templates Gallery</b><small>8 original starter layouts ready to customize</small></a>
                  <a className="hg-mega-item" href="#/avatars" onClick={() => setMega(null)}><b>Photo Guidelines</b><small>How to pick clear photos that animate cleanly</small></a>
                </div>
              </div>
              <div className="hg-mega-col">
                <div className="hg-mega-head">Trust &amp; Portability</div>
                <div className="hg-mega-list">
                  <a className="hg-mega-item" href={repoHref('/blob/main/docs/architecture/data-and-deletion.md')} target="_blank" rel="noreferrer"><b>Data &amp; Deletion Spec</b><small>Browser IndexedDB storage and consent stripping</small></a>
                  <a className="hg-mega-item" href={repoHref('/blob/main/docs/architecture/pages-and-runner.md')} target="_blank" rel="noreferrer"><b>GitHub Pages vs Runner</b><small>Browser codecs, session keys, and hardware profiles</small></a>
                  <a className="hg-mega-item" href="#/apps" onClick={() => setMega(null)}><b>Apps Hub</b><small>What works today and what is still open to build</small></a>
                </div>
              </div>
            </div>
          </div> : null}

          {mobMenu ? <div className="hg-mob-menu">
            <div className="hg-mob-grid">
              <a href="#/platform/ai-studio" onClick={() => setMobMenu(false)}>AI Studio</a>
              <a href="#/platform/video-agent" onClick={() => setMobMenu(false)}>Video Agent</a>
              <a href="#/platform/avatars" onClick={() => setMobMenu(false)}>Avatars</a>
              <a href="#/voices" onClick={() => setMobMenu(false)}>Voices</a>
              <a href="#/platform/templates" onClick={() => setMobMenu(false)}>Templates</a>
              <a href="#/tool">Tools</a><a href="#/tool/ai-captions">Captions</a>
              <a href="#/brand" onClick={() => setMobMenu(false)}>Brand</a>
              <a href="#/platform/video-translate" onClick={() => setMobMenu(false)}>Translate</a>
              <a href="#/settings" onClick={() => setMobMenu(false)}>AI Sources</a>
              <a href="#/platform/integrations">Integrations</a><a href="#/platform/enterprise">Enterprise</a>
              <a href="#/platform/pricing">Pricing</a><a href="#/projects">Projects</a>
              <a href="#/platform/mcp">MCP</a><a href="#/platform/research">Research</a>
              <a href="#/platform/identity-vault">Identity Vault</a><a href="#/slides">PPT to Video</a>
              <a href="#/podcast">Video Podcast</a><a href="#/interactive">Interactive Video</a>
            </div>
            {BRAND.repoUrl ? <a className="hg-btn-soft" href={BRAND.repoUrl} target="_blank" rel="noreferrer">View on GitHub</a> : null}
          </div> : null}
        </header>
      </div>;

  return <div className={`hg-page ${paused ? 'hg-paused' : ''}`}>
    <div className="hg-inner-nav">{navigation}</div>
    {screen ? <Product screen={screen}/> : <>
    <div className="hg-hero-bg">

      <div className="hg-banner">
        Introducing Studio for agents.
        <a href="#/platform/mcp">Make videos with a local MCP tool<span> or a storyboard from your chat</span>.</a>
      </div>

      <section className="hg-hero">
        <h1>If you can script it, <span>you can make it</span></h1>
        <p className="hg-hero-sub">Create presenter videos with your choice of voices and avatars. Edit scenes, add captions and export in your browser.</p>

      </section>
        <form className="hg-composer" onSubmit={(e) => { e.preventDefault(); submit(); }} onDragOver={e=>e.preventDefault()} onDrop={e=>{e.preventDefault();if(!files.busy)void files.add(Array.from(e.dataTransfer.files));}}>
          <label className="sr-only" htmlFor="hg-hero-prompt">Describe your video or paste a script</label>
          <textarea id="hg-hero-prompt" rows={2} maxLength={20_000} value={prompt} onChange={(e) => setPrompt(e.target.value)}
            placeholder={files.attached ? 'Add instructions or continue with your files' : activeSlide.prompt}
            onKeyDown={(e) => { if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) { e.preventDefault(); e.currentTarget.form?.requestSubmit(); } }} />

          {files.picker}
          {reference&&<div className="hg-direct" role="status"><span style={{background:reference.color,width:20,height:20,borderRadius:5}}/><small>Reference · {reference.aspect} · {reference.seconds}s · {reference.moving?'Zoom':'Still'} · {reference.color}</small><button type="button" className="hg-pill-btn" onClick={()=>setReference(undefined)}>Remove style</button></div>}
          {!adding && request.error && <Notice tone="danger">{request.error}</Notice>}
          <div className="hg-composer-bar">
            <ComposerControls avatars={avatars} avatarId={avatarId} aspect={aspect} localOnly={localOnly} busy={files.busy} onFiles={()=>setAdding(true)} onGallery={()=>setChoosing(true)} onAvatar={setAvatarId} onAspect={setAspect} onLocal={setLocalOnly}/>
            <div className="hg-composer-right">
              <a className="hg-connect-pill" href="#/platform/mcp">
                <span className="hg-dots" aria-hidden="true">
                  <i style={{ background: '#00c3ff' }} />
                  <i style={{ background: '#6d4aff' }} />
                  <i style={{ background: '#10b981' }} />
                </span>
                Connect your AI agent
              </a>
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

      <Modal open={adding} title="Attach file or link" onClose={()=>{request.cancel();setAdding(false)}}>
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
                <button type="button" className="hg-slide-cta" style={{ border: 0 }} onClick={() => openShowcaseTemplate(activeSlide.templateId)}>
                  Use in Studio <ArrowRight size={13} />
                </button>
                <button type="button" className="hg-glass-ico" aria-label={paused ? 'Play showcase motion' : 'Pause showcase motion'} onClick={() => setPaused((p) => !p)}>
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
        <button type="button" className="hg-carousel-note" onClick={()=>openShowcaseTemplate(activeSlide.templateId)}>Use this example template in Studio <ArrowRight size={14}/></button>
      </div>
    </div>

    <section className="hg-proof" aria-label="Platform highlights">
      <div className="hg-proof-stats">
        <span className="hg-proof-stat"><Check size={16} />Apache-2.0 Open Source</span>
        <i className="hg-proof-sep" aria-hidden="true" />
        <span className="hg-proof-stat"><Cpu size={16} />Browser + Local Node Runner</span>
        <i className="hg-proof-sep" aria-hidden="true" />
        <span className="hg-proof-stat"><ShieldCheck size={16} />Zero Markup · Bring Your Own Keys</span>
      </div>
      <div className="hg-adapters" aria-label="Supported adapters">
        {providers.map((p) => <a href={'#/settings?stage='+p.manifest.stages[0]} key={p.manifest.id}>{p.manifest.name}</a>)}
      </div>
      <p>Choose a source for each step, from speech to presenter animation. <a href="#/settings">Explore AI sources</a></p>
    </section>

    <section id="hg-engine" className="hg-dark-outer">
      <div className="hg-dark">
        <h2>Give your workflow a studio custom-built for open video</h2>
        <p className="hg-dark-sub">Choose a different source for voice, talking photo, script, translation and pictures. Run it from a static page or through the private local runner.</p>
        <a className="hg-btn-white" href="#/home">Launch {BRAND.name} Studio <ArrowRight size={16} /></a>
        <p className="hg-dark-note">Bring your own API keys or local model plugins. Zero markup, and never a source you did not choose.</p>

        <div className="hg-circuit">
          <div className="hg-hub">
            {BRAND.name} Engine
            <span>Modular Contracts · L0 to L4</span>
          </div>
          <div className="hg-wires" aria-hidden="true" />

          <div className="hg-bento-3">
            <div className="hg-dark-box">
              <h3><i>01</i> Your sources</h3>
              <p>Pick a different provider for voice, talking photo, script, translation, and backgrounds.</p>
              <ul className="hg-mini-list">
                {providers.slice(0, 5).map((p, i) => (
                  <li key={p.manifest.id} className={i === 1 ? 'hi' : undefined}>
                    <span>{p.manifest.name}</span>
                    <small>{p.manifest.location}</small>
                  </li>
                ))}
              </ul>
            </div>

            <div className="hg-dark-box">
              <h3><i>02</i> Your workspace</h3>
              <p>Projects, avatars, brand kits and finished takes stay in your browser. Save a project as a file to keep a copy.</p>
              <ul className="hg-mini-list">
                <li><span>projects / scenes</span><small>Autosaved + undo</small></li>
                <li><span>avatars / consent</span><small>Attested locally</small></li>
                <li><span>brand-kits</span><small>Colors &amp; logos</small></li>
                <li><span>voice &amp; face takes</span><small>Reused until you edit</small></li>
              </ul>
            </div>

            <div className="hg-dark-box">
              <h3><i>03</i> Local runner plugins</h3>
              <p>Drop a folder with <code>plugin.json</code> into <code>apps/runner/plugins.local</code> for private CLI or HTTP models.</p>
              <div className="hg-code-box">
                <div><b>$</b> npm run local</div>
                <div>Loopback: http://127.0.0.1:7717</div>
                <div>Auth: Bearer 0600 token</div>
                <div>GPU queue: serial per job</div>
                <div>Stages: voice, talking-photo</div>
              </div>
              <a className="hg-btn-soft" style={{ marginTop: 4 }} href="#/settings">Configure AI sources <ArrowRight size={14} /></a>
            </div>
          </div>
        </div>
      </div>
    </section>

    <section className="hg-aurora-sec">
      <div className="hg-sec-in">
        <span className="hg-tag-cyan"><Sparkles size={13} />Open-source presenters</span>
        <h2>Photo avatars, powered by your choice of model</h2>
        <p className="hg-sec-sub">Upload one clear portrait, confirm permission, and animate it in 480p or 720p with a hosted service or a model on your own computer. No model comes with the app.</p>
        <div className="hg-sec-actions">
          <a className="hg-btn-cyan hg-lg" href="#/avatars?new=video">Create your avatar <ArrowRight size={16} /></a>
          <a className="hg-text-link" href="#/avatars">How avatars work <ArrowRight size={16} /></a>
        </div>

        <div className={`hg-avatar-stage ${avatarPaused ? 'hg-paused' : ''}`}>
          <img className="hg-slide-media hg-motion" src="./showcase/avatar-presenter.jpg" alt="Example: a presenter in an office" />
          <span className="hg-avatar-badge"><i aria-hidden="true" />Example picture</span>
          <div className="hg-avatar-ctrls">
            <button type="button" className="hg-glass-ico" aria-label={avatarPaused ? 'Play preview motion' : 'Pause preview motion'} onClick={() => setAvatarPaused((p) => !p)}>
              {avatarPaused ? <Play size={14} /> : <Pause size={14} />}
            </button>
          </div>
          <div className="hg-avatar-caption">Your script becomes a <b>captioned presenter video</b>.</div>
        </div>
      </div>
    </section>

    <section id="hg-models" className="hg-plain-sec">
      <div className="hg-sec-in">
        <h2>Your choice of video model, in one place</h2>
        <p className="hg-sec-sub">Never locked into a single provider. Choose a source for each step, and see what is sent and what it may cost before anything runs.</p>
        <div className="hg-models-split">
          <a className="hg-model-card" href="#/settings?stage=talking-photo">
            <img src="./showcase/model-cinema.jpg" alt="" />
            <div className="hg-model-body">
              <span className="hg-tag-cyan" style={{ justifySelf: 'start' }}>Modular Adapters</span>
              <h3>Bring Your Own Keys</h3>
              <p>Connect hosted talking-photo, voice, script and picture services from your browser. Costs are estimated first where the service has a known price, and nothing is added on top.</p>
            </div>
          </a>
          <a className="hg-model-card" href="#/settings?stage=voice">
            <img src="./showcase/hero-studio.jpg" alt="" />
            <div className="hg-model-body">
              <span className="hg-tag-cyan" style={{ justifySelf: 'start' }}>Private Loopback</span>
              <h3>Local Model Runner</h3>
              <p>Run voice and talking-photo plugins on your own hardware through a small program that only your own computer can reach. You bring the models.</p>
            </div>
          </a>
        </div>
      </div>
    </section>

    <section className="hg-aurora-sec">
      <div className="hg-sec-in">
        <h2>Every way to make a video</h2>
        <p className="hg-sec-sub">Start from a prompt, a template, a portrait photo, or a voice recording. Everything opens in the same studio.</p>

        <div className="hg-ways">
          <div className="hg-ways-tabs" role="group" aria-label="Creation workflows">
            {WORKFLOWS.map((w, i) => (
              <button key={w.num} type="button" className="hg-way-tab" aria-pressed={way === i} onClick={() => setWay(i)}>
                <i>{w.num}</i><span>{w.label}</span>
              </button>
            ))}
          </div>

          <div className="hg-way-view">
            <div className="hg-way-copy">
              <h3>{keep(activeWay.title)}</h3>
              <p className="muted" style={{ fontSize: 15 }}>{activeWay.desc}</p>
              <ul className="hg-way-bullets">
                {activeWay.bullets.map((b) => <li key={b}><Check size={16} /><span>{b}</span></li>)}
              </ul>
              <div style={{ marginTop: 6 }}>
                <a className="hg-btn-cyan" href={activeWay.href}>{activeWay.cta} <ArrowRight size={15} /></a>
              </div>
            </div>
            <div className="hg-way-preview">
              <img src={activeWay.image} alt={activeWay.label} />
            </div>
          </div>
        </div>
      </div>
    </section>

    <section className="hg-plain-sec">
      <div className="hg-sec-in">
        <h2>Powerful AI tools for any creator</h2>
        <p className="hg-sec-sub">These work today, without creating an account. Some need an AI source you choose. Parts that are still open say so in the app, and are <a className="hg-inline-link" href={repoHref('/blob/main/docs/todo.md')} target="_blank" rel="noreferrer">listed for contributors</a>.</p>
        <div className="hg-tools-grid">
          {CREATOR_TOOLS.map(({ icon: Icon, title, desc, href }) => (
            <a key={title} className="hg-tool-card" href={href}>
              <span className="hg-tool-ico" aria-hidden="true"><Icon size={20} /></span>
              <h3>{keep(title)}</h3>
              <p>{desc}</p>
            </a>
          ))}
        </div>
      </div>
    </section>

    <section className="hg-aurora-sec">
      <div className="hg-sec-in">
        <span className="hg-tag-cyan"><ShieldCheck size={13} />Safety by design</span>
        <h2>Your likeness, protected</h2>
        <p className="hg-sec-sub">Permission checks, a visible AI label, removal of photo details and protection against paying twice are on from the start.</p>
        <div className="hg-trust-grid">
          <div className="hg-trust-card">
            <span className="hg-tool-ico"><FileCheck2 size={20} /></span>
            <h3>Photo &amp; voice consent</h3>
            <p>Avatar photos and voice recordings both need confirmed permission first, and that permission is never part of a project file.</p>
          </div>
          <div className="hg-trust-card">
            <span className="hg-tool-ico"><ShieldCheck size={20} /></span>
            <h3>AI-generated label</h3>
            <p>Every project draws a clear &ldquo;AI-generated&rdquo; badge onto the preview and the exported video. It is on until you turn it off.</p>
          </div>
          <div className="hg-trust-card">
            <span className="hg-tool-ico"><EyeOff size={20} /></span>
            <h3>Photo details removed</h3>
            <p>Pictures you upload are redrawn in your browser before they are saved, so the camera and location details are gone before anything is sent.</p>
          </div>
          <div className="hg-trust-card">
            <span className="hg-tool-ico"><Terminal size={20} /></span>
            <h3>No paying twice by accident</h3>
            <p>Paid requests that were still running when the page closed are remembered, so the app asks before it sends the same thing again.</p>
          </div>
        </div>
      </div>
    </section>

    <section className="hg-plain-sec">
    <div className="hg-sec-in"><h2>What’s new</h2>
    <div className="hg-tools-grid hg-news">{[
    ['Studio for agents','Build a scene plan in chat, then edit every title and line in Studio.','model-cinema','mcp'],
    ['Identity Vault','See which projects use a portrait and manage its permission.','avatar-presenter','identity-vault'],
    ['Engineering notes','Test video export on this device with a one-second sample.','hero-ocean','research']
    ].map(([title,text,image,page])=><a key={title} className="hg-tool-card" href={'#/platform/'+page}><img src={'./showcase/'+image+'.jpg'} loading="lazy" alt=""/><h3>{title} ↗</h3><p>{text}</p></a>)}</div></div>
    </section>

    <section className="hg-closing">
      <h2>Create a video, right in your browser</h2>
      <div className="hg-sec-actions">
        <a className="hg-btn-cyan hg-lg" href="#/home">Open {BRAND.name} Studio <ArrowRight size={17} /></a>
        {BRAND.repoUrl ? <a className="hg-btn-soft" style={{ height: 48, borderRadius: 999, padding: '0 24px' }} href={BRAND.repoUrl} target="_blank" rel="noreferrer">View on GitHub</a> : null}
      </div>
    </section>

    </>}
    <footer className="hg-footer">
      <div className="hg-footer-in">
        <div className="hg-footer-cols">
          <div>
            <h3>Studio</h3>
            <ul>
              <li><a href="#/home">Workspace Home</a></li><li><a href="#/platform/ai-studio">AI Studio</a></li>
              <li><a href="#/projects">Projects</a></li>
              <li><a href="#/agent">Video Agent</a></li>
              <li><a href="#/apps">Apps Hub</a></li>
            </ul>
          </div>
          <div>
            <h3>Assets</h3>
            <ul>
              <li><a href="#/avatars">Photo Avatars</a></li>
              <li><a href="#/voices">Voices</a></li>
              <li><a href="#/templates?tab=recommended">Templates</a></li>
              <li><a href="#/brand">Brand Kits</a></li>
            </ul>
          </div>
          <div>
            <h3>Tools</h3>
            <ul>
              <li><a href="#/translate">Video Translate</a></li>
              <li><a href="#/videos">Exported Videos</a></li>
              <li><a href="#/settings">AI Sources</a></li>
              <li><a href="#/avatars?new=video">Photo to Video</a></li>
            </ul>
          </div>
          <div>
            <h3>Developers</h3>
            <ul>
              <li><a href={repoHref()} target={BRAND.repoUrl ? '_blank' : undefined} rel="noreferrer">GitHub Repository</a></li>
              <li><a href={repoHref('/blob/main/ARCHITECTURE.md')} target={BRAND.repoUrl ? '_blank' : undefined} rel="noreferrer">Architecture Spec</a></li>
              <li><a href={repoHref('/blob/main/apps/runner/README.md')} target={BRAND.repoUrl ? '_blank' : undefined} rel="noreferrer">Local Runner Guide</a></li>
              <li><a href={repoHref('/blob/main/docs/architecture/safety-and-licences.md')} target={BRAND.repoUrl ? '_blank' : undefined} rel="noreferrer">Model Licences</a></li>
            </ul>
          </div>
          <div>
            <h3>Open Source</h3>
            <ul>
              <li><a href={repoHref('/blob/main/LICENSE')} target={BRAND.repoUrl ? '_blank' : undefined} rel="noreferrer">Apache-2.0 License</a></li>
              <li><a href="#/settings">Where keys are kept</a></li>
              <li><a href="#/platform/identity-vault">Identity Vault</a></li>
              <li><a href="#/platform/research">Research</a></li>
              <li><a href={repoHref('/blob/main/docs/todo.md')} target="_blank" rel="noreferrer">What is left to build</a></li>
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

import { useId, useState } from 'react';
import type { Asset } from '@openheygen/contracts';
import { hasConsent } from '@openheygen/studio-core';
import { useUrl } from '../../modules/common/files.tsx';
import { useRoute } from '../../router.ts';
import { useCollection } from '../../services.tsx';
import { PICTURE_TYPES } from '../common/photo.ts';
import { useTabDraft } from '../common/tab-draft.ts';
import { LocalVideo } from '../creative/local-video.tsx';
import { exampleMotion, examplePhoto } from '../creative/local-video-result.tsx';
import { RecentResults } from '../creative/results.tsx';
import { VideoCard } from '../creative/video.tsx';
import { Heading, MediaTool } from './tools.tsx';
import '../creative/creative.css';
import './generated-video.css';

const screens = {
  animation: {
    title: 'Animate a scene',
    summary: 'Describe what moves and how it should look, then make an animated clip for your video.',
    ideas: [
      ['Clay figures', 'Stop-motion clay animation. A little green frog springs off a pebble and lands on a lily pad. The leaf dips under its weight.'],
      ['Paper cutouts', 'Layered paper animation. A copper sun rises behind cut paper hills as three black birds fly past.'],
      ['Ink drawing', 'Hand-drawn black ink on cream paper. A tiny flower uncurls from a bud, swaying in the breeze.'],
    ],
  },
  video: {
    title: 'Generate a video',
    summary: 'Turn a description into a short video, then add it to your project or download it.',
    ideas: [
      ['Product close-up', 'A close shot of an espresso machine pouring coffee into a blue cup. Warm side light catches a rising curl of steam.'],
      ['Underwater', exampleMotion],
      ['Wide landscape', 'A narrow river winds through pale mountains. The camera follows its path as sunlight cuts through the clouds.'],
    ],
  },
  photo: {
    title: 'Photo in motion',
    summary: 'Choose a photo and describe what should move to turn the picture into a short video.',
    ideas: [['Underwater', exampleMotion]],
  },
} as const;
type Mode = keyof typeof screens;

function PhotoGeneration({ initial }: { initial: string }) {
  const [choice, choose] = useState(initial);
  const assets = useCollection('assets');
  const avatars = useCollection('avatars');
  const photos = assets && avatars && assets.filter(a => a.kind === 'image' &&
    PICTURE_TYPES.includes(a.blob.type) && !avatars.some(p => p.photoAssetId === a.id && !hasConsent(p)));
  const selected = photos?.find(p => p.id === choice);
  return <ShotMaker mode="photo" library={{
    photos: photos ?? [], selected, choose, missing: !!choice && !!photos && !selected,
  }}/>;
}

function ShotMaker({ mode, library }: { mode: Mode; library?: {
  photos: Asset[]; selected?: Asset; choose: (id: string) => void; missing: boolean;
} }) {
  const id = useId();
  const { title, summary, ideas } = screens[mode];
  const photo = mode === 'photo';
  const { draft, patch } = useTabDraft('shot-' + mode, { prompt: photo ? '' : String(ideas[0][1]) }, d => d.prompt.length <= 2000);
  const [model, select] = useState(0);
  const [busy, setBusy] = useState(false);
  const selected = library?.selected;
  const url = useUrl(selected?.blob);
  const props = { id, text: draft.prompt, onText: (prompt: string) => patch({ prompt }), requireImage: photo, onBusy: setBusy };
  return <section className="hp-split ht-split ht-generate">
    <div>
      <Heading title={title}>{summary}</Heading>
      {photo ? <>
        {library && library.photos.length > 0 && model === 0 && <label className="ht-photo-select">Photo from Media
          <select disabled={busy} value={selected?.id ?? ''} onChange={e => library.choose(e.target.value)}>
            <option value="">Choose a saved photo</option>
            {library.photos.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}
          </select>
        </label>}
        {library?.missing && <p role="status">This photo is unavailable. Choose another or <a href="#/platform/permissions">review its permission</a>.</p>}
        {selected ? <figure>
          {url && <img src={url} alt={selected.name}/>}
          <figcaption>{model === 0 ? 'Choose “Use selected picture” to add this photo to your shot.' :
            'Open “First frame” and choose ' + selected.name + ' from Media.'}</figcaption>
        </figure> : <figure>
          <img src={examplePhoto} alt="A jellyfish under water"/>
          <figcaption>Example photo · Select “Use example photo” to try it.</figcaption>
        </figure>}
      </> : <>
        <h2>Try a description</h2>
        <div className="ht-actions" role="group" aria-label="Example descriptions">
          {ideas.map(([name, prompt]) => <button key={name} className="btn" disabled={busy}
            aria-pressed={draft.prompt === prompt} onClick={() => {
              patch({ prompt });
              document.getElementById(id)?.focus();
            }}>{name}</button>)}
        </div>
        <a href="#/tool/text-to-video">Start with a script and multiple scenes</a>
      </>}
    </div>
    <div className="cr cr-panel">
      <label className="ht-shot-source">Make the clip with
        <select value={model} disabled={busy} onChange={e => select(Number(e.target.value))}>
          <option value={0}>This computer · Free model</option>
          {!photo && <option value={1}>fal · From text · Paid, needs your key</option>}
          <option value={2}>fal · From a photo · Paid, needs your key</option>
        </select>
      </label>
      {model === 0
        ? <LocalVideo key={selected?.id} {...props} selectedPicture={selected?.id} active/>
        : <VideoCard {...props} model={model - 1} onModel={index => select(index + 1)}/>}
      <RecentResults kind="video"/>
    </div>
  </section>;
}

export function GeneratedVideo({ mode }: { mode: Mode }) {
  const { query } = useRoute();
  const generated = query.get('motion') === 'generated';
  const picture = query.get('picture') ?? '';
  if (mode !== 'photo') return <ShotMaker key={mode} mode={mode}/>;
  return <>
    <nav className="ht-photo-method" aria-label="How to animate a photo">
      <a href="#/tool/image-to-video" aria-current={!generated ? 'page' : undefined}>Camera moves · In browser</a>
      <a href={generated ? '#/tool/image-to-video?' + query.toString() : '#/tool/image-to-video?motion=generated'} aria-current={generated ? 'page' : undefined}>Generate motion · Needs a model</a>
    </nav>
    {generated ? <PhotoGeneration key={picture} initial={picture}/> : <MediaTool audioFirst={false}/>}
  </>;
}

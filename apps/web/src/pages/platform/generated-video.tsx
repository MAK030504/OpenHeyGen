import { useId, useState } from 'react';
import type { Asset } from '@openheygen/contracts';
import { permitted } from '@openheygen/studio-core';
import { useUrl } from '../../modules/common/files.tsx';
import { DraftBar, type MediaDraft } from '../../modules/common/media-draft.tsx';
import { useRoute } from '../../router.ts';
import { useCollection } from '../../services.tsx';
import { PICTURE_TYPES } from '../common/photo.ts';
import { useTabDraft } from '../common/tab-draft.ts';
import { useToolDraft } from '../common/tool-draft.ts';
import { LocalVideo } from '../creative/local-video.tsx';
import type { PhotoEdits, PhotoShot } from '../creative/motion-input.ts';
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

function PhotoGeneration({ initial, prompt }: { initial: string; prompt: string }) {
  const [chosen, choose] = useState<string>();
  const { query } = useRoute();
  const shape = query.get('aspect');
  const seconds = Number(query.get('seconds'));
  // Suggest matching camera settings for a new shot. An explicitly saved shot wins.
  const draft = useToolDraft<PhotoShot>('generated-photo', {
    prompt, model: 0, seed: '42', pin: true, resolution: '720p',
    ratio: shape === '9:16' || shape === '1:1' ? shape : '16:9',
    seconds: seconds === 4 || seconds === 5 ? seconds : 3,
    duration: [3, 5, 8, 10].includes(seconds) ? seconds + 's' : '5s',
  });
  const assets = useCollection('assets');
  const avatars = useCollection('avatars');
  const photos = assets && avatars && assets.filter(a => a.kind === 'image' &&
    PICTURE_TYPES.includes(a.blob.type) && !avatars.some(p => p.photoAssetId === a.id &&
      !permitted(p, draft.value.model === 0 ? 'use' : 'share')));
  const active = draft.value.frame?.sourceId;
  const choice = chosen ?? (initial || active);
  const selected = photos?.find(p => p.id === choice);
  const blocked = !!active && !photos?.some(p => p.id === active);
  if (!draft.ready) return <p role="status">Opening your photo draft…</p>;
  return <ShotMaker mode="photo" text={draft.value.prompt}
    onText={prompt => draft.set(prev => ({...prev, prompt}))}
    library={{
      draft, photos: photos ?? [], selected, choose, blocked,
      missing: !!photos && ((!!choice && !selected) || blocked),
    }}/>;
}

function ShotMaker({ mode, library, text, onText }: { mode: Mode; text: string; onText: (prompt: string) => void; library?: {
  draft: MediaDraft<PhotoShot>; photos: Asset[]; selected?: Asset; choose: (id: string) => void; missing: boolean; blocked: boolean;
} }) {
  const id = useId();
  const { title, summary, ideas } = screens[mode];
  const photo = mode === 'photo';
  const [temporaryModel, setModel] = useState(0);
  const [busy, setBusy] = useState(false);
  const edits: PhotoEdits | undefined = library && {
    value: library.draft.value,
    blocked: library.blocked,
    patch: fields => library.draft.set(prev => ({ ...prev, ...fields })),
  };
  const model = edits?.value.model ?? temporaryModel;
  const select = (model: number) => edits ? edits.patch({ model }) : setModel(model);
  const selected = library?.selected;
  const frame = edits?.value.frame;
  const replacement = selected?.id === frame?.sourceId ? undefined : selected;
  const url = useUrl(frame?.blob ?? selected?.blob);
  const props = { id, edits, text, requireImage: photo, onBusy: setBusy, onText };
  return <section className="hp-split ht-split ht-generate">
    <div>
      <Heading title={title}>{summary}</Heading>
      {photo ? <>
        {library && library.photos.length > 0 && <label className="ht-photo-select">Photo from Media
          <select disabled={busy} value={selected?.id ?? ''} onChange={e => library.choose(e.target.value)}>
            <option value="">Choose a saved photo</option>
            {library.photos.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}
          </select>
        </label>}
        {library?.missing && <p role="status">A saved photo is unavailable for this model. Choose another or <a href="#/platform/permissions">review its permission</a>.</p>}
        {frame || selected ? <figure>
          {url && <img src={url} alt={frame ? 'Current photo for this shot' : selected?.name}/>}
          <figcaption>{frame ? 'Current photo for this shot.' : 'Choose “Use selected picture” to add this photo.'}
            {frame && selected && frame.sourceId !== selected.id && ' Choose “Use selected picture” to replace it with ' + selected.name + '.'}
          </figcaption>
        </figure> : <figure>
          <img src={examplePhoto} alt="A jellyfish under water"/>
          <figcaption>Example photo · Select “Use example photo” to try it.</figcaption>
        </figure>}
      </> : <>
        <h2>Try a description</h2>
        <div className="ht-actions" role="group" aria-label="Example descriptions">
          {ideas.map(([name, prompt]) => <button key={name} className="btn" disabled={busy}
            aria-pressed={text === prompt} onClick={() => {
              onText(prompt);
              document.getElementById(id)?.focus();
            }}>{name}</button>)}
        </div>
        <a href="#/tool/text-to-video">Start with a script and multiple scenes</a>
      </>}
    </div>
    <div className="cr cr-panel" inert={library?.draft.saving}>
      <label className="ht-shot-source">Make the clip with
        <select value={model} disabled={busy} onChange={e => select(Number(e.target.value))}>
          <option value={0}>This computer · Free model</option>
          {!photo && <option value={1}>fal · From text · Paid, needs your key</option>}
          <option value={2}>fal · From a photo · Paid, needs your key</option>
        </select>
      </label>
      {model === 0
        ? <LocalVideo {...props} selectedPicture={replacement?.id} active/>
        : <VideoCard {...props} selectedPicture={replacement} model={model - 1} onModel={index => select(index + 1)}/>}
      {library && <DraftBar draft={library.draft} locked={busy}
        savedMessage="Saved in this browser. Confirm permission again when reopening."/>}
      <RecentResults kind="video"/>
    </div>
  </section>;
}

function ShotDraft({ mode, picture = '' }: { mode: Mode; picture?: string }) {
  const { draft, patch } = useTabDraft('shot-' + mode, {
    prompt: mode === 'photo' ? '' : String(screens[mode].ideas[0][1]),
  }, d => d.prompt.length <= 2000);
  if (mode === 'photo') return <PhotoGeneration initial={picture} prompt={draft.prompt}/>;
  return <ShotMaker mode={mode} text={draft.prompt} onText={prompt => patch({prompt})}/>;
}

export function GeneratedVideo({ mode }: { mode: Mode }) {
  const { query } = useRoute();
  const generated = query.get('motion') === 'generated';
  const picture = query.get('picture') ?? '';
  if (mode !== 'photo') return <ShotDraft key={mode} mode={mode}/>;
  return <>
    <nav className="ht-photo-method" aria-label="How to animate a photo">
      <a href="#/tool/image-to-video" aria-current={!generated ? 'page' : undefined}>Camera moves · In browser</a>
      <a href={generated ? '#/tool/image-to-video?' + query.toString() : '#/tool/image-to-video?motion=generated'} aria-current={generated ? 'page' : undefined}>Generate motion · Needs a model</a>
    </nav>
    {generated ? <ShotDraft key={picture} mode="photo" picture={picture}/> : <MediaTool audioFirst={false}/>}
  </>;
}

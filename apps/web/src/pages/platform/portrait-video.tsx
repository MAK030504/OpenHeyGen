import { useEffect, useState } from 'react';
import { checkPermission, permitted } from '@openheygen/studio-core';
import type { Asset, Avatar } from '@openheygen/contracts';
import { Button, Notice } from '@openheygen/ui-theme';
import { Film, Mic, UserRound } from 'lucide-react';
import { Recorder } from '../../editor/audio.tsx';
import { images, inspect, useFile, useUrl, type Media } from '../../modules/common/files.tsx';
import { inputTracks } from '../../modules/common/media-input.ts';
import { useFaceEdit, type LipModel, type Reference, type SyncMode } from '../../modules/common/face-edit.tsx';
import { useApp, useCollection } from '../../services.tsx';
import { starterPhoto, starters } from '../avatars/starters.ts';
import { Permissions } from '../avatars/permissions.tsx';
import { cleanPicture } from '../common/photo.ts';
import { useTask } from '../common/use-task.ts';
import { useToolDraft } from '../common/tool-draft.ts';
import { openShot } from '../creative/local-video-result.tsx';
import { ImageRunnerConnection } from '../settings/image-runner.tsx';
import { renderQuick } from './quick-video.ts';
import { Heading } from './tools.tsx';
import './portrait-tools.css';

const blank = (): Reference => ({id: crypto.randomUUID(), target: ''});
const canSwap = (person: Avatar) => permitted(person, 'derive') && permitted(person, 'share');
type EditDraft = {
  clip?: Media; references: Reference[]; directions: string; keepAudio: boolean;
  audio?: File; syncMode: SyncMode; lipModel: LipModel;
  result?: Media & {id: string};
};

function PortraitPicker({ person, index, avatars, change, remove }: {
  person: Reference; index: number; avatars: Avatar[];
  change: (patch: Partial<Reference>) => void; remove?: () => void;
}) {
  const {store} = useApp();
  const task = useTask();
  const url = useUrl(person.portrait?.blob);
  const current = avatars.find(a => a.id === person.source?.id);
  const revoked = person.source && (!current || !canSwap(current) ||
    current.photoAssetId !== person.source.assetId || current.consent.attestedAt !== person.source.attestedAt);
  function pick(file?: File, avatar?: Avatar) {
    change({portrait: undefined, source: undefined, agreed: false});
    void task.run(async ({signal}) => {
      const stored = avatar && await store.assets.get(avatar.photoAssetId);
      if (avatar) {
        if (!stored) throw Error('Choose a saved portrait with a photo.');
        await checkPermission(store, avatar, 'derive');
        await checkPermission(store, avatar, 'share');
      }
      const picture = file ?? stored?.blob;
      if (!picture) return;
      const portrait = await inspect(await cleanPicture(picture, {minSide: 256}), file?.name || avatar!.name, images);
      signal.throwIfAborted();
      change({
        portrait, agreed: false,
        source: avatar && { id: avatar.id, assetId: avatar.photoAssetId, attestedAt: avatar.consent.attestedAt },
      });
    });
  }
  return <fieldset className="pt-ref">
    <legend>Face {index + 1}</legend>
    <label>Who should change?
      <input type="text" placeholder="The speaker in the blue shirt" maxLength={300} value={person.target}
        onChange={e => change({ target: e.target.value, agreed: false })}/>
    </label>
    <div className="ht-actions">
      <label className="btn">Choose a portrait
        <input className="sr-only" type="file" aria-label={'Portrait ' + (index + 1)} accept={images} disabled={task.busy}
          onChange={e => { const file = e.target.files?.[0]; e.target.value = ''; if (file) pick(file); }}/>
      </label>
      {avatars.length > 0 && <select aria-label={'Saved portrait ' + (index + 1)} disabled={task.busy}
        value={person.source?.id ?? ''} onChange={e => pick(undefined, avatars.find(a => a.id === e.target.value))}>
        <option value="">Saved portraits</option>
        {avatars.map(a => <option key={a.id} value={a.id} disabled={!canSwap(a)}>
          {a.name}{!canSwap(a) && ' · Needs edit and sharing permission'}
        </option>)}
      </select>}
      {remove && <Button onClick={remove}>Remove face {index + 1}</Button>}
    </div>
    {task.busy && <small role="status">Opening portrait…</small>}
    {task.error && <Notice tone="danger">{task.error}</Notice>}
    {person.portrait && <div className="pt-person">
      <img src={url || undefined} alt={person.portrait.name}/>
      {revoked ? <a href="#/platform/permissions">Review permission and select the portrait again.</a> :
        <label className="pg-choice"><input type="checkbox" checked={!!person.agreed}
          onChange={e => change({ agreed: e.target.checked })}/>
          I can send this portrait to the provider and use it for this face swap.
        </label>}
    </div>}
  </fieldset>;
}

function Result({ result, busy }: {result: Media; busy: boolean}) {
  const {store} = useApp();
  const url = useUrl(result.blob);
  const task = useTask();
  const [saved, remember] = useState<Asset>();
  const extension = result.blob.type.startsWith('video/mp4') ? '.mp4' : result.blob.type.startsWith('video/quicktime') ? '.mov' : '.webm';
  const name = result.name + extension;
  const save = (edit: boolean) => task.run(async ({signal}) => {
    const asset = saved ?? await store.addAsset({kind: 'video', name, blob: result.blob, creative: {kind: 'video'}});
    remember(asset);
    if (edit) {
      const tracks = await inputTracks(result, signal);
      await openShot(store, {...asset, width: result.width, height: result.height}, signal, !!tracks.audio);
    }
  });
  return <section className="pt-result">
    <h2>Last result · {result.name}</h2>
    <video src={url || undefined} controls playsInline/>
    <div className="ht-actions">
      <a className="btn" href={url} download={name}>Download</a>
      <Button disabled={busy || task.busy || !!saved} onClick={() => void save(false)}>{saved ? 'Saved' : 'Save to library'}</Button>
      <Button disabled={busy || task.busy} onClick={() => void save(true)}>Edit in Studio</Button>
    </div>
    {task.error && <Notice tone="danger">{task.error}</Notice>}
  </section>;
}

function PortraitVideo({sync}: {sync: boolean}) {
  const edit = useFaceEdit(false);
  const file = useFile(sync ? undefined : 'video/mp4,video/quicktime');
  const avatars = useCollection('avatars') ?? [];
  const draft = useToolDraft<EditDraft>(sync ? 'video-lip-sync' : 'video-face-swap', {
    references: [blank()], directions: '', keepAudio: true, syncMode: 'cut_off', lipModel: 'lipsync-2',
  });
  const {clip, references, directions, keepAudio, audio, syncMode, lipModel, result} = draft.value;
  const change = (patch: Partial<EditDraft>) => draft.set(d => ({...d, ...patch}));
  const update = (fn: (list: Reference[]) => Reference[]) => draft.set(d => ({...d, references: fn(d.references)}));
  const setAudio = (audio?: File) => change({audio});
  const audioUrl = useUrl(audio);
  const [mic, record] = useState(false);
  const [review, showReview] = useState(false);
  const example = useTask();
  const [progress, report] = useState<number>();
  const replaceClip = (clip?: Media) => change({clip, references: references.map(p => ({...p, agreed: false}))});
  useEffect(() => {
    if (!file.media || !draft.ready) return;
    replaceClip(file.media);
    file.reset();
  }, [file.media, draft.ready]);
  const clipUrl = useUrl(clip?.blob);
  const busy = !draft.ready || draft.saving || edit.busy || example.busy;
  const prepared = sync ? !!audio && !mic : references.every(p => p.target.trim() && p.portrait && p.agreed &&
    (!p.source || avatars.some(a => a.id === p.source!.id && canSwap(a) &&
      a.photoAssetId === p.source!.assetId && a.consent.attestedAt === p.source!.attestedAt)));
  function exampleInputs() {
    void example.run(async ({signal}) => {
      report(undefined);
      const picture = await inspect(await starterPhoto(starters[1], signal), 'Ellis', images);
      const source = await renderQuick({
        title: '', motion: 'Push in', aspect: '1:1', picture, seconds: 5.5, waveform: false, consent: null,
      }, true, signal, report);
      const video = await inspect(source, 'Example · Ellis');
      if (sync) {
        const response = await fetch('./showcase/speech.wav', {signal});
        if (!response.ok) throw Error('The example recording is unavailable. Choose your own recording.');
        const voice = await response.blob();
        signal.throwIfAborted();
        change({clip: video, audio: new File([voice], 'Example narration.wav', {type:'audio/wav'})});
      } else {
        const portrait = await inspect(await starterPhoto(starters[2], signal), 'Jo', images);
        signal.throwIfAborted();
        change({clip: video, references: [{...blank(), target: 'the person in the center', portrait}]});
      }
    });
  }
  async function submit() {
    if (!clip || busy || !prepared) return;
    const output = await edit.run(clip, sync
      ? {kind: 'lipsync', audio: audio!, syncMode, lipModel}
      : {kind: 'recast', people: references, prompt: directions, facesOnly: true, keepAudio});
    if (output) change({result: {...output, id: crypto.randomUUID()}});
  }
  const {provider} = edit;
  return <section className="hp-split ht-split pt-video">
    <div>
      <Heading title={sync ? 'Match lips to speech' : 'Swap faces in a video'}>
        {sync ? 'Match one visible speaker’s mouth movements to a new recording.' :
          'Replace up to three faces in a short clip using portraits you have permission to share.'}
      </Heading>
      {clip ? <div className="pt-source">
        <video aria-label="Original clip" src={clipUrl || undefined} playsInline controls/>
        <small>{clip.name} · {clip.seconds.toFixed(1)} s · {clip.width} × {clip.height}</small>
      </div> : <div className="pt-example">
        <img src={starters[1].photo} alt="Ellis, a fictional presenter"/>
        <div>
          <b>Example with Ellis</b>
          <p>Make a short clip from a fictional portrait and try {sync ? 'a sample recording' : 'a second portrait'}. Preparing it is free.</p>
          {example.busy ? <div className="ht-actions">
            <progress aria-label="Preparing example" max="1" value={progress}/>
            <Button onClick={example.cancel}>Cancel</Button>
          </div> : <Button disabled={busy || mic || !!audio || references.some(p => !!p.portrait || !!p.target)}
            onClick={exampleInputs}>Use example files</Button>}
        </div>
      </div>}
      {example.error && <Notice tone="danger">{example.error}</Notice>}
      <div className="pt-rate">
        <b>Paid service · {sync ? 'Sync Lipsync 2' : 'Kling O1 Edit'}</b>
        <p>Requires your own fal key. After confirmation, fal receives the selected files and directions. Anyone with a file link may be able to view it. <a href="https://fal.ai/pricing" target="_blank" rel="noreferrer">Check current rates</a>.</p>
        <details open={!edit.ready}>
          <summary>{edit.ready ? 'Connected · Manage connection' : 'Set up your connection'}</summary>
          {!edit.ready && <p>Open <strong>Start with provider</strong> on your computer, choose fal and enter your key there. Keep that window open while you work.</p>}
          {provider?.imageRunner && <details>
            <summary>Advanced · Pair with this browser</summary>
            <ImageRunnerConnection provider={provider} runner={provider.imageRunner}/>
          </details>}
        </details>
      </div>
    </div>
    <div className="hp-box ht-card">
      <div className="ht-actions">
        <Button disabled={busy || mic || !draft.canUndo} onClick={draft.undo}>Undo</Button>
        <Button disabled={busy || mic || !draft.canRedo} onClick={draft.redo}>Redo</Button>
        <Button disabled={busy || mic || draft.saved} onClick={() => {
          // Saved drafts reopen with the selected files but no permission to upload them.
          void draft.save({...draft.value, references: references.map(p => ({...p, agreed: false}))});
        }}>{draft.saving ? 'Saving…' : draft.saved ? 'Saved' : 'Save draft'}</Button>
        <Button disabled={busy || mic} onClick={() => {
          if (window.confirm('Remove these files and edits from this draft? Files saved to your library will stay there.')) {
            edit.reset();
            example.cancel();
            void draft.clear();
          }
        }}>Clear draft</Button>
      </div>
      <small>Save the files and settings in this browser. Confirm portrait permissions again after saving.</small>
      {draft.error && <Notice tone="danger">{draft.error}</Notice>}
      <fieldset disabled={busy}>
        <h2><Film/>Original clip</h2>
        {file.input}
        <div className="ht-actions">
          <Button onClick={file.choose}>{clip ? 'Change video' : 'Choose video'}</Button>
          <Button onClick={file.library}>Library</Button>
          {clip && <Button onClick={() => replaceClip()}>Remove video</Button>}
        </div>
        <small>{sync ? 'MP4, MOV or WebM with one speaker.' : 'MP4 or MOV, 3–10 seconds, 720 to 2160 pixels on each side and 24 to 60 frames per second.'} Use up to 11 MB across all files.</small>
        {sync ? <>
          <h2><Mic/>New recording</h2>
          {mic ? <div className="ht-recorder">
            <Recorder local script="" onUse={async blob => {
              setAudio(new File([blob], 'My recording.wav', {type: blob.type}));
              record(false);
            }}/>
            <Button onClick={() => record(false)}>Close recorder</Button>
          </div> : <div className="ht-actions">
            <label className="btn">Choose recording
              <input type="file" className="sr-only" aria-label="New recording" accept="audio/wav,audio/mpeg,audio/mp4,audio/ogg,audio/aac,video/mp4,video/webm"
                onChange={e => {const item = e.target.files?.[0]; e.target.value = ''; if (item) setAudio(item);}}/>
            </label>
            <Button onClick={() => record(true)}>Use microphone</Button>
            {audio && <Button onClick={() => setAudio(undefined)}>Remove recording</Button>}
          </div>}
          {audio && <><small>{audio.name}</small><audio controls src={audioUrl || undefined}/></>}
          <small>Choose a recording or a dubbed video. We extract the voice track from videos in your browser.</small>
          <label>When the lengths differ
            <select value={syncMode} onChange={e => change({syncMode:e.target.value as SyncMode})}>
              <option value="cut_off">Stop at the shorter track</option>
              <option value="loop">Repeat the video</option>
              <option value="bounce">Play forward and backward</option>
              <option value="silence">Pad with silence</option>
              <option value="remap">Adjust video speed</option>
            </select>
          </label>
          <label>Quality
            <select value={lipModel} onChange={e => change({lipModel:e.target.value as LipModel})}>
              <option value="lipsync-2">Standard</option>
              <option value="lipsync-2-pro">Pro · Higher price</option>
            </select>
          </label>
        </> : <>
          <h2><UserRound/>Replacement portraits</h2>
          <small>Choose one clear face per photo. Details outside the face can change, so check the result before sharing.</small>
          {avatars.length > 0 && <Button onClick={() => showReview(true)}>Review edit and sharing permissions</Button>}
          {review && <Permissions close={() => showReview(false)}/>}
          {references.map((person, i) => <PortraitPicker key={person.id} person={person} index={i} avatars={avatars}
            change={patch => update(list => list.map(item => item.id === person.id ? {...item, ...patch} : item))}
            remove={references.length === 1 ? undefined : () => update(list => list.filter(item => item.id !== person.id))}/>)}
          {references.length < 3 && <Button onClick={() => update(list => [...list, blank()])}>Swap another face</Button>}
          <label>Extra directions (optional)
            <textarea rows={2} value={directions} maxLength={1000} onChange={e => change({directions:e.target.value})}
              placeholder="Keep the speaker’s round glasses and the original shadows."/>
          </label>
          <label className="pg-choice"><input type="checkbox" checked={keepAudio}
            onChange={e => change({keepAudio:e.target.checked})}/>Keep the original sound</label>
        </>}
        <small>Only use material you can share and change. Everyone in the video and recordings must agree.</small>
        {edit.ready ? <button className="hg-btn-cyan" disabled={!clip || !prepared || busy} onClick={submit}>
          {sync ? 'Match lip movements' : 'Swap faces'} · Paid
        </button> : <small>Set up your connection before generating a video.</small>}
      </fieldset>
      {edit.status}
      {result && <Result key={result.id} result={result} busy={busy}/>}
    </div>
  </section>;
}

export function FaceSwapTool() { return <PortraitVideo sync={false}/>; }
export function LipSyncTool() { return <PortraitVideo sync/>; }

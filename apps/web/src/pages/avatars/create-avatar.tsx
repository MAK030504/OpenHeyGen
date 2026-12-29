import { bindConsent } from '@openheygen/studio-core';
import type { Avatar, VoiceChoice } from '@openheygen/contracts';
import { Button, Field, Notice } from '@openheygen/ui-theme';
import { Camera, ArrowLeft, AudioLines, CircleUserRound, ImagePlus, PenLine, Sparkles, UserRound, Video } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { useApp } from '../../services.tsx';
import { CameraPortrait } from './camera.tsx';
import { VideoPortrait } from './looks.tsx';
import { money } from '../common/format.ts';
import { cleanPicture, PICTURE_TYPES } from '../common/photo.ts';
import { DataNote, SetupNotice, sourceState } from '../common/sources.tsx';
import { progressText, useTask } from '../common/use-task.ts';
import { VoiceDialog } from '../voices/dialog.tsx';
import { PhotoScene } from './art.tsx';
import { ConsentFields, consentFrom, NO_CONSENT } from './consent.tsx';
import { Pop } from './pop.tsx';
import './avatars.css';

/** Below this a face has too little detail to animate. */
const MIN_SIDE = 256;
const MAX_SCRIPT = 2000;
const SAMPLE = 'Hello, and welcome. In the next minute I will show you one idea, why it matters, and one thing you can try today.';
export interface FirstVideo { script: string; voice: VoiceChoice | null }
/** first = the words to start with. who = the photo is there, now its name and the permission. */
type Step = 'first' | 'generate' | 'frame' | 'camera' | 'who';

/** The picture at the left, the questions at the right. withScript also asks for the first words and a voice. */
export function CreateAvatar({ withScript = false, startsVideo = false, begin = 'first', onSaved }: { withScript?: boolean; startsVideo?: boolean; begin?: 'first' | 'generate' | 'frame' | 'camera'; onSaved: (a: Avatar, first: FirstVideo) => void | Promise<void> }) {
  const app = useApp(); const file = useRef<HTMLInputElement>(null);
  const [step, setStep] = useState<Step>(begin); const [made, setMade] = useState(false); const [photo, setPhoto] = useState<Blob | null>(null); const [name, setName] = useState('');
  const [consent, setConsent] = useState(NO_CONSENT); const [prompt, setPrompt] = useState(''); const [over, setOver] = useState(false);
  const [script, setScript] = useState(''); const [voice, setVoice] = useState<VoiceChoice | null>(null); const [choosing, setChoosing] = useState(false);
  const [url, setUrl] = useState<string>();
  useEffect(() => { if (!photo) return setUrl(undefined); const u = URL.createObjectURL(photo); setUrl(u); return () => URL.revokeObjectURL(u); }, [photo]);
  const making = useTask(); const saving = useTask();
  const [saved, setSaved] = useState<Avatar>();
  const image = app.bound('image'); const face = sourceState(app, 'talking-photo');

  // A new photo is a new person, so it needs a new confirmation.
  const accept = (b: Blob | undefined, generated: boolean) => { if (b) { setPhoto(b); setMade(generated); setConsent(NO_CONSENT); setStep('who'); } };
  const upload = (picked: File | undefined) => {
    if (!picked || saving.busy) return;
    setConsent(NO_CONSENT);
    void making.run(() => cleanPicture(picked, { minSide: MIN_SIDE })).then((b) => accept(b, false));
  };
  const generate = () => making.run(async (ctx) => {
    const stage = image?.adapter.image;
    if (!image || !stage) throw new Error('Choose an image source in AI sources first.');
    if (image.adapter.manifest.location === 'remote' &&
        !confirm(`Send your description to ${image.adapter.manifest.name} to generate a portrait? Estimated cost ${money(stage.estimate())}`)) return;
    const result = await stage.create({ prompt: `Photo portrait of a fictional adult who does not exist. Head and shoulders, facing the camera, mouth closed, even light, plain background. ${prompt.trim()}`, aspect: '1:1' }, { credentials: image.credentials, ...ctx });
    return cleanPicture(result.image);
  }).then((b) => accept(b, true));
  const save = () => saving.run(async () => {
    const agreed = consentFrom(consent);
    if (!photo || !agreed) return;
    const consentRecord = await bindConsent(agreed, photo);
    const asset = await app.store.addAsset({ kind: 'image', name: name.trim(), blob: photo });
    const avatar: Avatar = { id: crypto.randomUUID(), name: name.trim(), photoAssetId: asset.id, voice, consent: consentRecord, createdAt: Date.now() };
    try { await app.store.avatars.put(avatar); }
    catch (error) { await app.store.assets.remove(asset.id); throw error; }
    try { await onSaved(avatar, { script: script.trim(), voice }); }
    catch (error) { setSaved(avatar); throw error; }
  });
  const missing = !photo ? 'Add a photo to continue.' : !name.trim() ? 'Give the avatar a name.' : !consent.basis ? 'Say who is in the photo.' : !consent.ticked ? 'Tick the box to confirm.' : null;
  const next = () => { if (photo) setStep('who'); else file.current?.click(); };
  const back = () => { making.cancel(); setStep('first'); };
  const trouble = <>{making.error ? <Notice tone="danger">{making.error}</Notice> : null}{making.warning ? <Notice tone="warn">{making.warning}</Notice> : null}</>;

  if (saved) return <div className="pg-stack">
    <p>{saved.name} was saved. The next step could not open.</p>
    {saving.error && <Notice tone="danger">{saving.error}</Notice>}
    <Button disabled={saving.busy} onClick={() => void saving.run(async () => {
      const current = await app.store.avatars.get(saved.id);
      if (!current || current.consent.attestedAt !== saved.consent.attestedAt || current.photoAssetId !== saved.photoAssetId)
        throw Error('The avatar changed. Open it in Avatars to review permission.');
      await onSaved(current, { script: script.trim(), voice });
    })}>Try again</Button>
    <a href={'#/avatars/' + encodeURIComponent(saved.id)}>Open saved avatar</a>
  </div>;

  return <div className="mk"><form className="mk-in" inert={saving.busy} onSubmit={(e) => { e.preventDefault(); if (!making.busy && !saving.busy && (step === 'who' ? !missing : step === 'first')) { if (step === 'who') void save(); else next(); } }}>
    <label className={`mk-pic ${over ? 'mk-over' : ''}`} onDragOver={(e) => { e.preventDefault(); setOver(true); }} onDragLeave={() => setOver(false)} onDrop={(e) => { e.preventDefault(); setOver(false); upload(e.dataTransfer.files[0]); }}>
      {url ? <img src={url} alt={made ? 'Generated person' : 'Your photo'} /> : <PhotoScene />}
      <span className="mk-hint"><b>{making.busy ? 'Preparing the photo...' : photo ? 'Choose a different photo' : 'Choose a photo, or drop one here'}</b>{url ? null : <small>JPEG, PNG or WebP, up to 20 MB. Location and camera details are removed.</small>}</span>
      <i><ImagePlus size={16} aria-hidden="true" /></i>
      <input ref={file} type="file" className="sr-only" accept={PICTURE_TYPES.join(',')} onChange={(e) => { upload(e.target.files?.[0]); e.target.value = ''; }} /></label>
    <div className="mk-form"><h2>Start with <em>one face</em></h2>
      <p>Use a photo of yourself or someone who agreed to appear. Add a voice in Studio. Moving lips need a compatible animation model.</p>
      <div className={`mk-card mk-${step}`}>
        {step === 'first' ? <>{withScript ? <label className="mk-script"><span>Your script</span><textarea maxLength={MAX_SCRIPT} value={script} onChange={(e) => setScript(e.target.value)} placeholder="Write the first words of your video..." /></label>
          : <div className="mk-script"><span>Photos that work well</span><ul><li>One person, looking at the camera.</li><li>Head and shoulders in view, mouth closed.</li><li>Even light, with nothing over the mouth.</li><li>At least 512 pixels on each side.</li></ul></div>}
          {withScript ? <div className="mk-under"><button type="button" onClick={() => setScript(SAMPLE)}><PenLine size={14} aria-hidden="true" />Sample script</button><small aria-label={`${script.length} of ${MAX_SCRIPT} characters`}>{script.length}/{MAX_SCRIPT}</small></div> : null}
          <div className="mk-chips">
            {withScript ? <div><span>Voice</span><button type="button" className="mk-chip" aria-haspopup="dialog" aria-label={voice ? `Voice: ${voice.name}` : 'Choose a voice'} onClick={() => setChoosing(true)}><AudioLines size={14} aria-hidden="true" /><b>{voice?.name ?? 'Any voice'}</b></button></div> : null}
            <div><span>Presenter</span><Pop label="Where your avatar comes from" align="start" className="mk-chip mk-dashed" trigger={<><CircleUserRound size={14} aria-hidden="true" /><b>{name.trim() || 'Select photo'}</b></>}>{(close) => <div className="ppl-menu">
              <button type="button" onClick={() => { close(); file.current?.click(); }}><ImagePlus size={18} aria-hidden="true" />Upload a photo</button>
              <button type="button" onClick={() => { close(); setStep('generate'); }}><Sparkles size={18} aria-hidden="true" />Generate a person</button>
              <button type="button" onClick={()=>{close();setStep('camera')}}><Camera size={18} aria-hidden="true" />Use webcam</button>
              <button type="button" onClick={()=>{close();setStep('frame')}}><Video size={18} aria-hidden="true" />Use a video frame</button></div>}</Pop></div></div></>
          : <button type="button" className="mk-back" onClick={back}><ArrowLeft size={14} aria-hidden="true" />{withScript ? 'Back to the script' : 'Back'}</button>}
        {step === 'camera' && <CameraPortrait onFrame={(blob)=>accept(blob,false)}/>}
        {step === 'frame' && <VideoPortrait onFrame={(blob)=>accept(blob,false)}/>}
        {step === 'generate' ? <><SetupNotice stage="image" purpose="Generating a person" />
          {image ? <><Field label="Describe a made-up person" help="Do not name or describe a real person."><textarea className="input" rows={3} disabled={making.busy} maxLength={1000} value={prompt} onChange={(e) => setPrompt(e.target.value)} placeholder="A friendly science teacher in her fifties, green cardigan" /></Field>
            <p className="small muted" aria-live="polite">{making.busy ? progressText(making.progress, 'Working...') : `Cost: ${money(image.adapter.image?.estimate() ?? { usd: null, note: 'not known' })}`}</p><DataNote stage="image" /></> : null}</> : null}
        {step === 'who' ? <><Field label="Name"><input className="input" maxLength={80} value={name} onChange={(e) => setName(e.target.value)} /></Field>
          <ConsentFields key={String(made)} value={consent} onChange={setConsent} {...(made ? { only: 'synthetic' as const } : {})} />
          {face.kind !== 'none' ? <p className="small muted">Saving keeps the photo in this browser. What {face.provider.manifest.name} is sent when you create a video: {face.provider.manifest.dataSent}</p> : null}
          {made ? <button type="button" className="mk-back" onClick={() => setStep('generate')}><UserRound size={14} aria-hidden="true" />Generate another person</button> : null}</> : null}
      </div>
      {trouble}
      {saving.error ? <Notice tone="danger">{saving.error}</Notice> : null}
      {step === 'first' ? <button type="submit" className="mk-go" disabled={making.busy}>{photo ? 'Continue' : 'Choose a photo'}</button>
        : step === 'frame' || step === 'camera' ? null : step === 'generate' ? making.busy ? <Button className="mk-go mk-plain" onClick={making.cancel}>Cancel</Button> : <button type="button" className="mk-go" disabled={!image || !prompt.trim()} onClick={() => void generate()}>Generate picture</button>
          : <><button type="submit" className="mk-go" disabled={Boolean(missing) || saving.busy || making.busy}>{startsVideo || script.trim() || voice ? 'Save and start a video' : 'Save avatar'}</button>{missing ? <p className="mk-missing">{missing}</p> : null}</>}</div>
  </form>{withScript ? <VoiceDialog open={choosing} value={voice} onClose={() => setChoosing(false)} onPick={(v) => { setVoice(v); setChoosing(false); }} /> : null}</div>;
}

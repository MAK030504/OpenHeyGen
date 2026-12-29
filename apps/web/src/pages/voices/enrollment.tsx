import { useEffect, useState } from 'react';
import type { ProfessionalVoices, RunContext, VoiceEnrollment } from '@openheygen/contracts';
import { decodeAudio, encodeWav, type BoundProvider } from '@openheygen/studio-core';
import { Button, Notice } from '@openheygen/ui-theme';
import { useCapture } from '../../editor/capture.ts';
import { useUrl } from '../../modules/common/files.tsx';
import { clock } from '../common/format.ts';
import { progressText, useTask } from '../common/use-task.ts';

const languages = 'en de es fr hi it pt pl nl sv tr ja id zh ko ar ta cs da fi el he hu ms no ro ru sk uk'.split(' ');
const labels = new Intl.DisplayNames('en', {type:'language'});
const states: Record<VoiceEnrollment['training'], string> = {
  not_started: 'Training has not started', queued: 'Queued for training', fine_tuning: 'Training in progress',
  delayed: 'Training delayed', failed: 'Training failed', fine_tuned: 'Training complete', unknown: 'Check training in your account',
};

export function Enrollment({ source, api, initialId, reload, onBusy, onCreate }: {
  source: BoundProvider; api: ProfessionalVoices; initialId?: string; reload: () => void;
  onBusy: (busy:boolean) => void; onCreate: (id:string, name:string) => void;
}) {
  const [id, setId] = useState(initialId);
  const [profile, setProfile] = useState<VoiceEnrollment>();
  const [name, rename] = useState('');
  const [language, setLanguage] = useState('en');
  const [files, setFiles] = useState<File[]>([]);
  const [own, confirmOwn] = useState(false);
  const [send, consent] = useState(false);
  const [training, confirmTraining] = useState(false);
  const [challenge, setChallenge] = useState<Blob>();
  const [reading, setReading] = useState<File>();
  const image = useUrl(challenge);
  const playback = useUrl(reading);
  const capture = useCapture('microphone');
  const task = useTask();
  useEffect(() => { onBusy(task.busy || capture.busy); }, [onBusy, task.busy, capture.busy]);
  useEffect(() => () => onBusy(false), [onBusy]);
  const [notice, setNotice] = useState('');
  const running = profile && ['queued','fine_tuning','delayed'].includes(profile.training);
  const requireConfirm = (action: string) =>
    window.confirm(action + ' with ' + source.adapter.manifest.name + '? Check your plan and charges before continuing.');
  const resetReading = () => { setChallenge(undefined); setReading(undefined); consent(false); };
  const action = (note: string, run: (ctx: RunContext) => Promise<void>) =>
    task.run(async ctx => {
      setNotice('');
      ctx.onProgress({phase:'running', note});
      await run({...ctx, credentials:source.credentials});
    });
  const refresh = async (voice: string, ctx: RunContext) => {
    const latest = await api.inspect(voice, ctx);
    ctx.signal.throwIfAborted();
    if (profile && (profile.samples.length !== latest.samples.length ||
      profile.samples.some((sample, i) => sample.id !== latest.samples[i]?.id))) {
      confirmTraining(false);
      resetReading();
    }
    setProfile(latest);
  };
  const load = () => { if (id) void action('Checking your voice…', ctx => refresh(id, ctx)); };
  useEffect(load, [id]);
  useEffect(() => {
    if (!running || task.busy || task.error) return;
    const check = setTimeout(load, 10000);
    return () => clearTimeout(check);
  }, [running, task.busy, task.error, id]);

  const record = async () => {
    setReading(undefined);
    consent(false);
    const result = await capture.record();
    if (!result) return;
    void action('Preparing your reading…', async ctx => {
      const audio = await decodeAudio(result.blob).catch(() => {
        throw Error('Could not open your microphone recording. Try recording again.');
      });
      ctx.signal.throwIfAborted();
      const wav = encodeWav(audio);
      setReading(new File([wav], 'verification.wav', {type:wav.type}));
    });
  };
  const create = () => {
    if (!requireConfirm('Create a professional voice profile')) return;
    void action('Creating your profile…', async ctx => {
      const created = await api.create({name, language, confirmedOwnVoice:own},ctx);
      ctx.signal.throwIfAborted();
      setId(created);
      onCreate(created, name.trim());
      confirmOwn(false);
      reload();
    });
  };
  const upload = () => {
    if (!id || !requireConfirm('Upload these voice recordings')) return;
    void action('Uploading recordings…', async ctx => {
      await api.upload(id,files,own,ctx);
      ctx.signal.throwIfAborted();
      setFiles([]); confirmOwn(false); resetReading(); confirmTraining(false);
      await refresh(id,ctx);
    });
  };
  const verify = () => {
    if (!id || !reading || !requireConfirm('Send your verification reading')) return;
    void action('Checking the reading…',async ctx=>{
      await api.verify(id,reading,send,ctx);
      ctx.signal.throwIfAborted();
      resetReading();
      await refresh(id,ctx);
    });
  };
  const train = () => {
    if (!id || !requireConfirm('Start training on your recordings')) return;
    void action('Submitting your voice for training…',async ctx=>{
      await api.train(id,training,ctx);
      ctx.signal.throwIfAborted();
      confirmTraining(false);
      setNotice('Training request accepted. Refresh to see the latest status.');
      await refresh(id,ctx);
      reload();
    });
  };
  return <section className="pg-stack" aria-label="Professional enrollment">
    <p>Train your own voice from clear solo recordings. This requires an eligible paid account and a live verification reading.</p>
    {!id ? <>
      <label className="field">Voice name
        <input className="input" value={name} onChange={e=>{rename(e.target.value);confirmOwn(false);}} maxLength={80} disabled={task.busy} placeholder="My narration voice"/>
      </label>
      <label className="field">Recording language
        <select className="input" value={language} disabled={task.busy} onChange={e=>{setLanguage(e.target.value);confirmOwn(false);}}>
          {languages.map(code=><option key={code} value={code}>{labels.of(code)}</option>)}
        </select>
      </label>
      <label className="pg-choice"><input type="checkbox" disabled={task.busy} checked={own} onChange={e=>confirmOwn(e.target.checked)}/>
        I will use only my own voice and agree to creating this profile in my provider account.
      </label>
      <Button variant="primary" disabled={task.busy || !name.trim() || !own} onClick={create}>Create professional profile</Button>
    </> : <>
      <p className="small muted">Continue later from My Voices. Open the voice menu and choose Voice tools.</p>
      {profile && <>
        <h3>{profile.name}</h3>
        <p role="status">{states[profile.training]} · {profile.verified ? 'Verified' : profile.canTrain ? 'Training allowed' : 'Verification required'}</p>
        {profile.message && <Notice tone={profile.training === 'failed' ? 'danger' : 'hint'}>{profile.message}</Notice>}
        <h4>Training recordings</h4>
        {profile.samples.map(sample=><div key={sample.id} className="pg-row">
          <span style={{overflowWrap:'anywhere'}}>{sample.name}{sample.seconds !== undefined && ' · ' + clock(sample.seconds)}</span>
          {!running && <Button disabled={task.busy || capture.busy} onClick={()=>{
            if (window.confirm('Remove this recording from your provider account?')) void action('Removing recording…', async ctx=>{
              await api.removeSample(id,sample.id,ctx);
              resetReading(); confirmTraining(false);
              await refresh(id,ctx);
            });
          }}>Remove recording</Button>}
        </div>)}
        {!running && <>
          <label className="field">Add solo recordings
            <input type="file" className="input" accept="audio/*" multiple disabled={task.busy || capture.busy} onChange={e=>{
              setFiles(Array.from(e.target.files ?? [])); confirmOwn(false); confirmTraining(false); e.target.value='';
            }}/>
          </label>
          {!!files.length && <>
            <p style={{overflowWrap:'anywhere'}}>{files.map(file=>file.name).join(', ')}</p>
            <Button disabled={task.busy} onClick={()=>{setFiles([]);confirmOwn(false);}}>Clear selection</Button>
            <label className="pg-choice"><input type="checkbox" disabled={task.busy} checked={own} onChange={e=>confirmOwn(e.target.checked)}/>
              I recorded these files. They contain only my voice. I agree to storing them with this voice provider.
            </label>
            <Button variant="primary" onClick={upload} disabled={task.busy || !own || capture.busy}>Upload recordings</Button>
          </>}
          {profile.samples.length > 0 && !profile.canTrain && !profile.verified && <>
            <h4>Verify your voice</h4>
            <Button disabled={task.busy || capture.busy} onClick={()=>void action('Getting a new reading…',async ctx=>{
              resetReading();
              const next = await api.challenge(id,ctx);
              ctx.signal.throwIfAborted();
              setChallenge(next);
            })}>{challenge ? 'Get another reading' : 'Get verification reading'}</Button>
            {image && <>
              <p>Read the text in the image aloud. If you cannot read it, ask the provider for manual verification.</p>
              <img src={image} style={{maxWidth:'100%'}} alt="Text supplied by your provider for you to read aloud"/>
              {capture.busy ? <div className="pg-row">
                {capture.active && <Button onClick={capture.finish}>Finish · {clock(capture.seconds)}</Button>}
                <Button onClick={capture.discard}>Discard</Button>
              </div> : <Button disabled={task.busy} onClick={record}>{reading?'Record again':'Record my reading'}</Button>}
              {capture.error && <Notice tone="danger">{capture.error}</Notice>}
              {playback && <>
                <audio src={playback} controls style={{maxWidth:'100%'}}/>
                <label className="pg-choice"><input type="checkbox" disabled={task.busy} checked={send} onChange={e=>consent(e.target.checked)}/>
                  This is my live reading. I consent to sending it to verify my voice.
                </label>
                <Button disabled={task.busy || !send} variant="primary" onClick={verify}>Submit reading</Button>
              </>}
            </>}
          </>}
          {profile.canTrain && profile.samples.length > 0 && !files.length && <>
            <label className="pg-choice"><input type="checkbox" checked={training} disabled={task.busy} onChange={e=>confirmTraining(e.target.checked)}/>
              I authorize training a reusable copy of my voice using these recordings.
            </label>
            <Button variant="primary" disabled={task.busy || !training} onClick={train}>
              {profile.training === 'fine_tuned' ? 'Retrain voice' : 'Train voice'}
            </Button>
          </>}
        </>}
      </>}
      {!task.busy && <Button onClick={load} disabled={capture.busy}>Refresh status</Button>}
    </>}
    {notice && <p role="status">{notice}</p>}
    {task.busy && <div className="pg-row">
      <span role="status">{progressText(task.progress,'Working…')}</span>
      <Button onClick={()=>{task.cancel();setNotice('Stopped waiting. Check your provider account before sending another request.');}}>Stop waiting</Button>
    </div>}
    {task.error && <Notice tone="danger">{task.error} Check the profile before repeating a request.</Notice>}
  </section>;
}

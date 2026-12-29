import type { Voice, VoicePreview } from '@openheygen/contracts';
import { decodeAudio, encodeWav } from '@openheygen/studio-core';
import { Button, Modal, Notice } from '@openheygen/ui-theme';
import { useState } from 'react';
import { useApp } from '../../services.tsx';
import { useUrl } from '../../modules/common/files.tsx';
import { progressText, useTask } from '../common/use-task.ts';
import { download, fileName } from '../common/format.ts';
import { useTabDraft } from '../common/tab-draft.ts';
import { Enrollment } from './enrollment.tsx';
import { playStream } from './voice-stream.ts';
import { clearVoice } from './withdraw.ts';

export type LabMode = 'clone' | 'design' | Voice;
const initial = {name:'', description:'', text:''};
type Tool = 'instant' | 'professional' | 'design' | 'convert' | 'stream' | 'withdraw';
type Result = {blob: Blob; seconds?: number; original?: number};
const titles: Record<Tool,string> = {
  instant:'Instant clone', professional:'Professional clone', design:'Design a voice',
  convert:'Convert recording', stream:'Stream speech', withdraw:'Withdraw voice',
};

function Sample({ blob }: { blob: Blob }) {
  const src = useUrl(blob);
  return <audio controls src={src || undefined} style={{ maxWidth: '100%' }} />;
}

export function VoiceLabDialog({ mode, close, reload }: { mode: LabMode; close: () => void; reload: () => void }) {
  const app = useApp();
  const task = useTask();
  const source = app.bound('voice');
  const lab = source?.adapter.voice?.lab;
  const voice = typeof mode === 'object' ? mode : undefined;
  const enroll = lab?.professional && (mode === 'clone' || (voice?.owned && voice.professional));
  const [tool, select] = useState<Tool>(mode === 'design' ? 'design' : mode === 'clone' ? 'instant' : enroll ? 'professional' : 'convert');
  const tools: Tool[] = mode === 'clone' ? ['instant'] : mode === 'design' ? ['design'] : ['convert'];
  if (enroll) tools.push('professional');
  if (voice && lab?.stream) tools.push('stream');
  if (voice?.owned && lab?.revoke) tools.push('withdraw');
  const title = voice ? 'Voice tools · ' + voice.name : mode === 'design' ? titles.design : 'Clone my voice';
  const {draft:{name, description, text}, patch, clear} = useTabDraft('voice-lab.' + (voice?.id ?? mode),initial);
  const [file, setFile] = useState<File>();
  const [grant, setGrant] = useState(false);
  const [live, setLive] = useState(false);
  const [samples, setSamples] = useState<VoicePreview[]>([]);
  const [audio, setAudio] = useState<Result>();
  const [adjusted, fit] = useState<Result>();
  const [saved, save] = useState<Blob>();
  const [done, setDone] = useState('');
  const [notice, showNotice] = useState('');
  const [retryClear, setRetryClear] = useState(false);
  const current = adjusted || audio;
  const change = (next:Tool) => {
    task.cancel(); setFile(undefined); setGrant(false); setLive(false); setAudio(undefined); fit(undefined);
    showNotice(''); select(next);
  };
  const resetOutput = () => { setAudio(undefined); fit(undefined); save(undefined); showNotice(''); };
  const disconnect = () => {
    if (!source || !window.confirm('Remove the saved key for ' + source.adapter.manifest.name +
      ' from this device? Your voices and any training already started will stay in your account.')) return;
    task.cancel();
    try {
      app.setCredentials(source.adapter.manifest.id,{},false);
      app.toast('Voice source disconnected.');
      close();
    } catch {
      task.fail('Could not remove this key. Check your browser storage settings.');
    }
  };
  const finishWithdrawal = async () => {
    if (!source || !voice) return;
    try {
      await clearVoice(app.store,source.adapter.manifest.id,voice.id);
      setDone('Voice withdrawn. Choose a replacement in any affected drafts.');
      setRetryClear(false);
    } catch {
      setRetryClear(true);
      setDone('Voice withdrawn at the provider. Some local drafts still need updating.');
    }
    reload();
  };
  const withdraw = () => task.run(async ctx=>{
    if (!lab?.revoke || !voice?.owned || !source) return;
    if (!window.confirm('Permanently delete ' + voice.name + ' from your provider account and remove its assignments and generated takes from local drafts?')) return;
    ctx.onProgress({phase:'running',note:'Withdrawing this voice…'});
    await lab.revoke(voice.id,{...ctx,credentials:source.credentials});
    await finishWithdrawal();
  });
  const run = (previewId?: string) => task.run(async ctx => {
    if (!source || !lab || !grant) return;
    const what = tool === 'design' ? 'the voice description' : tool === 'stream' ? 'the script' : 'your recording';
    if (!window.confirm('Send ' + what + ' to ' + source.adapter.manifest.name +
      '? This action may cost credits.' + (tool === 'instant' || previewId ? ' It creates a voice in your provider account.' : ''))) return;
    resetOutput();
    const context = {...ctx,credentials:source.credentials};
    const sending = tool === 'instant' || tool === 'convert';
    ctx.onProgress({phase:sending?'uploading':'running',note:sending ? 'Sending your recording…' : 'Waiting for the voice source…'});
    if (voice && (tool === 'stream' || (tool === 'convert' && file))) {
      const streamed = tool === 'stream' || live;
      if (streamed && !lab.stream) throw Error('Choose a voice source that supports streaming.');
      const blob = streamed
        ? await playStream(lab.stream!,voice.id,tool === 'stream' ? {text} : {file:file!,confirmedOwnVoice:grant},context)
        : await lab.convert({voiceId:voice.id,file:file!,confirmedOwnVoice:grant},context);
      ctx.signal.throwIfAborted();
      ctx.onProgress({phase:'running',note:'Checking the recording length…'});
      try {
        const output = await decodeAudio(blob);
        const original = tool === 'convert' && file ? (await decodeAudio(file)).durationSec : undefined;
        ctx.signal.throwIfAborted();
        setAudio({blob, seconds:output.durationSec, original});
      } catch {
        ctx.signal.throwIfAborted();
        setAudio({blob});
        showNotice('This browser could not check the duration. You can still download the returned audio.');
      }
      return;
    }
    if (tool === 'instant' && file) {
      const result = await lab.clone({file, name:name.trim(), confirmedOwnVoice:grant}, context);
      ctx.signal.throwIfAborted();
      setDone(result.requiresVerification ? 'Complete verification with your voice provider before use.' : 'Voice saved to your provider account.');
    } else if (tool === 'design' && previewId) {
      await lab.save({name:name.trim(),description,previewId},context);
      ctx.signal.throwIfAborted();
      setDone('Voice saved to your provider account.');
    } else if (tool === 'design') {
      const previews = await lab.design(description,context);
      ctx.signal.throwIfAborted();
      setSamples(previews);
      return;
    } else return;
    clear();
    reload();
  });
  const matchLength = () => task.run(async ({signal,onProgress}) => {
    if (!audio?.original) return;
    onProgress({phase:'running',note:'Matching the length without changing the pitch…'});
    const {stretchSpeech} = await import('../../lib/voice/direction.ts');
    const aligned = await stretchSpeech(await decodeAudio(audio.blob),0,signal,audio.original);
    signal.throwIfAborted();
    fit({blob:encodeWav(aligned),seconds:aligned.durationSec,original:audio.original});
  });
  const ready = grant && (tool === 'design' ? description.trim().length >= 20 :
    tool === 'stream' ? !!text.trim() : !!file && (tool !== 'instant' || !!name.trim()));
  return <Modal title={title} open onClose={close}>
    <div className="pg-stack" style={{display:'grid',gap:16,minWidth:0}}>
      {!lab || !source ? <Notice tone="warn">
        Choose {app.providers.filter(p => p.voice?.lab).map(p => p.manifest.name).join(' or ') || 'a voice creation source'} in{' '}
        <a href="#/settings?stage=voice">AI sources</a> and allow access to your voices.
      </Notice> : done ? <>
        <p role="status">{done}</p>
        {retryClear && <Button disabled={task.busy} onClick={()=>void task.run(finishWithdrawal)}>Retry local cleanup</Button>}
        <Button onClick={close}>Close</Button>
      </> : <>
        <p className="small muted">Uses {source.adapter.manifest.name} after confirmation. Your plan may charge for requests, even if you stop waiting. <a href="#/settings?stage=voice">Voice settings</a></p>
        {tools.length > 1 && <div className="pg-row" role="group" aria-label="Voice tools">
          {tools.map(t=><Button key={t} aria-pressed={tool === t} disabled={task.busy} onClick={()=>{if(tool !== t) change(t);}}>{titles[t]}</Button>)}
        </div>}
        {tool === 'professional' && lab.professional ? <Enrollment source={source} api={lab.professional} initialId={voice?.id} reload={reload}/>
        : tool === 'withdraw' ? <>
          <p>Delete this voice from the provider and clear its favorites, default assignments and generated takes in drafts on this device. Existing recordings, exports and downloaded copies remain.</p>
          <Button disabled={task.busy} onClick={withdraw}>Withdraw voice permanently</Button>
        </> : <>
          {!voice && <label className="field">Voice name
            <input className="input" value={name} maxLength={80} onChange={e=>patch({name:e.target.value})} disabled={task.busy} placeholder="Orchard narrator"/>
          </label>}
          {tool === 'design' ? <>
            <label className="field">Describe an original voice in 20–1,000 characters
              <textarea className="input" value={description} maxLength={1000} disabled={task.busy}
                placeholder="An expressive narrator with a warm, resonant tone and measured pace"
                onChange={e=>{patch({description:e.target.value});setSamples([]);setGrant(false);}}/>
            </label>
            <label className="pg-choice"><input type="checkbox" disabled={task.busy} checked={grant} onChange={e=>setGrant(e.target.checked)}/>
              This is an original voice. I have permission to create and use it.
            </label>
          </> : tool === 'stream' ? <>
            <label className="field">Hear your script as it is generated
              <textarea className="input" maxLength={5000} value={text} disabled={task.busy} placeholder="The first apple trees have started to bloom."
                onChange={e=>{patch({text:e.target.value});setGrant(false);resetOutput();}}/>
            </label>
            <label className="pg-choice"><input type="checkbox" disabled={task.busy} checked={grant} onChange={e=>setGrant(e.target.checked)}/>
              I have permission to use this voice for these words.
            </label>
          </> : <>
            <label className="field">Upload your own recording, up to 25 MB
              <input className="input" type="file" accept="audio/*" disabled={task.busy} onChange={e=>{
                const chosen = e.target.files?.[0]; setGrant(false); resetOutput(); task.cancel();
                if (chosen && (!chosen.size || chosen.size > 25*1024*1024 || !chosen.type.startsWith('audio/'))) {
                  setFile(undefined); task.fail('Choose a nonempty audio recording up to 25 MB.'); return;
                }
                setFile(chosen);
              }}/>
            </label>
            {file && <Sample blob={file}/>}
            <label className="pg-choice"><input type="checkbox" checked={grant} disabled={!file || task.busy} onChange={e=>setGrant(e.target.checked)}/>
              I confirm this recording contains only my own voice. I consent to uploading it for{' '}
              {tool === 'instant' ? 'creation and storage of a reusable voice clone in my account' : 'conversion to a voice I have permission to use'}.
            </label>
            {tool === 'convert' && lab.stream && <label className="pg-choice">
              <input type="checkbox" checked={live} onChange={e=>setLive(e.target.checked)} disabled={task.busy}/>Play as the audio arrives
            </label>}
          </>}
          <Button variant="primary" disabled={!ready || task.busy} onClick={()=>run()}>
            {tool === 'design' ? 'Generate previews' : tool === 'instant' ? 'Create my voice clone' : tool === 'stream' ? 'Read aloud' : 'Convert now'}
          </Button>
          {samples.map((s,i)=><div key={s.id} className="pg-row">
            <Sample blob={s.audio}/>
            <Button disabled={!grant || !name.trim() || task.busy} onClick={()=>run(s.id)}>Save voice {i+1}</Button>
          </div>)}
          {current && <>
            <Sample blob={current.blob}/>
            {current.seconds !== undefined && <p role="status">{current.original !== undefined && 'Original ' + current.original.toFixed(3) + ' s · '}Result {current.seconds.toFixed(3)} s</p>}
            {current.original !== undefined && <Button disabled={task.busy} onClick={()=>adjusted?fit(undefined):void matchLength()}>
              {adjusted?'Undo timing adjustment':'Match original length'}
            </Button>}
            <div className="pg-row">
              <Button onClick={()=>download(current.blob,fileName(title,current.blob.type.includes('wav')?'wav':'mp3'))}>Download audio</Button>
              <Button disabled={task.busy || saved === current.blob} onClick={()=>task.run(async()=>{
                await app.store.addAsset({kind:'audio',blob:current.blob,name:title,creative:{kind:'voice'}});
                save(current.blob);
              })}>{saved===current.blob?'Saved to Media':'Save to Media'}</Button>
            </div>
          </>}
        </>}
        {task.busy && <div className="pg-row">
          <span role="status">{progressText(task.progress,'Working…')}</span>
          <Button onClick={()=>{task.cancel();showNotice('Stopped waiting. Check your account before running again.');}}>Stop waiting</Button>
        </div>}
        {notice && <p role="status">{notice}</p>}
        {task.error && <Notice tone="danger">{task.error} Check your account before sending another request.</Notice>}
        {source.adapter.manifest.credentials.some(field=>field.secret && field.required) &&
          <Button variant="quiet" disabled={task.busy} onClick={disconnect}>Disconnect {source.adapter.manifest.name}</Button>}
      </>}
    </div>
  </Modal>;
}

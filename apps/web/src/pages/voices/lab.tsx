import type { Voice, VoiceChoice, VoicePreview } from '@openheygen/contracts';
import { decodeAudio, encodeWav } from '@openheygen/studio-core';
import { Button, Modal, Notice } from '@openheygen/ui-theme';
import { useEffect, useState } from 'react';
import { useCapture } from '../../editor/capture.ts';
import { ModuleSetup } from '../../lib/local-module.tsx';
import { createLocalVoice, localExample, localLanguages, localVoice, localVoiceId } from '../../lib/voice/local.ts';
import { announceWithdrawal, watchVoiceWithdrawals } from '../../lib/voice/withdrawal.ts';
import { useApp } from '../../services.tsx';
import { useUrl } from '../../modules/common/files.tsx';
import { progressText, useTask } from '../common/use-task.ts';
import { voiceChoice } from '../common/sources.tsx';
import { download, fileName } from '../common/format.ts';
import { useTabDraft } from '../common/tab-draft.ts';
import { Enrollment } from './enrollment.tsx';
import { playStream } from './voice-stream.ts';
import { clearVoice } from './withdraw.ts';

export type LabMode = 'clone' | 'local' | 'design' | Voice;
const initial = {name:'', description:'', text:''};
type Tool = 'instant' | 'professional' | 'design' | 'convert' | 'stream' | 'withdraw' | 'speak';
type Result = {blob: Blob; seconds?: number; original?: number};
const titles: Record<Tool,string> = {
  instant:'Instant clone', professional:'Professional clone', design:'Design a voice',
  convert:'Convert recording', stream:'Stream speech', withdraw:'Withdraw voice', speak:'Read aloud',
};
const languageNames = new Intl.DisplayNames('en', {type:'language'});

function Sample({ blob }: { blob: Blob }) {
  const src = useUrl(blob);
  return <audio controls src={src || undefined} style={{ maxWidth: '100%' }} />;
}

export function VoiceLabDialog({ mode, close, reload, initialFile, onCreated }: {
  mode: LabMode;
  close: () => void;
  reload: () => void;
  initialFile?: File;
  onCreated?: (voice: VoiceChoice) => void;
}) {
  const app = useApp();
  const task = useTask();
  const active = app.bound('voice');
  const source = mode === 'local' || app.settings.sources.voice === localVoiceId ? {adapter:localVoice, credentials:{}} : active;
  const local = source?.adapter.manifest.id === localVoiceId;
  const lab = local && mode === 'design' ? undefined : source?.adapter.voice?.lab;
  const [created, setCreated] = useState<Voice>();
  const voice = created ?? (typeof mode === 'object' ? mode : undefined);
  const [readyHere, setReady] = useState(false);
  const [language, setLanguage] = useState(voice?.language ?? 'en');
  const [expression, setExpression] = useState(.5);
  const [guidance, setGuidance] = useState(.5);
  const [enrolling, setEnrolling] = useState(false);
  const capture = useCapture('microphone');
  const enroll = lab?.professional && (mode === 'clone' || (voice?.owned && voice.professional));
  const tools: Tool[] = mode === 'design' ? ['design'] : !voice ? ['instant'] : local ? ['speak','convert'] : ['convert'];
  const [tool, select] = useState<Tool>(enroll && voice ? 'professional' : tools[0]!);
  if (enroll) tools.push('professional');
  if (voice && lab?.stream) tools.push('stream');
  if (voice?.owned && lab?.revoke) tools.push('withdraw');
  const title = voice ? 'Voice tools · ' + voice.name : mode === 'design' ? titles.design : local ? 'Clone on this computer' : 'Clone my voice';
  const {draft:{name, description, text}, patch, clear} = useTabDraft('voice-lab.' + (typeof mode === 'object' ? mode.id : mode),initial);
  const [file, setFile] = useState(initialFile);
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
  const provider = source?.adapter.manifest.id;
  useEffect(() => {
    if (!provider || !voice) return;
    return watchVoiceWithdrawals(provider, id => {
      if (id !== voice.id) return;
      if (tool !== 'withdraw') task.cancel();
      capture.discard();
      setFile(undefined); setGrant(false); setAudio(undefined); fit(undefined); save(undefined);
      setDone('Voice withdrawn. Choose a replacement in any affected drafts.');
    });
  }, [provider, voice, tool, task.cancel, capture.discard]);
  useEffect(() => {
    if (local && capture.active && capture.seconds >= (tool === 'instant' ? 14 : 29)) capture.finish();
  }, [local, capture.active, capture.seconds, capture.finish, tool]);
  const change = (next:Tool) => {
    task.cancel(); setFile(undefined); setGrant(false); setLive(false); setAudio(undefined); fit(undefined);
    if (tool === 'withdraw') setReady(false);
    showNotice(''); select(next);
  };
  const resetOutput = () => { setAudio(undefined); fit(undefined); save(undefined); showNotice(''); };
  const record = async () => {
    setFile(undefined); setGrant(false); resetOutput(); task.cancel();
    const result = await capture.record();
    if (!result) return;
    if (local) {
      setFile(new File([result.blob], 'microphone', {type:result.blob.type}));
      return;
    }
    await task.run(async ({signal, onProgress}) => {
      onProgress({phase:'running', note:'Preparing the recording in this browser…'});
      const audio = await decodeAudio(result.blob).catch(() => {
        throw Error('Could not read your microphone recording. Try again or choose an audio file.');
      });
      signal.throwIfAborted();
      const wav = encodeWav(audio);
      if (wav.size > 25*1024*1024) throw Error('The recording is larger than 25 MB. Try a shorter take.');
      setFile(new File([wav], 'microphone.wav', {type:wav.type}));
    });
  };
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
      setDone('Voice withdrawn. Some local drafts still need updating.');
    }
  };
  const withdraw = () => task.run(async ctx=>{
    if (!lab?.revoke || !voice?.owned || !source) return;
    if (!window.confirm('Permanently delete ' + voice.name + (local ? ' and its sample from this browser' : ' from your provider account') + ' and remove its assignments and generated takes from local drafts?')) return;
    ctx.onProgress({phase:'running',note:'Withdrawing this voice…'});
    await lab.revoke(voice.id,{...ctx,credentials:source.credentials});
    if (!local) announceWithdrawal(source.adapter.manifest.id, voice.id);
    await finishWithdrawal();
  });
  const run = (previewId?: string) => task.run(async ctx => {
    if (!source || !lab || !grant || (local && !readyHere)) return;
    if (file && (!file.type.startsWith('audio/') || !file.size || file.size > 25 * 1024 ** 2))
      throw Error('Choose a nonempty audio recording up to 25 MB.');
    const what = previewId ? 'the selected preview, voice name and description' :
      tool === 'design' ? 'the voice description' : tool === 'stream' ? 'the script' :
        tool === 'instant' ? 'the name and your recording' : 'your recording';
    if (!local && !window.confirm('Send ' + what + ' to ' + source.adapter.manifest.name +
      '? This action may cost credits.' + (tool === 'instant' || previewId ? ' It creates a voice in your provider account.' : ''))) return;
    resetOutput();
    const context = {...ctx,credentials:source.credentials};
    if (local && tool === 'instant' && file) {
      const result = await createLocalVoice({file, name, language, text, expression, guidance, confirmedOwnVoice:grant},context);
      ctx.signal.throwIfAborted();
      setCreated(result.voice);
      select('speak');
      setFile(undefined);
      setGrant(false);
      setAudio({blob:result.preview});
      clear();
      if (active?.adapter.manifest.id === localVoiceId) reload();
      onCreated?.(voiceChoice(localVoiceId, result.voice));
      return;
    }
    const sending = tool === 'instant' || tool === 'convert';
    ctx.onProgress({phase:sending?'uploading':'running',note:sending ? 'Sending your recording…' : 'Waiting for the voice source…'});
    if (voice && (tool === 'speak' || tool === 'stream' || (tool === 'convert' && file))) {
      const streamed = tool === 'stream' || live;
      if (streamed && !lab.stream) throw Error('Choose a voice source that supports streaming.');
      const blob = tool === 'speak'
        ? (await source.adapter.voice!.speak({voiceId:voice.id, text, language, speed:1},context)).audio
        : streamed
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
      if (!result.requiresVerification) onCreated?.(voiceChoice(source.adapter.manifest.id, { id: result.id, name: name.trim() }));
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
  const ready = grant && (!local || readyHere) && (tool === 'design' ? description.trim().length >= 20 :
    tool === 'stream' || tool === 'speak' ? !!text.trim() : !!file && (tool !== 'instant' || (!!name.trim() && (!local || !!text.trim()))));
  return <Modal title={title} open onClose={close}>
    <div className="pg-stack" style={{display:'grid',gap:16,minWidth:0}}>
      {!lab || !source ? <Notice tone="warn">
        Choose {app.providers.filter(p => p.voice?.lab && p.manifest.id !== localVoiceId).map(p => p.manifest.name).join(' or ') || 'a voice creation source'} in{' '}
        <a href="#/settings?stage=voice">AI sources</a> and allow access to your voices.
      </Notice> : done ? <>
        <p role="status">{done}</p>
        {retryClear && <Button disabled={task.busy} onClick={()=>void task.run(finishWithdrawal)}>Retry local cleanup</Button>}
        <Button onClick={close}>Close</Button>
      </> : <>
        {local ? <>
          {created && <Notice tone="hint"><strong>{created.name}</strong> is saved in this browser. {active?.adapter.manifest.id !== localVoiceId &&
            <Button disabled={task.busy || capture.busy} onClick={()=>{
              app.updateSettings({sources:{...app.settings.sources,voice:localVoiceId}});
              close();
            }}>Use my local voices in Studio</Button>}</Notice>}
          {tool !== 'withdraw' && <>
            <p>{tool === 'instant' ? 'Create a reusable voice from a clear solo recording and hear it read your script.' : tool === 'convert' ?
              'Convert your recording to the selected voice and compare the timing.' : 'Read a new script in your saved voice.'}</p>
            <p className="small muted">The paired computer processes your recordings for free. Your saved voice stays in this browser until you withdraw it or clear site data. Generated speech includes a watermark.</p>
            <ModuleSetup id={localVoiceId} onReady={ready => {
              setReady(ready);
              app.setLocalVoiceReady?.(ready);
            }} disabled={task.busy || capture.busy}/>
          </>}
        </> : <p className="small muted">Uses {source.adapter.manifest.name} after confirmation. Your plan may charge for requests, even if you stop waiting. <a href="#/settings?stage=voice">Voice settings</a></p>}
        {tools.length > 1 && <div className="pg-row" role="group" aria-label="Voice tools">
          {tools.map(t=><Button key={t} aria-pressed={tool === t} disabled={task.busy || capture.busy || enrolling} onClick={()=>{if(tool !== t) change(t);}}>{titles[t]}</Button>)}
        </div>}
        {tool === 'professional' && lab.professional ? <Enrollment source={source} api={lab.professional} initialId={voice?.id} reload={reload}
          onBusy={setEnrolling} onCreate={(id, name) => setCreated({id, name, owned:true, professional:true})}/>
        : tool === 'withdraw' ? <>
          <p>Delete {local ? 'the saved voice, sample and preview from this browser' : 'this voice from the provider'} and clear its favorites, default assignments and generated takes in drafts on this device. Existing recordings, exports and downloaded copies remain.</p>
          <Button disabled={task.busy} onClick={withdraw}>Withdraw voice permanently</Button>
        </> : <>
          {!voice && <label className="field">Voice name
            <input className="input" value={name} maxLength={80} onChange={e=>patch({name:e.target.value})} disabled={task.busy} placeholder="Orchard narrator"/>
          </label>}
          {local && (tool === 'speak' || tool === 'instant') && <>
            <label className="field">Script language
              <select className="input" value={language} disabled={task.busy} onChange={e=>{setLanguage(e.target.value);setGrant(false);resetOutput();}}>
                {localLanguages.map(code=><option key={code} value={code}>{languageNames.of(code)}</option>)}
              </select>
            </label>
            <label className="field">{tool === 'instant' ? 'Preview script' : 'Script'} · up to 300 characters
              <textarea className="input" maxLength={300} value={text} placeholder={localExample} disabled={task.busy}
                onChange={e=>{patch({text:e.target.value});setGrant(false);resetOutput();}}/>
            </label>
            <Button disabled={task.busy} onClick={()=>{patch({text:localExample});setLanguage('en');setGrant(false);resetOutput();}}>Use example script</Button>
            {tool === 'instant' && <details><summary>Advanced voice settings</summary>
              <label className="field">Expression · {expression.toFixed(2)}
                <input type="range" min="0" max="1" step=".05" disabled={task.busy} value={expression} onChange={e=>setExpression(e.target.valueAsNumber)}/>
              </label>
              <label className="field">Guidance · {guidance.toFixed(2)}
                <input type="range" min="0" max="1" step=".05" disabled={task.busy} value={guidance} onChange={e=>setGuidance(e.target.valueAsNumber)}/>
              </label>
              <p className="small">Try lower guidance to slow a fast speaker. These settings are saved with your voice.</p>
            </details>}
          </>}
          {tool === 'speak' ? <label className="pg-choice">
            <input type="checkbox" disabled={task.busy} checked={grant} onChange={e=>setGrant(e.target.checked)}/>
            I agree to use my saved voice for this script.
          </label> : tool === 'design' ? <>
            <p>Describe a new speaker, listen to the previews and save the one you like.</p>
            <label className="field">Describe an original voice in 20–1,000 characters
              <textarea className="input" value={description} maxLength={1000} disabled={task.busy}
                placeholder="An expressive narrator with a warm, resonant tone and measured pace"
                onChange={e=>{patch({description:e.target.value});setSamples([]);setGrant(false);}}/>
            </label>
            <Button disabled={task.busy} onClick={()=>{
              patch({description:'A warm storyteller with a mellow, resonant tone who pauses gently after each sentence.'});
              setSamples([]); setGrant(false);
            }}>Use example description</Button>
            <label className="pg-choice"><input type="checkbox" disabled={task.busy} checked={grant} onChange={e=>setGrant(e.target.checked)}/>
              This is an original voice. I have permission to create and use it.
            </label>
          </> : tool === 'stream' ? <>
            <label className="field">Hear your script as it is generated
              <textarea className="input" maxLength={5000} value={text} disabled={task.busy} placeholder="The first apple trees have started to bloom."
                onChange={e=>{patch({text:e.target.value});setGrant(false);resetOutput();}}/>
            </label>
            <Button disabled={task.busy} onClick={()=>{patch({text:localExample});setGrant(false);resetOutput();}}>Use example script</Button>
            <label className="pg-choice"><input type="checkbox" disabled={task.busy} checked={grant} onChange={e=>setGrant(e.target.checked)}/>
              I have permission to use this voice for these words.
            </label>
          </> : <>
            <p className="small">{local
              ? tool === 'instant' ? 'Record 5–15 seconds of your voice in a quiet place. Read the example aloud or use your own words.' : 'Use a recording of your voice between 1 and 30 seconds long.'
              : tool === 'instant' ? 'Record yourself in a quiet place to create a reusable copy of your voice.' : 'Record the words and delivery you want to hear in this voice.'}</p>
            {tool === 'instant' && <blockquote>{local && text.trim() ? text : localExample}</blockquote>}
            {capture.busy ? <div className="pg-row">
              <span role="status">{capture.active ? 'Recording · ' + capture.seconds + ' s' : 'Opening microphone…'}</span>
              <Button disabled={!capture.active} onClick={capture.finish}>Finish recording</Button>
              <Button onClick={capture.discard}>Discard</Button>
            </div> : <Button disabled={task.busy} onClick={record}>Record my voice</Button>}
            {capture.error && !file && <Notice tone="danger">{capture.error}</Notice>}
            <label className="field">Choose your own recording, up to 25 MB
              <input className="input" type="file" accept="audio/*" disabled={task.busy || capture.busy} onChange={e=>{
                const chosen = e.target.files?.[0]; setGrant(false); resetOutput(); task.cancel();
                e.target.value = '';
                if (chosen && (!chosen.size || chosen.size > 25*1024*1024 || !chosen.type.startsWith('audio/'))) {
                  setFile(undefined); task.fail('Choose a nonempty audio recording up to 25 MB.'); return;
                }
                setFile(chosen);
              }}/>
            </label>
            {file && <><small>{file.name}</small><Sample blob={file}/></>}
            <label className="pg-choice"><input type="checkbox" checked={grant} disabled={!file || task.busy} onChange={e=>setGrant(e.target.checked)}/>
              I confirm this recording contains only my own voice. {local ?
                tool === 'instant' ? 'I agree to store the sample and a reusable voice clone in this browser and use them on the paired computer.' :
                  'I agree to convert this recording with my saved voice on the paired computer.'
                : 'I consent to uploading it for ' + (tool === 'instant' ? 'creation and storage of a reusable voice clone in my account.' : 'conversion to a voice I have permission to use.')}
            </label>
            {tool === 'convert' && lab.stream && <label className="pg-choice">
              <input type="checkbox" checked={live} onChange={e=>setLive(e.target.checked)} disabled={task.busy}/>Play as the audio arrives
            </label>}
          </>}
          <Button variant="primary" disabled={!ready || task.busy} onClick={()=>run()}>
            {tool === 'design' ? 'Generate previews' : tool === 'instant' ? 'Create my voice clone' : tool === 'stream' || tool === 'speak' ? 'Read aloud' : 'Convert now'}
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
          <Button onClick={()=>{task.cancel();showNotice(local ? 'Cancelled.' : 'Stopped waiting. Check your account before running again.');}}>{local ? 'Cancel' : 'Stop waiting'}</Button>
        </div>}
        {notice && <p role="status">{notice}</p>}
        {task.warning && <Notice tone="warn">{task.warning}</Notice>}
        {task.error && <Notice tone="danger">{task.error}{!local && ' Check your account before sending another request.'}</Notice>}
        {source.adapter.manifest.credentials.some(field=>field.secret && field.required) &&
          <Button variant="quiet" disabled={task.busy || capture.busy || enrolling} onClick={disconnect}>Disconnect {source.adapter.manifest.name}</Button>}
      </>}
    </div>
  </Modal>;
}

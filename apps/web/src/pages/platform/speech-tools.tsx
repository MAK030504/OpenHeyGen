import { useId, useState } from 'react';
import { ArrowRight, Mic } from 'lucide-react';
import type { VoiceChoice } from '@openheygen/contracts';
import { Button } from '@openheygen/ui-theme';
import { Recorder } from '../../editor/audio.tsx';
import { useApp } from '../../services.tsx';
import { useTabDraft } from '../common/tab-draft.ts';
import { Kept } from '../creative/kept.ts';
import { RecentResults } from '../creative/results.tsx';
import { VoiceCard } from '../creative/voice.tsx';
import { VoiceLabDialog } from '../voices/lab.tsx';
import { Heading } from './tools.tsx';
import '../creative/creative.css';
import './speech-tools.css';

const examples = [
  ['Travel guide', 'Take the narrow trail behind the lighthouse. At low tide, you can walk all the way to the little island.'],
  ['Quick lesson', 'Hold a pencil in a glass of water. The bend you see is a clue to how light changes direction.'],
  ['Team message', 'Welcome to the workshop. Open your notebook and sketch one thing you want to build today.'],
] as const;

function Narration({ voice }: { voice?: VoiceChoice }) {
  const id = useId();
  const source = useApp().bound('voice');
  const [kept] = useState(() => {
    const values = new Map<string, unknown>();
    if (voice && voice.providerId === source?.adapter.manifest.id) values.set('voice.picked', voice);
    return values;
  });
  const { draft, patch } = useTabDraft('public-narration', { text: String(examples[0][1]) });
  return <div className="cr cr-panel ht-narration">
    <div className="ht-actions" role="group" aria-label="Example scripts">
      {examples.map(([name, text]) => <Button key={name} aria-pressed={draft.text === text}
        onClick={() => { patch({ text }); document.getElementById(id)?.focus(); }}>{name}</Button>)}
    </div>
    {source?.adapter.voice ? <>
      <p className="small">
        <a href="#/settings?stage=voice">{source.adapter.manifest.name}</a>
        {source.adapter.manifest.location === 'remote' && ' processes your script after confirmation and may charge your account.'}
        {source.adapter.manifest.location === 'local' && ' runs on your connected computer.'}
      </p>
      <Kept value={kept}>
        <VoiceCard id={id} text={draft.text} onText={text => patch({ text })}/>
      </Kept>
    </> : <>
      <label htmlFor={id}>Script</label>
      <textarea id={id} className="input" rows={5} value={draft.text} onChange={e => patch({ text: e.target.value })}/>
      <p>Choose a voice source before generating. Your words stay in this tab while you set it up.</p>
      <a className="hg-btn-cyan" href="#/settings?stage=voice">Choose a voice source <ArrowRight size={17}/></a>
    </>}
    <RecentResults kind="voice"/>
  </div>;
}

export function VoiceGenerator() {
  return <section className="hp-split ht-split ht-speech">
    <div>
      <Heading title="Make a voiceover">Choose a voice to read your script, then download the recording or reuse it in Studio.</Heading>
      <a href="#/tool/ai-voice-cloning">Use your own voice</a>
    </div>
    <Narration/>
  </section>;
}

const reading = 'Every Saturday morning, I take the long way to the market. I cross the little wooden bridge and follow the river. What will I find this week? Last time I came home with a basket of ripe plums and a recipe for a wonderful tart. Today I am looking for fresh bread, a few lemons and a good story to share.';

export function VoiceCloning() {
  const app = useApp();
  const provider = app.bound('voice')?.adapter;
  const supported = app.providers.filter(p => p.voice?.lab).map(p => p.manifest.name);
  const [record, setRecord] = useState(false);
  const [dialog, setDialog] = useState<{ file?: File }>();
  const [created, setCreated] = useState<VoiceChoice>();
  return <section className="hp-split ht-split ht-speech">
    <div>
      <Heading title="Clone your voice">Record yourself once and use your own voice to narrate new scripts.</Heading>
      <h2>Example to read aloud</h2>
      <p>{reading}</p>
      <a href="#/tool/ai-voice-generator">Use a ready-made voice instead</a>
    </div>
    {created ? <Narration voice={created}/> : <div className="hp-box ht-card">
      <h2><Mic/> Your voice sample</h2>
      {provider?.voice?.lab ? <>
        <p>Record in a quiet room or upload a file with only your voice. Listen and confirm before sending it to {provider.manifest.name}. Your account may be charged.</p>
        {record ? <div className="ht-recorder">
          <Recorder script="" local onUse={async blob => {
            if (blob.size > 25 * 1024 ** 2) throw Error('Record a shorter sample, up to 25 MB.');
            setDialog({ file: new File([blob], 'my-voice.wav', { type: blob.type }) });
            setRecord(false);
          }}/>
          <Button onClick={() => setRecord(false)}>Back to file upload</Button>
        </div> : <div className="ht-actions">
          <button className="hg-btn-cyan" onClick={() => setDialog({})}>Upload a recording</button>
          <Button onClick={() => setRecord(true)}>Use microphone</Button>
        </div>}
        {dialog && <VoiceLabDialog mode="clone" initialFile={dialog.file} close={() => setDialog(undefined)}
          reload={() => app.toast('Check your saved voices for the new voice.')} onCreated={setCreated}/>}
        <a href="#/voices">View saved voices</a>
      </> : <>
        <p>Cloning needs a voice provider that supports it. Choose {supported.join(' or ') || 'a compatible source'} in voice settings and add your own key with voice creation permission. Your provider stores the clone and may charge your account.</p>
        <a className="hg-btn-cyan" href="#/settings?stage=voice">Set up voice cloning <ArrowRight size={17}/></a>
      </>}
    </div>}
  </section>;
}

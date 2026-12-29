import { useEffect, useMemo, useRef, useState } from 'react';
import { Button, Notice } from '@openheygen/ui-theme';
import { hasConsent } from '@openheygen/studio-core';
import { useApp } from '../../services.tsx';
import { browserVoices } from '@openheygen/providers';
import { Mic, PhoneOff } from 'lucide-react';
import { people, publicPortrait } from '../../pages/avatars/illustration.ts';
import { useCapture } from '../../editor/capture.ts';
import { transcribeWords } from '../../pages/common/transcribe.ts';
import { useTask } from '../../pages/common/use-task.ts';
import { EditBar, OpenEdit, useEdits } from '../common/edits.tsx';
import { images, inspect, useUrl } from '../common/files.tsx';
import { ModuleSetup } from '../../lib/local-module.tsx';
import { AppPage } from '../frame.tsx';
import { blank, example, knowledge, transcript, type LiveSettings, type Turn } from './live-context.ts';
import { answerFromNotes, playIllustration, speakAnswer } from './live-audio.ts';
import { connectVideo, liveRequest, type VideoSession } from './live-video.ts';
import './live.css';

const id = 'live-avatar-v1';
const time = () => performance.now();
type Room = { signal: AbortSignal; video?: VideoSession; audio?: AudioContext; close(): void };
type Phase = 'setup' | 'connecting' | 'ready' | 'lost' | 'closed';

export function LiveAvatar() {
  const { store } = useApp();
  const edits = useEdits(blank);
  const { value: settings, patch } = edits;
  // A model can take a while to download. Keep any notes edited while it loads.
  const latestPatch = useRef(patch);
  latestPatch.current = patch;
  const setup = useTask(), response = useTask(), mic = useCapture('microphone');
  const [phase, show] = useState<Phase>('setup');
  const [status, report] = useState('');
  const [history, remember] = useState<Turn[]>([]);
  const [input, type] = useState('');
  const [pose, draw] = useState(0);
  const [delay, latency] = useState<string>();
  const [permission, agree] = useState('');
  const [approved, authorize] = useState<File>();
  const [installed, setInstalled] = useState(false);
  const [recordVideo, chooseVideo] = useState(false);
  const [clip, saveClip] = useState<Blob>();
  const [recordError, recordingProblem] = useState('');
  const [configured, found] = useState(false);
  const [recording, keep] = useState<Blob>();
  const [library, setLibrary] = useState<ReturnType<typeof knowledge>>();
  const video = useRef<HTMLVideoElement>(null), audio = useRef<HTMLAudioElement>(null);
  const stage = useRef<HTMLDivElement>(null);
  const recorder = useRef<MediaRecorder | undefined>(undefined);
  const head = !settings.video && settings.presenter === 'head';
  const photo = !settings.video && settings.presenter === 'photo';
  const preview = useUrl(photo ? settings.photo : undefined);
  const illustrated = !settings.video && !head && !photo;
  const canRecord = typeof MediaRecorder !== 'undefined' &&
    (photo || (head && typeof HTMLCanvasElement.prototype.captureStream === 'function'));
  const room = useRef<Room | undefined>(undefined);
  const log = useRef<HTMLOListElement>(null);
  const greeting = settings.greeting.trim();
  const ready = phase === 'ready';
  const active = ready || phase === 'connecting';
  const sound = useUrl(recording);
  const movie = useUrl(clip);
  const download = useUrl(useMemo(() => history.length ? new Blob([transcript(history)], {type:'text/plain'}) : undefined, [history]));
  const config = useUrl(useMemo(() => new Blob([JSON.stringify({...settings,head:undefined,photo:undefined}, null, 2)], { type: 'application/json' }), [settings]));
  const portraits = useMemo(() => illustrated ? Array.from({length:6}, (_, i) => publicPortrait(settings.presenter, i)) : [], [illustrated, settings.presenter]);
  const current = useRef<Turn | undefined>(undefined);

  const checkPresenter = async () => {
    if (!illustrated) return;
    const person = await store.avatars.get('illustrated-' + settings.presenter);
    if (person && !hasConsent(person)) throw Error('Permission for this presenter was withdrawn. Choose another illustration.');
  };
  const markInterrupted = () => {
    if (current.current) {
      const turn = current.current;
      remember(rows => rows.map(row => row === turn ? {...row, interrupted: true} : row));
      current.current = undefined;
    }
  };
  const interrupt = () => {
    markInterrupted();
    mic.discard();
    response.cancel();
    report('');
  };
  const end = (next: 'closed' | 'lost', reason: string) => {
    interrupt();
    setup.cancel();
    room.current?.close();
    room.current = undefined;
    show(next);
    report(reason);
  };
  useEffect(() => {
    const leave = () => {
      if (room.current) end('closed', 'Session ended when you left this page.');
    };
    window.addEventListener('pagehide', leave);
    return () => { window.removeEventListener('pagehide', leave); room.current?.close(); };
  }, []);
  useEffect(() => {
    if (!ready || response.busy || mic.busy) return;
    const idle = setTimeout(() => end('closed', 'Session ended after three minutes of inactivity.'), 180_000);
    return () => clearTimeout(idle);
  }, [ready, response.busy, mic.busy, input]);
  useEffect(() => { if (mic.active && mic.seconds >= 30) mic.finish(); }, [mic.active, mic.seconds, mic.finish]);
  useEffect(() => { if (log.current) log.current.scrollTop = log.current.scrollHeight; }, [history]);

  useEffect(() => {
    if (response.error) {
      report('');
      markInterrupted();
    }
  }, [response.error]);

  const speak = async (session: Room, text: string, started: number, signal: AbortSignal) => {
    await checkPresenter();
    signal.throwIfAborted();
    const turn: Turn = {speaker:'Avatar', text};
    current.current = turn;
    remember(rows => [...rows, turn]);
    const wav = await speakAnswer(text, settings.voice, signal, report);
    signal.throwIfAborted();
    await checkPresenter();
    signal.throwIfAborted();
    keep(wav);
    const onStart = () => {
      if (signal.aborted) return;
      const next = {...turn, latency:Math.round(time() - started)};
      current.current = next;
      remember(rows => rows.map(row => row === turn ? next : row));
      report('Speaking');
    };
    if (session.video) {
      report('Waiting for the live video…');
      await session.video.speak(wav, signal, onStart, text);
    } else await playIllustration(session.audio!, wav, signal, draw, onStart);
    signal.throwIfAborted();
    current.current = undefined;
    report('');
  };
  const capture = (player: VideoSession) => {
    if (!player.capture || !canRecord || !recordVideo) return;
    let stream: MediaStream | undefined;
    try {
      stream = player.capture();
      const writer = recorder.current = new MediaRecorder(stream);
      const chunks: Blob[] = [];
      let bytes = 0;
      const release = () => stream?.getTracks().forEach(track=>track.stop());
      writer.ondataavailable = event => {
        if (event.data.size) chunks.push(event.data);
        bytes += event.data.size;
        if (bytes >= 256 * 1024 * 1024 && writer.state !== 'inactive') {
          recordingProblem('Video reached 256 MB. Save it below. You can keep talking.');
          writer.stop();
        }
      };
      writer.onstop = () => {
        release();
        if (recorder.current !== writer) return;
        recorder.current = undefined;
        if (chunks.length) saveClip(new Blob(chunks, {type:chunks[0]!.type || writer.mimeType}));
        else recordingProblem('No video was recorded. Check recording support in this browser.');
      };
      writer.onerror = () => recordingProblem('Video recording stopped. You can still save your transcript.');
      writer.start(1000);
    } catch {
      stream?.getTracks().forEach(track=>track.stop());
      recorder.current = undefined;
      recordingProblem('This browser could not record the video. You can still save your transcript.');
    }
  };
  const start = (reconnect = false) => {
    if (head && (!settings.head || approved !== settings.head)) return;
    if (photo && (!installed || !settings.photo || approved !== settings.photo)) return;
    if (settings.video && (!configured || permission !== settings.faceId || !confirm('Start a new paid Simli session? Your generated speech goes to Simli. Charges apply until you end the session, up to ten minutes.'))) return;
    void setup.run(async () => {
      const notes = knowledge(settings.notes);
      setLibrary(notes);
      if (!greeting) throw Error('Add a welcome message first.');
      const controller = new AbortController();
      const session: Room = { signal: controller.signal, close: () => {
        if (session.signal.aborted) return;
        if (recorder.current?.state === 'recording') recorder.current.stop();
        controller.abort();
        session.video?.close();
        void session.audio?.close();
      }};
      const lost = (reason?: string) => {
        if (!session.signal.aborted) end('lost', reason || 'Connection lost. Reconnect to keep talking with the same notes.');
      };
      room.current = session;
      recordingProblem('');
      if (photo) setInstalled(false);
      show('connecting');
      report('Connecting…');
      latency(undefined);
      const started = time();
      try {
        if (settings.video) {
          session.video = await connectVideo(settings.faceId, video.current!, audio.current!, session.signal, lost);
        } else {
          const ctx = session.audio = new AudioContext();
          await Promise.all([ctx.resume(), checkPresenter()]);
          session.signal.throwIfAborted();
          if (photo) {
            const {connectPhoto} = await import('./live-photo.ts');
            session.video = await connectPhoto(settings.photo!, video.current!, ctx, session.signal, lost, report);
          } else if (head) {
            report('Preparing your 3D presenter…');
            const {connectHead} = await import('./live-head.ts');
            session.video = await connectHead(settings, stage.current!, ctx, session.signal, () => lost());
          }
          ctx.onstatechange = () => { if (ctx.state !== 'running') lost(); };
        }
      } catch (error) {
        if (!session.signal.aborted) {
          session.close();
          room.current = undefined;
          show('lost');
          report('');
          throw error;
        }
        return;
      }
      if (session.signal.aborted) return;
      if (session.video) capture(session.video);
      latency((head ? '3D avatar ready' : settings.video || photo ? 'First video frame' : 'Sound ready') + ' · ' + Math.round(time() - started) + ' ms');
      show('ready');
      report('');
      if (!reconnect || !history.length) {
        type('');
        remember([]);
        keep(undefined);
        void response.run(({signal}) => speak(session, greeting, started, signal));
      }
    });
  };

  const ask = (question: string) => {
    const session = room.current;
    if (!session || !ready || !question.trim() || !library) return;
    interrupt();
    const started = time();
    type('');
    const words = question.trim();
    remember(rows => [...rows, {speaker:'You', text:words}]);
    void response.run(async ({ signal }) => {
      const match = library.match(words);
      if (!match) throw Error('There is no matching topic in your notes. Try one of the questions above.');
      const answer = settings.conversational
        ? await answerFromNotes(words, match.answer, history, signal, report)
        : match.answer;
      signal.throwIfAborted();
      await speak(session, answer, started, signal);
    });
  };
  const listen = async () => {
    interrupt();
    const session = room.current;
    const capture = await mic.record();
    if (!capture || !session || session.signal.aborted) return;
    void response.run(async ({signal}) => {
      const words = await transcribeWords({...capture, name:'Question', video:false, width:0, height:0},
        signal, report, 'English').catch(error => {
        if (/silent|no speech/i.test(error.message)) throw Error('No speech detected. Move closer to the microphone or type your question.');
        throw error;
      });
      signal.throwIfAborted();
      type(words.map(w => w.text).join('').trim().slice(0, 350));
      report('Review the question, then press Send.');
    });
  };
  const check = () => setup.run(async ({signal}) => {
    found(false);
    const result = await liveRequest({action:'configured'}, signal);
    if (!result.configured) throw Error('The runner has no Simli key. Follow the setup steps above, then check again.');
    found(true);
  });
  const reset = () => { agree(''); authorize(undefined); found(false); setup.cancel(); report(''); };
  const choosePhoto = (file?: File) => {
    if (!file) return;
    reset();
    void setup.run(async ({signal}) => {
      const {width, height} = await inspect(file, file.name, images);
      signal.throwIfAborted();
      if (Math.min(width, height) < 96) throw Error('Choose a larger portrait with a clear face.');
      latestPatch.current({photo:file});
    });
  };
  const chooseHead = (file?: File) => {
    reset();
    void setup.run(async ({signal}) => {
      try {
        const {downloadHead,inspectHead} = await import('./live-head.ts');
        const avatar = file ?? await downloadHead(signal, report);
        await inspectHead(avatar);
        signal.throwIfAborted();
        latestPatch.current({head:avatar,body:'F'});
      } finally { if (!signal.aborted) report(''); }
    });
  };
  const importFile = (file?: File) => {
    if (!file) return;
    reset();
    void setup.run(async ({signal}) => {
      if (file.size > 100_000) throw Error('Use a text or settings file under 100 KB.');
      const text = await file.text();
      signal.throwIfAborted();
      if (!file.name.toLowerCase().endsWith('.json')) {
        if (text.length > 25000) throw Error('Keep notes under 25,000 characters.');
        knowledge(text);
        latestPatch.current({notes:text});
        return;
      }
      let data: LiveSettings;
      try { data = JSON.parse(text); }
      catch { throw Error('Choose a valid settings file exported by Live Avatar.'); }
      if (!data || !Object.keys(blank).every(k => typeof data[k as keyof LiveSettings] === typeof blank[k as keyof LiveSettings])
        || ![...people,'head','photo'].includes(data.presenter) || !Object.hasOwn(browserVoices, data.voice) || data.greeting.length > 500
        || data.notes.length > 25000 || data.faceId.length > 128) throw Error('Choose settings exported by Live Avatar.');
      patch({presenter:data.presenter, voice:data.voice, greeting:data.greeting, notes:data.notes,
        video:data.video, faceId:data.faceId, conversational:data.conversational,
        head:undefined, photo:undefined, body:data.body === 'M' ? 'M' : 'F',
        mood:data.mood === 'neutral' ? 'neutral' : 'happy',
        camera:data.camera === 'full' || data.camera === 'head' ? data.camera : 'upper'});
    });
  };

  return <AppPage title="Live Avatar" className="live-avatar">
    <p>Give a presenter your notes, then ask questions by voice or text and hear the answers.</p>
    <section className="la-stage">
      <div className="la-face">
        <video ref={video} autoPlay playsInline muted hidden={!(settings.video || photo) || !active} aria-label="Live video" />
        <audio ref={audio} autoPlay />
        {photo && !active && (preview ? <img alt="Your selected portrait" src={preview} /> : <p>Choose a portrait to see it here.</p>)}
        <div className="la-head" hidden={!head || !active} ref={stage} aria-label="Animated 3D presenter"/>
        {head && !active && <p>{settings.head ? 'Start to see your 3D presenter.' : 'Try the example or choose a 3D avatar.'}</p>}
        {illustrated && <img alt={settings.presenter + ', illustrated presenter'} src={portraits[pose]} />}
        {settings.video && !active && <p>Connect to see your authorized presenter.</p>}
        <strong>{!active ? phase === 'lost' ? 'Disconnected' : phase === 'closed' ? 'Ended' : settings.video ? 'Live video' : photo ? 'Live photo' : head ? '3D presenter' : 'Illustration'
          : mic.active ? 'Listening · ' + mic.seconds + ' s' : mic.busy ? 'Requesting microphone…' : status || 'Ready for a question'}</strong>
        {delay && <small>{delay}</small>}
      </div>
      <div className="la-controls">
        {!active && <div className="pg-stack">
          <div className="pg-row">
            <Button onClick={() => patch(example)}>Use workshop example</Button>
            <label className="field">Load notes or settings<input type="file" accept=".txt,.json" onChange={e => { importFile(e.target.files?.[0]); e.target.value = ''; }}/></label>
          </div>
          <label className="field">Welcome message<input className="input" maxLength={500} value={settings.greeting}
            placeholder="Welcome to the workshop." onChange={e => patch({greeting:e.target.value})}/></label>
          <label className="field">Notes · one topic and answer per line<textarea className="input" rows={5} maxLength={25000}
            value={settings.notes} onChange={e => patch({notes:e.target.value})} placeholder="Opening hours | We open at ten." /></label>
          <div className="pg-row">
            <label className="field">Presenter<select className="input" value={settings.video ? 'video' : settings.presenter} onChange={e => {
              reset(); patch(e.target.value === 'video' ? {video:true} : {video:false, presenter:e.target.value});
            }}>
              {people.map(p => <option key={p} value={p}>{p} · illustrated</option>)}
              <option value="head">3D avatar · in this browser</option>
              <option value="photo">Live photo · on this computer</option>
              <option value="video">Live video · Simli account required</option>
            </select></label>
            <label className="field">English voice<select className="input" value={settings.voice} onChange={e => patch({voice:e.target.value})}>
              {Object.keys(browserVoices).map(key => <option key={key} value={key}>{key.slice(3,4).toUpperCase()+key.slice(4)}</option>)}
            </select></label>
          </div>
          <label><input type="checkbox" checked={settings.conversational} onChange={e=>patch({conversational:e.target.checked})}/> Rephrase answers with local AI using recent conversation · 367 MB on first use</label>
          <p className="small">{settings.conversational ? 'AI can make mistakes. Check answers against your notes.' : 'Reads the closest matching note aloud.'} Local speech may download 97 MB. Your microphone stays off until you choose Record.</p>
          {photo && <section className="la-setup">
            <b>Animate a portrait</b>
            <p>Pick a clear photo of one person facing the camera. Your connected computer receives the portrait and spoken replies. It needs to stay connected until you end the conversation.</p>
            <p className="small">For commercial use, check permission and credit requirements with the <a href="https://github.com/MRzzm/HDTF" target="_blank" rel="noreferrer">HDTF team</a> first.</p>
            <ModuleSetup id="livetalking" onReady={setInstalled} disabled={setup.busy}/>
            <label className="field">Portrait · JPG, PNG or WebP up to 20 MB
              <input type="file" accept={images} disabled={setup.busy}
                onChange={e=>{choosePhoto(e.target.files?.[0]); e.target.value='';}}/>
            </label>
            {settings.photo && <>
              <span>{settings.photo.name}</span>
              <label><input type="checkbox" checked={approved===settings.photo}
                onChange={e=>authorize(e.target.checked ? settings.photo : undefined)}/> I have permission to animate this person and use their photo on the connected computer.</label>
              <Button disabled={setup.busy} onClick={()=>{reset(); patch({photo:undefined});}}>Remove portrait</Button>
            </>}
          </section>}
          {head && <section className="la-setup">
            <b>3D presenter</b>
            <p>Use the free example or your own avatar. Speech and animation stay in this browser. Mouth timing is estimated from the words.</p>
            <Button disabled={setup.busy} onClick={()=>chooseHead()}>Download example avatar · 37 MB</Button>
            <label className="field">Your 3D avatar<input type="file" accept=".glb" disabled={setup.busy}
              onChange={e=>{const file=e.target.files?.[0]; if (file) chooseHead(file); e.target.value='';}}/></label>
            {settings.head && <>
              <span>{settings.head.name}</span>
              <div className="pg-row">
                <label className="field">Framing<select className="input" value={settings.camera ?? 'upper'}
                  onChange={e=>patch({camera:e.target.value as LiveSettings['camera']})}>
                  <option value="head">Close-up</option><option value="upper">Upper body</option><option value="full">Full body</option>
                </select></label>
                <label className="field">Expression<select className="input" value={settings.mood ?? 'happy'}
                  onChange={e=>patch({mood:e.target.value as LiveSettings['mood']})}>
                  <option value="happy">Happy</option><option value="neutral">Neutral</option>
                </select></label>
              </div>
              <label><input type="checkbox" checked={approved===settings.head}
                onChange={e=>authorize(e.target.checked ? settings.head : undefined)}/> I have permission to animate this avatar.</label>
              <Button disabled={setup.busy} onClick={()=>{reset(); patch({head:undefined});}}>Remove 3D avatar</Button>
            </>}
            <details><summary>Advanced</summary>
              <p>Use a self-contained GLB under 100 MB with a full-body Mixamo rig, ARKit face shapes and Oculus visemes. The example is TalkingHead’s CC0 MPFB model from GitHub.</p>
              <label className="field">Body rig<select className="input" value={settings.body ?? 'F'}
                onChange={e=>patch({body:e.target.value === 'M' ? 'M' : 'F'})}>
                <option value="F">F</option><option value="M">M</option>
              </select></label>
              <a href="./third-party-notices.txt">3D software credits</a>
            </details>
          </section>}
          {canRecord && <label><input type="checkbox" checked={recordVideo} onChange={e=>chooseVideo(e.target.checked)}/> Record the presenter and replies until the session ends · up to 256 MB</label>}
          {settings.video && <section className="la-setup">
            <b>Paid video setup</b>
            <p>Use a face you have permission to animate. Simli receives the face ID and generated speech. The microphone recording stays here.</p>
            <div><a href="https://app.simli.com/" target="_blank" rel="noreferrer">Open Simli</a> · <a href="#/settings">Connect this computer</a></div>
            <details><summary>Advanced</summary>Set SIMLI_API_KEY in your runner environment. Restart the runner and reconnect in AI Sources. Use your own Simli face ID below.</details>
            <label className="field">Face ID<input className="input" maxLength={128} value={settings.faceId}
              onChange={e => { agree(''); patch({faceId:e.target.value.trim()}); }}/></label>
            <label><input type="checkbox" disabled={!settings.faceId} checked={!!permission && permission===settings.faceId} onChange={e => agree(e.target.checked ? settings.faceId : '')}/> I have permission to animate this face and send generated speech.</label>
            <Button disabled={setup.busy} onClick={check}>Check setup</Button>
            {configured && <p role="status">The runner has a key. Simli checks it when you connect.</p>}
            <a href="./simli-notice.txt">Video transport credits</a>
          </section>}
          <EditBar edits={edits} id={id} data={{...settings,head:head ? settings.head : undefined,photo:photo ? settings.photo : undefined}} disabled={setup.busy} onChange={reset}/>
          <OpenEdit<LiveSettings> id={id} load={data=>{reset(); edits.reset(data);}} disabled={setup.busy}/>
          <a href={config} download="live-avatar.json">Download settings</a>
          {(head || photo) && <small>Save a draft to keep the avatar here. Downloaded settings contain text and preferences only.</small>}
          <Button variant="primary" disabled={setup.busy || !greeting || !settings.notes.trim() ||
            (head && (!settings.head || approved!==settings.head)) ||
            (photo && (!installed || !settings.photo || approved!==settings.photo)) ||
            (settings.video && (!configured || !settings.faceId || permission !== settings.faceId))}
            onClick={() => start(phase === 'lost')}>{phase === 'lost' ? 'Reconnect' : 'Start conversation'}</Button>
          {phase === 'lost' && <Button onClick={() => end('closed','Session ended.')}>End session</Button>}
          {setup.busy && <Button onClick={()=>{setup.cancel();report('');}}>Cancel</Button>}
          {status && <p role="status">{status}</p>}
        </div>}
        {setup.error && <Notice tone="danger">{setup.error}</Notice>}
        {recordError && <Notice tone="warn">{recordError}</Notice>}
        {movie && <a className="btn" href={movie} download={'presenter.'+(clip?.type.includes('mp4')?'mp4':'webm')}>Save recorded video</a>}
        {active && <div className="pg-stack">
          <p role="status">{mic.active ? 'Listening. Stop within 30 seconds to review your words.' : status || 'Ask about your notes.'}</p>
          {ready && <div className="pg-row">{library?.topics.map((topic,i) => <Button key={i} onClick={()=>ask(topic)}>{topic}</Button>)}</div>}
          {ready && <form className="pg-stack" onSubmit={e=>{e.preventDefault();ask(input);}}>
            <label className="field">Question<input className="input" value={input} placeholder="What are your opening hours?" maxLength={350} onChange={e=>type(e.target.value)}/></label>
            <div className="pg-row">
              <Button variant="primary" type="submit" disabled={!input.trim()}>Send</Button>
              <Button type="button" onClick={() => mic.active ? mic.finish() : void listen()} disabled={mic.busy && !mic.active}>
                <Mic size={15}/>{mic.active ? 'Stop recording' : 'Record question'}
              </Button>
              {(mic.busy || response.busy) && <Button type="button" onClick={interrupt}>Interrupt</Button>}
            </div>
            <small>Recording transcribes up to 30 seconds in English on this device. First use may download 44 MB.</small>
          </form>}
          {mic.error && <Notice tone="warn">{mic.error} You can still type your question.</Notice>}
          {response.error && <Notice tone="warn">{response.error}</Notice>}
          <Button onClick={() => end('closed','Session ended. Download your transcript before leaving.')}><PhoneOff size={15}/>End session</Button>
        </div>}
      </div>
    </section>
    {!!history.length && <section className="la-history">
      <h2>Transcript</h2>
      <p className="small">Timing runs from Start or Send to local playback or the live service reporting speech. Your conversation stays here until you leave or start over.</p>
      <ol ref={log} role="log" aria-label="Conversation">
        {history.map((row,i) => <li key={i}><b>{row.speaker}</b> {row.latency !== undefined && <small> · {row.latency} ms</small>} {row.interrupted && <small> · interrupted</small>}<p>{row.text}</p></li>)}
      </ol>
      <div className="pg-row"><a className="btn" download="conversation.txt" href={download}>Download transcript</a>
        {sound && <a className="btn" href={sound} download="avatar-reply.wav">Save last voice reply</a>}
      </div>
    </section>}
    <a href="#/card">Back to business card</a>
  </AppPage>;
}

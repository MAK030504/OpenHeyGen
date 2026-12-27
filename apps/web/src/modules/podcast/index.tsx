/** Video podcast: a two person script becomes scenes that cut between two avatars. */
import type { Aspect, Avatar, VoiceChoice } from '@openheygen/contracts';
import { hasConsent } from '@openheygen/studio-core';
import { Button, Notice } from '@openheygen/ui-theme';
import { useState } from 'react';
import { DataNote, SetupNotice, useVoices, voiceChoice } from '../../pages/common/sources.tsx';
import { openNew } from '../../pages/common/projects.ts';
import { AspectPicker } from '../../pages/common/ui.tsx';
import { progressText, useTask } from '../../pages/common/use-task.ts';
import { useApp, useCollection } from '../../services.tsx';
import { podcastProject, type Speaker } from './build.ts';
import { parseTalk } from './turns.ts';
import './podcast.css';

export default function Podcast() {
  const app = useApp(); const { store } = app; const avatars = useCollection('avatars'); const { voices } = useVoices(); const source = app.bound('voice');
  const [script, setScript] = useState(''); const [title, setTitle] = useState(''); const [topic, setTopic] = useState(''); const [aspect, setAspect] = useState<Aspect>('16:9'); const [tags, setTags] = useState(true);
  const [avatarIds, setAvatarIds] = useState(['', '']); const [voiceIds, setVoiceIds] = useState(['', '']);
  const writing = useTask(); const saving = useTask();
  const usable: Avatar[] = avatars?.filter(hasConsent) ?? []; const talk = parseTalk(script); const writer = app.bound('script');
  const avatarFor = (i: number) => usable.find((a) => a.id === avatarIds[i]) ?? usable[i] ?? usable[0];
  const voiceFor = (i: number): VoiceChoice | null => {
    const found = voices?.find((v) => v.id === voiceIds[i]) ?? voices?.[i] ?? voices?.[0];
    return source && found ? voiceChoice(source.adapter.manifest.id, found) : null;
  };
  const write = () => writing.run(async (ctx) => {
    if (!writer?.adapter.script) throw new Error('Choose a script writing source in AI sources.');
    const { scenes } = await writer.adapter.script.write({
      instruction: `Write a short podcast conversation between two hosts named Alex and Sam about: ${topic.trim()}\nEvery scene is one host's turn and must start with "Alex:" or "Sam:". They take turns.`,
    }, { credentials: writer.credentials, ...ctx });
    setScript(scenes.join('\n'));
  });
  const make = () => saving.run(async () => {
    const speakers = [0, 1].map((i): Speaker => {
      const avatar = avatarFor(i); if (!avatar) throw new Error('Create an avatar first.');
      return { avatarId: avatar.id, voice: voiceFor(i) };
    }) as [Speaker, Speaker];
    await openNew(store, podcastProject(title.trim() || 'Video podcast', aspect, talk, speakers, tags));
  });
  return <div className="pod">
    <section className="pod-card"><h2>Script</h2>
      <p className="small muted">Start each turn with the speaker's name and a colon. A line without a name goes on with the same speaker.</p>
      <textarea className="input" aria-label="Podcast script" rows={10} placeholder={'Host: Welcome to the show.\nGuest: Thanks for having me.'} value={script} onChange={(e) => setScript(e.target.value)} />
      {talk.error ? <Notice tone="hint">{talk.error}</Notice> : talk.turns.length ? <p className="small muted">{talk.turns.length} turns between {talk.names.join(' and ')}.</p> : null}
      <details><summary>Write it from a topic instead</summary><div className="pod-topic">
        <SetupNotice stage="script" purpose="Writing from a topic" />
        <input className="input" aria-label="Topic" maxLength={500} placeholder="What should they talk about?" value={topic} onChange={(e) => setTopic(e.target.value)} />
        <DataNote stage="script" />
        <Button disabled={!writer || !topic.trim() || writing.busy} onClick={() => void write()}>{writing.busy ? progressText(writing.progress, 'Writing') : script.trim() ? 'Replace the script' : 'Write the script'}</Button>
        {writing.error ? <Notice tone="danger">{writing.error}</Notice> : null}
      </div></details>
    </section>
    <section className="pod-card"><h2>Speakers</h2>
      {avatars && !usable.length ? <Notice tone="hint">You need an avatar first. <a href="#/avatars?new=1">Create one</a>.</Notice> : null}
      <SetupNotice stage="voice" purpose="Speaking the script">You can also pick voices later in the studio.</SetupNotice>
      <div className="pod-speakers">{[0, 1].map((i) => { const name = talk.names[i] ?? `Speaker ${i + 1}`; return <fieldset key={i}><legend>{name}</legend>
        <label>Avatar<select className="input" aria-label={`Avatar of speaker ${i + 1}`} value={avatarFor(i)?.id ?? ''} onChange={(e) => setAvatarIds(avatarIds.map((v, at) => (at === i ? e.target.value : v)))}>{usable.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}</select></label>
        {voices?.length ? <label>Voice<select className="input" aria-label={`Voice of speaker ${i + 1}`} value={voiceFor(i)?.voiceId ?? ''} onChange={(e) => setVoiceIds(voiceIds.map((v, at) => (at === i ? e.target.value : v)))}>{voices.map((v) => <option key={v.id} value={v.id}>{v.name}</option>)}</select></label> : null}
      </fieldset>; })}</div>
      <label>Project name<input className="input" maxLength={80} placeholder="Video podcast" value={title} onChange={(e) => setTitle(e.target.value)} /></label>
      <div className="pod-row"><AspectPicker value={aspect} onChange={setAspect} /><label className="pod-check"><input type="checkbox" checked={tags} onChange={(e) => setTags(e.target.checked)} />Show name tags</label></div>
      {saving.error ? <Notice tone="danger">{saving.error}</Notice> : null}
      <Button variant="primary" disabled={!talk.turns.length || !usable.length || saving.busy} onClick={() => void make()}>Create the podcast</Button>
      <p className="small muted">This makes a project and opens it. Voices are only made, and only charged, when you press Generate there.</p>
    </section>
  </div>;
}

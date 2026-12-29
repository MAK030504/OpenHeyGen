import { useState } from 'react';
import { Modal, Button, Notice } from '@openheygen/ui-theme';
import { useApp, useCollection } from '../../services.tsx';
import { checkPermission, hasConsent, permitted } from '@openheygen/studio-core';
import { useTask } from '../../pages/common/use-task.ts';
import { dataUrl } from '../common/html.ts';
import type { VoiceChoice } from '@openheygen/contracts';
import { VoiceDialog } from '../../pages/voices/dialog.tsx';
import { ReviewSharing } from '../../pages/avatars/permissions.tsx';
import { draftProject } from '../../pages/common/projects.ts';
import { runBatch } from '../../pages/batch/queue.ts';
import { cardPage, questions } from './player.ts';
import { useUrl } from '../common/files.tsx';

export function CreateCard({ close }: { close: () => void }) {
  const task = useTask(),
    app = useApp(),
    avatars = useCollection('avatars')?.filter(hasConsent) ?? [];
  const [card, set] = useState<{ blob: Blob; portrait: string; attestedAt: number }>();
  const [video, animate] = useState(false);
  const [voice, assign] = useState<VoiceChoice|null>(null);
  const [choosing, choose] = useState(false);
  const [status, progress] = useState('');
  const [avatarId, select] = useState('');
  const avatar = avatars.find(a => a.id === avatarId);
  const canShare = !!avatar && permitted(avatar, 'share');
  const url = useUrl(avatar && canShare && card?.portrait === avatar.photoAssetId &&
    card.attestedAt === avatar.consent.attestedAt ? card.blob : undefined);
  const chosen = voice ?? avatar?.voice;
  const speech = app.bound('voice')?.adapter;
  const face = app.bound('talking-photo')?.adapter;
  const ready = !!speech?.voice && !!face && (face.manifest.location === 'browser' || !!face.talkingPhoto);
  const matching = !!chosen && chosen.providerId === speech?.manifest.id;
  const create = (form: HTMLFormElement) =>
    task.run(async ({signal}) => {
      set(undefined); progress('Checking the portrait and answers…');
      const data = new FormData(form);
      const read = (key:string) => String(data.get(key) || '').trim();
      if (['name', 'role', 'email', 'intro'].some(key => !read(key)))
        throw Error('Complete the name, role, email and welcome message.');
      const photo = avatar ? await app.store.assets.get(avatar.photoAssetId) : null;
      if (!avatar || !photo) throw Error('Choose an avatar with permission to share its portrait.');
      await checkPermission(app.store, avatar, 'share');
      signal.throwIfAborted();
      const faq = questions(read('notes'));
      const videos:string[] = [];
      const intro = read('intro');
      if (video) {
        if (!chosen || !matching) throw Error('Choose a voice from your current voice source.');
        const answers = [intro,...faq.map(f=>f.answer)];
        if (answers.length > 11 || answers.some(t=>t.length>750)) throw Error('Video cards support up to 10 topics and 750 characters per response.');
        const projects = answers.map((script,i)=>draftProject({
          title:read('name')+' · '+(faq[i-1]?.topic ?? 'Greeting'),aspect:'1:1',
          avatarId:avatar.id, voice:chosen, scripts:[script]
        }));
        await runBatch({app,projects,signal,progress});
        const exports = await app.store.exports.list();
        let bytes = 0;
        for (const p of projects) {
          signal.throwIfAborted();
          const clip = exports.find(v=>v.projectId===p.id);
          if (!clip) throw Error('The videos were not created. Review generation again or turn off video to build a text card.');
          const file = await app.store.assets.get(clip.assetId);
          if (!file) throw Error('An exported clip is missing.');
          bytes += file.blob.size;
          if (bytes > 100_000_000) throw Error('Clips exceed the 100 MB card limit. They are saved in Exported Videos.');
          videos.push(await dataUrl(file.blob));
        }
      }
      progress('Preparing the downloadable card…');
      const img = await dataUrl(photo.blob);
      await checkPermission(app.store, avatar, 'share');
      signal.throwIfAborted();
      const blob = cardPage({name:read('name'),role:read('role'),email:read('email'),intro,img,faq,videos});
      set({ blob, portrait: avatar.photoAssetId, attestedAt: avatar.consent.attestedAt });
    });
  return (
    <><Modal title="Build my profile card" open onClose={close}>
      <form
        className="pg-stack"
        onChange={() => set(undefined)}
        onSubmit={(e) => {
          e.preventDefault();
          void create(e.currentTarget);
        }}
      >
        <label>
          Portrait
          <select required className="input" name="avatar" value={avatarId} disabled={task.busy} onChange={e=>select(e.target.value)}>
            <option value="">Choose avatar</option>
            {avatars.map((a) => (
              <option value={a.id} key={a.id}>
                {a.name}
              </option>
            ))}
          </select>
        </label>
        <a href="#/avatars?new=1">Add a portrait</a>
        {avatar && !canShare && <ReviewSharing avatar={avatar}/>}
        {['name', 'role', 'email', 'intro'].map((k) => (
          <label key={k}>
            {k === 'intro' ? 'Welcome message' : k[0]!.toUpperCase() + k.slice(1)}
            <input required readOnly={task.busy} type={k === 'email' ? 'email' : 'text'} className="input" name={k} />
          </label>
        ))}
        <label>
          FAQ · one topic and answer per line
          <textarea className="input" required readOnly={task.busy} name="notes" placeholder="Hours | Monday through Friday, 9 to 5" />
        </label>
        <p>
          The HTML card includes your portrait, email, FAQ and any generated video. Questions match prepared topics locally.
          Without clips, visitors can read answers or listen using their browser’s speech service where supported.
        </p>
        {ready ? <label><input type="checkbox" checked={video} disabled={task.busy} onChange={e=>animate(e.target.checked)} /> Include generated videos with {speech.manifest.name} and {face.manifest.name}</label> :
          <p>For optional videos, set up <a href="#/settings?stage=voice">a voice source</a> and <a href="#/settings?stage=talking-photo">a portrait source</a> first.</p>}
        {video && <><p>Renders one greeting and one video per answer. Review the total first. Saved projects and exports stay here. Your sources may charge for submitted jobs.</p>
          <Button type="button" disabled={task.busy} onClick={()=>choose(true)}>{matching ? chosen?.name : 'Pick a voice from your current source'}</Button></>}
        <label>
          <input type="checkbox" required disabled={task.busy} /> I have permission to share this information.
        </label>
        <Button variant="primary" type="submit" disabled={task.busy || !canShare || (video && (!ready || !matching))}>
          {video?'Review generation':'Build card'}
        </Button>
        {task.busy && <><span role="status">{status}</span><Button type="button" onClick={task.cancel}>Stop</Button></>}
        {task.error ? <Notice tone="danger">{task.error}</Notice> : null}
        {task.warning && <Notice tone="warn">{task.warning}</Notice>}
        {url ? (
          <>
            <iframe title="Card preview" style={{ width: '100%', height: 400 }} sandbox="allow-scripts allow-forms" src={url} />
            <a download="business-card.html" className="btn" href={url}>
              Download card
            </a>
          </>
        ) : null}
      </form>
    </Modal>
    {choosing && <VoiceDialog open value={matching ? chosen ?? null : null} onClose={()=>choose(false)} onPick={v=>{set(undefined);assign(v);choose(false);}}/>}</>
  );
}

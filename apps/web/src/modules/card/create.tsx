import { useState } from 'react';
import { Modal, Button, Notice } from '@openheygen/ui-theme';
import { useApp, useCollection } from '../../services.tsx';
import { hasConsent } from '@openheygen/studio-core';
import { useTask } from '../../pages/common/use-task.ts';
import { dataUrl } from '../common/html.ts';
import type { VoiceChoice } from '@openheygen/contracts';
import { VoiceDialog } from '../../pages/voices/dialog.tsx';
import { draftProject } from '../../pages/common/projects.ts';
import { runBatch } from '../../pages/batch/queue.ts';
import { cardPage, questions } from './player.ts';
import { useUrl } from '../common/files.tsx';

export function CreateCard({ close }: { close: () => void }) {
  const task = useTask(),
    app = useApp(),
    avatars = useCollection('avatars')?.filter(hasConsent) ?? [];
  const [blob, set] = useState<Blob>(),
    url = useUrl(blob);
  const [video, animate] = useState(false);
  const [voice, assign] = useState<VoiceChoice|null>(null);
  const [choosing, choose] = useState(false);
  const [status, progress] = useState('');
  const create = (form: HTMLFormElement) =>
    task.run(async ({signal}) => {
      set(undefined); progress('');
      const data = new FormData(form);
      const read = (key:string) => String(data.get(key) || '').trim();
      const person = avatars.find(a=>a.id===read('avatar'));
      const photo = person ? await app.store.assets.get(person.photoAssetId) : null;
      if (!person || !photo) throw Error('Choose an avatar with permission to share its portrait.');
      const faq = questions(read('notes'));
      const videos:string[] = [];
      const intro = read('intro');
      if (video) {
        const chosen = voice ?? person.voice;
        if (!chosen) throw Error('Choose a voice for the recordings.');
        const answers = [intro,...faq.map(f=>f.answer)];
        if (answers.length > 11 || answers.some(t=>t.length>750)) throw Error('Video cards support up to 10 topics and 750 characters per response.');
        const projects = answers.map((script,i)=>draftProject({
          title:read('name')+' · '+(faq[i-1]?.topic ?? 'Greeting'),aspect:'1:1',
          avatarId:person.id, voice:chosen, scripts:[script]
        }));
        await runBatch({app,projects,signal,progress});
        const exports = await app.store.exports.list();
        let bytes = 0;
        for (const p of projects) {
          signal.throwIfAborted();
          const clip = exports.find(v=>v.projectId===p.id);
          if (!clip) return;
          const file = await app.store.assets.get(clip.assetId);
          if (!file) throw Error('An exported clip is missing.');
          bytes += file.blob.size;
          if (bytes > 100_000_000) throw Error('Clips exceed the 100 MB card limit. They are saved in Exported Videos.');
          videos.push(await dataUrl(file.blob));
        }
      }
      const img = await dataUrl(photo.blob);
      signal.throwIfAborted();
      set(cardPage({name:read('name'),role:read('role'),email:read('email'),intro,img,faq,videos}));
    });
  return (
    <><Modal title="Create my Personal Avatar" open onClose={close}>
      <form
        className="pg-stack"
        onSubmit={(e) => {
          e.preventDefault();
          void create(e.currentTarget);
        }}
      >
        <label>
          Portrait
          <select required className="input" name="avatar">
            <option value="">Choose avatar</option>
            {avatars.map((a) => (
              <option value={a.id} key={a.id}>
                {a.name}
              </option>
            ))}
          </select>
        </label>
        <a href="#/avatars?new=1">Create an avatar</a>
        {['name', 'role', 'email', 'intro'].map((k) => (
          <label key={k}>
            {k === 'intro' ? 'Welcome message' : k[0]!.toUpperCase() + k.slice(1)}
            <input required type={k === 'email' ? 'email' : 'text'} className="input" name={k} />
          </label>
        ))}
        <label>
          FAQ · one topic and answer per line
          <textarea className="input" required name="notes" placeholder="Hours | Monday through Friday, 9 to 5" />
        </label>
        <p>
          The HTML card includes your portrait, email, FAQ and any generated video. Questions match prepared topics locally.
          Playback uses your browser’s speech service when clips are unavailable.
        </p>
        <label><input type="checkbox" checked={video} disabled={task.busy} onChange={e=>animate(e.target.checked)} /> Include generated avatar videos</label>
        {video && <><p>Renders one greeting and one video per answer. Review the total first. Saved projects and exports stay here. Your sources may charge for submitted jobs.</p>
          <Button type="button" onClick={()=>choose(true)}>{voice?.name ?? 'Choose voice or use avatar default'}</Button></>}
        <label>
          <input type="checkbox" required /> I have permission to share this information.
        </label>
        <Button variant="primary" type="submit" disabled={task.busy}>
          {video?'Review generation':'Build card'}
        </Button>
        {task.busy && <><span role="status">{status}</span><Button type="button" onClick={task.cancel}>Stop</Button></>}
        {task.error ? <Notice tone="danger">{task.error}</Notice> : null}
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
    {choosing && <VoiceDialog open value={voice} onClose={()=>choose(false)} onPick={v=>{assign(v);choose(false);}}/>}</>
  );
}

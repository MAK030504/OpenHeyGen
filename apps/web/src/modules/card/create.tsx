import { lazy, Suspense, useEffect, useRef, useState } from 'react';
import { Modal, Button, Field, Notice } from '@openheygen/ui-theme';
import { permitted } from '@openheygen/studio-core';
import { useApp, useAssetUrl, useCollection } from '../../services.tsx';
import { messageOf, useTask } from '../../pages/common/use-task.ts';
import { DataNote, SetupNotice } from '../../pages/common/sources.tsx';
import { download } from '../../pages/common/format.ts';
import { VoiceDialog } from '../../pages/voices/dialog.tsx';
import { batchRows } from '../../pages/batch/state.ts';
import { EditBar, useEdits } from '../common/edits.tsx';
import { previewCard, type Card } from './player.ts';
import { blank, buildCard, captureOutputs, checkCardPermission, profileForSave, readyCount, savedCard, savedVideos, type Profile } from './assembly.ts';

const CreateAvatar = lazy(() => import('../../pages/avatars/create-avatar.tsx').then(m => ({ default: m.CreateAvatar })));
const Permissions = lazy(() => import('../../pages/avatars/permissions.tsx').then(m => ({ default: m.Permissions })));
const example = {
  name: 'Lina Reed', role: 'Family photographer',
  intro: 'Welcome! I photograph families outdoors. Ask about booking a walk or choosing a location.',
  notes: 'Booking a walk | Tell me your preferred weekend and how many people will join.\nLocations | I work along the river and in the old botanical garden.',
};

type Result = Awaited<ReturnType<typeof buildCard>>;

function Preview({ card }: { card: Card }) {
  const host = useRef<HTMLDivElement>(null);
  useEffect(() => previewCard(host.current!, card), [card]);
  return <div className="bc-preview" role="region" aria-label="Card preview" ref={host}/>;
}

export function CreateCard({ close }: { close: () => void }) {
  const app = useApp();
  const task = useTask();
  const [saved, markSaved] = useState(() => savedCard.get());
  const edits = useEdits<Profile>(saved ?? blank);
  const { value } = edits;
  const [dialog, show] = useState<'voice' | 'portrait' | 'permissions'>();
  const [status, progress] = useState('');
  const [approved, approve] = useState(false);
  const [result, preview] = useState<Result>();
  const people = useCollection('avatars') ?? [];
  const exports = useCollection('exports') ?? [];
  const person = people.find(a => a.id === value.avatar);
  const shareable = person && permitted(person, 'share');
  const portrait = useAssetUrl(shareable ? person?.photoAssetId : null);
  const rows = batchRows.use();
  const videos = savedVideos.use();
  const pending = rows.some(row => row.status !== 'done' && videos?.clips.some(c => c.project === row.id));
  const chosen = value.voice ?? person?.voice;
  const generated = value.mode !== 'speech';
  const count = 1 + (value.mode === 'answers' ? value.notes.split('\n').filter(s => s.trim()).length : 0);
  const matched = readyCount(value, person, videos, exports);
  const needsGeneration = generated && matched !== count;
  const activeVoice = app.bound('voice');
  const voiceMismatch = !!chosen && chosen.providerId !== activeVoice?.adapter.manifest.id;
  const face = app.bound('talking-photo');
  const disabled = task.busy || !shareable || (needsGeneration && (!face || !activeVoice || !chosen || voiceMismatch));
  const changed = value !== (saved ?? blank);

  useEffect(() => {
    try { captureOutputs(rows); } catch (e) { app.toast(messageOf(e)); }
  }, [rows, app.toast]);

  const invalidate = () => {
    preview(undefined);
    approve(false);
    progress('');
    task.cancel();
  };
  const patch = (fields: Partial<Profile>) => {
    invalidate();
    edits.patch(fields);
  };
  const save = () => {
    try {
      if (JSON.stringify(savedCard.get()) !== JSON.stringify(saved && profileForSave(saved)) &&
          !confirm('Another tab changed the saved card. Replace it with the details shown here?')) return false;
      savedCard.set(profileForSave(value));
      markSaved(value);
      return true;
    } catch (error) {
      task.fail(messageOf(error));
      return false;
    }
  };
  const leave = () => {
    if (!changed || save() || confirm('Close without saving your changes?')) close();
  };
  const clear = (all: boolean) => {
    const what = all ? 'Delete the saved profile and its card recording links?' : 'Forget the links to these recordings? New recordings may cost money.';
    if (!confirm(what + ' Projects, exported videos and queued requests will stay in this browser.')) return;
    try {
      invalidate();
      savedVideos.set(null);
      if (all) {
        savedCard.set(null);
        markSaved(null);
        edits.reset(blank);
      }
    } catch (error) { task.fail(messageOf(error)); }
  };
  const build = () => {
    if (!approved || disabled || !save()) return;
    preview(undefined);
    void task.run(async ({ signal }) => {
      const card = await buildCard({ app, signal, progress }, value, person);
      signal.throwIfAborted();
      preview(card);
    });
  };
  const deliver = (card: Result, share: boolean) => task.run(async ({ signal }) => {
    progress('Checking sharing permission');
    await checkCardPermission(app, card.person, card.chosen);
    signal.throwIfAborted();
    if (!share) return download(card.file, card.file.name);
    try {
      await navigator.share({ files: [card.file], title: value.name });
    } catch (error) {
      if (!(error instanceof Error && error.name === 'AbortError')) throw Error('Sharing failed. Download the card and send the file instead.');
    }
  });

  return <>
    <Modal title="Build my profile card" open onClose={leave} width={620}>
      <form className="pg-stack bc-form" onSubmit={e => { e.preventDefault(); build(); }}
        onClickCapture={e => {
          if (e.target instanceof Element && e.target.closest('a[href]') && changed && !save()) e.preventDefault();
        }}>
        <p>Choose a portrait and write the greeting and answers visitors will hear.</p>
        <div className="pg-row">
          <Button disabled={task.busy} onClick={() => patch(example)}>Use photographer example</Button>
          <Button disabled={task.busy || !changed} onClick={() => { if (save()) app.toast('Card draft saved in this browser.'); }}>Save draft</Button>
          {saved && <Button disabled={task.busy} onClick={() => clear(true)}>Delete draft</Button>}
        </div>
        <small className="muted">One draft stays in this browser. Closing the builder saves your changes.</small>
        <EditBar edits={edits} disabled={task.busy} onChange={invalidate}/>
        <fieldset className="pg-stack" disabled={task.busy}>
          <div className="bc-portrait">
            {portrait && <img src={portrait} alt="Selected portrait"/>}
            <Field label="Portrait">
              <select required className="input" name="avatar" value={value.avatar}
                onChange={e => patch({ avatar: e.target.value, voice: null })}>
                <option value="">Choose avatar</option>
                {people.map(a => <option value={a.id} key={a.id}>{a.name}{!permitted(a, 'share') && ' · review permission'}</option>)}
              </select>
            </Field>
          </div>
          <div className="pg-row">
            <Button onClick={() => show('portrait')}>Add a portrait</Button>
            <Button onClick={() => { invalidate(); show('permissions'); }}>Review permissions</Button>
          </div>
          {value.avatar && !shareable && <Notice tone="warn">Choose another portrait or review its permission to share files and videos.</Notice>}
          <Field label="Name"><input className="input" name="name" required maxLength={100} value={value.name} onChange={e => patch({ name: e.target.value })}/></Field>
          <Field label="Role"><input className="input" name="role" required maxLength={150} value={value.role} onChange={e => patch({ role: e.target.value })}/></Field>
          <Field label="Card colour">
            <select className="input" value={value.theme} onChange={e => patch({ theme: e.target.value as Profile['theme'] })}>
              <option value="midnight">Midnight</option><option value="lagoon">Lagoon</option><option value="berry">Berry</option>
            </select>
          </Field>
          <Field label="Welcome message"><textarea className="input" name="intro" required rows={3} maxLength={2000} value={value.intro} onChange={e => patch({ intro: e.target.value })}/></Field>
          <Field label="One topic and answer per line" help="Separate each topic from its answer with |. Visitors can tap a topic or type a question.">
            <textarea className="input" name="notes" rows={5} maxLength={30000} required placeholder="Hours | Monday through Friday, 9 to 5" value={value.notes} onChange={e => patch({ notes: e.target.value })}/>
          </Field>
          <label className="pg-choice"><input type="checkbox" checked={value.messages} onChange={e => patch({ messages: e.target.checked })}/>Include my email and let visitors leave messages</label>
          {value.messages && <Field label="Email" help="Anyone with the card can see this address. Visitors give permission and send a draft from their own email app to this inbox.">
            <input className="input" name="email" type="email" required maxLength={254} value={value.email} onChange={e => patch({ email: e.target.value })}/>
          </Field>}
          <Field label="Playback">
            <select className="input" value={value.mode} onChange={e => patch({ mode: e.target.value as Profile['mode'] })}>
              <option value="speech">Use the visitor’s device voice</option>
              <option value="greeting">Generate a video greeting</option>
              <option value="answers">Generate a video greeting and video answers</option>
            </select>
          </Field>
          <small className="muted">Answers without a video use a local voice when available. Visitors can always read the text.</small>
          {generated && <>
            <p>{count === 1 ? 'One video greeting.' : 'One greeting and ' + (count - 1) + ' video ' + (count === 2 ? 'answer.' : 'answers.')} Up to 10 video answers and 750 characters per recording. Keep the clips under 100 MB in total.</p>
            <div className="pg-row">
              <Button onClick={() => show('voice')}>{chosen?.name ?? 'Pick a voice'}</Button>
              {value.voice && person?.voice && <Button onClick={() => patch({ voice: null })}>Use portrait voice</Button>}
            </div>
            {matched > 0 && <small>Found saved recording links for {matched} of {count}. The builder checks each file before reuse.</small>}
            <SetupNotice stage="voice" purpose={needsGeneration ? 'Video narration' : 'Replacing missing recordings'}/>
            <SetupNotice stage="talking-photo" purpose={needsGeneration ? 'Video generation' : 'Replacing missing videos'}/>
            {activeVoice && voiceMismatch && <Notice tone="warn">To generate new clips, pick a voice from {activeVoice.adapter.manifest.name} or <a href="#/settings?stage=voice">change your voice source</a>.</Notice>}
            {needsGeneration && <>
              {face?.adapter.manifest.id === 'still-photo' && <Notice tone="hint">Your portrait will stay still while the voice plays. <a href="#/settings?stage=talking-photo">Choose animation</a> for moving lips.</Notice>}
              <DataNote stage="voice"/><DataNote stage="talking-photo"/>
              <p>Review the total before generating. A provider may charge for requests already sent if you stop.</p>
            </>}
            {videos && <Button onClick={() => clear(false)}>Forget recording links</Button>}
            <p>{pending ? 'Your batch has unfinished recordings. Resume with the same script and voice, or manage the queue in ' : 'Review queued recordings in '}
              <a href="#/batch">Batch Mode</a>. Finished clips stay in <a href="#/videos">Exported Videos</a>.</p>
          </>}
          <label className="pg-choice"><input type="checkbox" required checked={approved} onChange={e => { approve(e.target.checked); preview(undefined); }}/>I have permission to share these details, this portrait and any recordings.</label>
          <Button variant="primary" type="submit" disabled={disabled}>
            {needsGeneration ? pending ? 'Review and resume' : 'Review generation' : matched ? 'Assemble saved videos' : 'Build card'}
          </Button>
        </fieldset>
        {task.busy && <div className="pg-row"><span role="status">{status}</span>
          <Button onClick={() => { task.cancel(); app.toast('Stopped. Saved recordings can be reused.'); }}>Stop</Button></div>}
        {task.error && <Notice tone="danger">{task.error}</Notice>}
        {task.warning && <Notice tone="warn">{task.warning}</Notice>}
      </form>
      {result && approved && shareable && <div className="pg-stack bc-form">
          <h3>Card preview</h3>
          <Preview card={result.card}/>
          <div className="pg-row">
            <Button variant="primary" disabled={task.busy} onClick={() => void deliver(result, false)}>Download card</Button>
            {typeof navigator.share === 'function' && navigator.canShare?.({ files: [result.file] }) &&
              <Button disabled={task.busy} onClick={() => void deliver(result, true)}>Share file</Button>}
          </div>
          <p>Send the downloaded file. Recipients can open it in a browser and save your contact. Shared copies cannot be recalled.</p>
          <details><summary>Share a link from your website</summary>
            <p>Upload the HTML file to your website and open its public address. Copy the address or use Share card on supported devices. This builder does not publish the card.</p>
          </details>
      </div>}
    </Modal>
    {dialog === 'voice' && <VoiceDialog open value={chosen ?? null} onClose={() => show(undefined)} onPick={v => { patch({ voice: v }); show(undefined); }}/>}
    <Suspense fallback={<span role="status">Opening portrait tools…</span>}>
      {dialog === 'portrait' && <Modal open title="Add a portrait" width={1012} bare onClose={() => show(undefined)}>
        <CreateAvatar onSaved={a => { patch({ avatar: a.id, voice: null }); show(undefined); }}/>
      </Modal>}
      {dialog === 'permissions' && <Permissions close={() => show(undefined)}/>}
    </Suspense>
  </>;
}

import { useState } from 'react';
import type { Aspect } from '@openheygen/contracts';
import { checkPermission, hasConsent } from '@openheygen/studio-core';
import { Button, Notice } from '@openheygen/ui-theme';
import { ArrowRight } from 'lucide-react';
import { useApp, useCollection } from '../../services.tsx';
import { PublicAvatars } from '../avatars/public.tsx';
import { Photo } from '../avatars/confirm.tsx';
import { illustration } from '../avatars/illustration.ts';
import { draftProject, openNew } from '../common/projects.ts';
import { parseScript } from '../common/script-text.ts';
import { useTask } from '../common/use-task.ts';
import './portrait-tools.css';

const welcome = 'Welcome to the workshop! Before we get started, take a moment to introduce yourself.';

export function PortraitGallery() {
  const { store } = useApp();
  const avatars = useCollection('avatars');
  const [script, write] = useState(welcome);
  const [aspect, resize] = useState<Aspect>('16:9');
  const [selected, choose] = useState('');
  const [list, showList] = useState(false);
  const task = useTask();
  const person = avatars?.find(a => a.id === selected);
  function start() {
    void task.run(async ({signal}) => {
      const current = await store.avatars.get(selected);
      if (!current || current.photoAssetId !== person?.photoAssetId || !hasConsent(current))
        throw Error('Review permission for this presenter or choose another one.');
      if (!(await store.assets.get(current.photoAssetId)))
        throw Error('The photo is missing. Add it again in My avatars.');
      await checkPermission(store, current);
      const scripts = parseScript(script);
      if (scripts.length > 1000) throw Error('Use up to 1,000 scenes.');
      const project = draftProject({
        avatarId: current.id, voice: current.voice, title: 'Video with ' + current.name, aspect, scripts,
      });
      if (illustration(current)) {
        for (const scene of project.scenes) scene.layout.speechMotion = 'lively';
      }
      signal.throwIfAborted();
      await openNew(store, project);
    });
  }
  return (
    <section className="hp-directory pt-gallery">
      <h1>Choose a presenter</h1>
      <p>Pick a photo presenter, an illustration or a portrait you have permission to use, then take your script into Studio.</p>
      <div className="pt-setup ht-card">
        <div>
          <label>Presenter
            <select value={selected} onChange={e => choose(e.target.value)} disabled={task.busy}>
              <option value="">Pick a presenter below or choose a saved one</option>
              {avatars?.map(a => <option key={a.id} value={a.id}>{a.name}{!hasConsent(a) && ' · Needs permission'}</option>)}
            </select>
          </label>
          {person && <div className="pt-person">
            <Photo avatar={person}/>
            <span>{person.name}<br/><small>{person.voice?.name || 'Choose a voice or recording in Studio'}</small></span>
          </div>}
          <div className="ht-actions">
            <a href="#/avatars?new=video">Use a portrait</a>
            <a href="#/avatars?new=camera">Use webcam</a>
            <a href="#/avatars?new=frame">Use a video frame</a>
            <a href="#/avatars">My avatars</a>
          </div>
        </div>
        <div>
          <label>Script
            <textarea rows={3} maxLength={20000} value={script} onChange={e => write(e.target.value)} />
          </label>
          <small>Leave a blank line to start another scene.</small>
          <div className="ht-actions">
            <select aria-label="Video shape" value={aspect} onChange={e => resize(e.target.value as Aspect)}>
              <option value="16:9">Wide</option><option value="9:16">Tall</option><option value="1:1">Square</option>
            </select>
            <button className="hg-btn-cyan" disabled={task.busy || !person || !hasConsent(person)} onClick={start}>
              Open in Studio <ArrowRight size={16}/>
            </button>
          </div>
        </div>
        {person && !hasConsent(person) && <a href="#/platform/permissions">Review portrait permission</a>}
        {task.error && <Notice tone="danger">{task.error}</Notice>}
        <small>Animating a photo needs a <a href="#/settings?stage=talking-photo">speech animation model</a>. Illustrations can move to the sound of a recording in this browser.</small>
      </div>
      <div className="cw cw-wide hp-people">
        <div className="ht-actions">
          <h2>Presenters</h2>
          <Button aria-pressed={!list} onClick={() => showList(false)}>Grid</Button>
          <Button aria-pressed={list} onClick={() => showList(true)}>List</Button>
        </div>
        <PublicAvatars list={list} used={selected ? [selected] : []} onPick={id => {
          choose(id);
          document.querySelector<HTMLElement>('.pt-setup')?.scrollIntoView({ block: 'nearest' });
        }}/>
      </div>
    </section>
  );
}
export { FaceSwapTool, LipSyncTool } from './portrait-video.tsx';

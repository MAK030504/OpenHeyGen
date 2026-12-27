/** Shows what a batch will make, with which sources and for how much. Nothing is sent before the button is pressed. */
import type { Project, VoiceChoice } from '@openheygen/contracts';
import { canExport, EXPORT_TAB_HINT } from '@openheygen/studio-core';
import { Button, Modal, Notice, ProgressBar } from '@openheygen/ui-theme';
import { useEffect, useRef, useState } from 'react';
import { describeCost, totalCost, type ScenePlan } from '../../editor/generate.ts';
import { useApp } from '../../services.tsx';
import { SetupNotice, useVoices, voiceChoice } from '../common/sources.tsx';
import { messageOf } from '../common/use-task.ts';
import { planVideo, runBatch, saveQueue, unfinished, type VideoStatus } from './run.ts';

interface Props { /** Makes or finds the projects, without saving new ones. */ prepare(): Promise<Project[]>; onClose(): void }

export function GenerateBatch(props: Props) {
  // A run in progress can only be left through Stop, so a stray click does not end paid work.
  const running = useRef(false);
  return <Modal title="Generate videos" open onClose={() => { if (!running.current) props.onClose(); }} width={600}><Content {...props} running={running} /></Modal>;
}

function Content({ prepare, onClose, running }: Props & { running: { current: boolean } }) {
  const app = useApp(); const { store, settings } = app; const { voices, error: voiceError } = useVoices();
  const voiceSource = app.bound('voice'); const face = app.bound('talking-photo'); const { resolution } = settings;
  const [voiceId, setVoiceId] = useState(''); const [projects, setProjects] = useState<Project[]>(); const [plans, setPlans] = useState<ScenePlan[]>();
  const [error, setError] = useState(''); const [rows, setRows] = useState<ReadonlyMap<string, VideoStatus>>(new Map()); const [busy, setBusy] = useState(false);
  const job = useRef<AbortController | null>(null);
  useEffect(() => () => job.current?.abort(), []);
  useEffect(() => { prepare().then(setProjects, (e: unknown) => setError(messageOf(e))); }, []);
  useEffect(() => {
    if (!busy) return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    addEventListener('beforeunload', warn); return () => removeEventListener('beforeunload', warn);
  }, [busy]);
  const chosen = voices?.find((v) => v.id === voiceId) ?? voices?.[0];
  const voice: VoiceChoice | null = voiceSource && chosen ? voiceChoice(voiceSource.adapter.manifest.id, chosen) : null;
  const voiced = projects?.map((p) => ({ ...p, scenes: p.scenes.map((s) => (s.audioAssetId || !voice ? s : { ...s, voice: s.voice?.providerId === voice.providerId ? s.voice : voice })) }));
  const ready = Boolean(voiced && voice && face);
  useEffect(() => {
    if (!voiced || !face) return;
    let live = true;
    Promise.all(voiced.map((p) => planVideo(store, p, { voice: voiceSource, face, resolution }))).then((all) => { if (live) setPlans(all.flat()); }, (e: unknown) => { if (live) setError(messageOf(e)); });
    return () => { live = false; };
    // The sources are new objects on every render. These say when they change.
  }, [projects, voice?.voiceId, voiceSource?.adapter, face?.adapter, resolution]);

  const start = async () => {
    if (!voiced || !face || busy) return;
    const { signal } = job.current = new AbortController(); running.current = true; setBusy(true); setError('');
    try {
      for (const p of voiced) await store.projects.put(p);
      setProjects(voiced); saveQueue(voiced.map((p) => p.id));
      await runBatch({ store, projects: voiced, voice: voiceSource, face, resolution, signal, onStatus: (id, status) => setRows((r) => new Map(r).set(id, status)) });
      if (!(await unfinished(store, voiced.map((p) => p.id))).length) saveQueue([]);
    } catch (e) { setError(messageOf(e)); } finally { running.current = false; setBusy(false); }
  };

  const needed = plans?.filter((p) => p.state === 'needed') ?? [];
  const used = [...new Set([voiceSource, face].flatMap((p) => (p ? [p.adapter.manifest] : [])))];
  const done = [...rows.values()].filter((r) => r.kind === 'done').length;
  return <div className="bt-run">
    {canExport() ? null : <Notice tone="warn">This browser cannot record video, so no video can be made here. Use a current version of Chrome, Edge, Firefox or Safari.</Notice>}
    <SetupNotice stage="voice" purpose="Making a video">Then open this window again.</SetupNotice>
    <SetupNotice stage="talking-photo" purpose="Showing the avatar">Then open this window again.</SetupNotice>
    {voiceError ? <Notice tone="danger">{voiceError}</Notice> : null}
    {voices?.length && !rows.size ? <label className="bt-voice"><b>Voice for every video</b><select className="input" value={chosen?.id ?? ''} onChange={(e) => setVoiceId(e.target.value)}>{voices.map((v) => <option key={v.id} value={v.id}>{v.name}</option>)}</select></label> : null}
    <ul className="bt-rows">{voiced?.map((p) => { const row = rows.get(p.id); return <li key={p.id}><b>{p.title}</b>
      <span role="status">{!row ? `${p.scenes.length} ${p.scenes.length === 1 ? 'scene' : 'scenes'}` : row.kind === 'running' ? row.step : row.kind === 'failed' ? row.message : { waiting: 'Waiting', done: 'Ready', stopped: 'Not made' }[row.kind]}</span>
      {row?.kind === 'running' ? <ProgressBar value={row.fraction} label={`${p.title} progress`} /> : null}</li>; })}</ul>
    {ready && plans && !rows.size ? <><p className="small muted">{used.map((m) => `${m.name}: ${m.dataSent}`).join(' ')}</p>
      <p><b>Estimated cost: {describeCost(totalCost(needed.map((p) => p.estimate)), needed.length)}</b></p></> : null}
    {!rows.size || busy ? <p className="small muted">Videos are recorded one by one in real time. Stay on this page. {EXPORT_TAB_HINT}</p> : null}
    {error ? <Notice tone="danger">{error}</Notice> : null}
    {done && !busy ? <p>{done} of {rows.size} ready. <a href="#/videos">Open exported videos</a></p> : null}
    <div className="bt-foot">{busy ? <Button onClick={() => job.current?.abort()}>Stop</Button> : <><Button onClick={onClose}>Close</Button>
      <Button variant="primary" disabled={!ready || !plans || !canExport() || (rows.size > 0 && done === rows.size)} onClick={() => void start()}>{rows.size ? 'Try the rest again' : `Start ${voiced?.length ?? 0} ${voiced?.length === 1 ? 'video' : 'videos'}`}</Button></>}</div>
  </div>;
}

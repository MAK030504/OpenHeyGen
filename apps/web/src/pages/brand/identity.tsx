import type { BrandKit, BrandMotion, Animation, FontRole, BrandFont } from '@openheygen/contracts';
import { prepareBrand, registerFont, brandFont, drawFrame, sceneDuration } from '@openheygen/studio-core';
import { Button, Notice } from '@openheygen/ui-theme';
import { useEffect, useState, useRef } from 'react';
import { useApp } from '../../services.tsx';
import { useTask } from '../common/use-task.ts';
import { draftProject, openNew } from '../common/projects.ts';
import { layers } from './presets.ts';
import { loadFrameImages } from '@openheygen/studio-core';

type Props = { kit: BrandKit; save: (patch: Partial<BrandKit>) => Promise<void> };
const options = ['Arial', 'Georgia', 'Verdana', 'Courier New', 'Times New Roman', 'Trebuchet MS', 'Helvetica', 'system-ui'];
export function Fonts({ kit, save }: Props) {
  const task = useTask(),
    [, refresh] = useState(0);
  useEffect(() => {
    void prepareBrand(kit)
      .then(() => refresh((x) => x + 1))
      .catch((e) => task.fail(e.message));
  }, [kit]);
  const update = (role: FontRole, font?: BrandFont) =>
    task.run(async () => {
      if (font) await registerFont(font);
      await save({ fonts: { ...kit.fonts, [role]: font } });
    });
  return (
    <>
      <h2>Fonts</h2>
      {(['Body', 'Label', 'Title'] as const).map((role) => {
        const value = kit.fonts?.[role];
        return (
          <div key={role} className="by-font" style={{ gap: 6, flexWrap: 'wrap', height: 'auto', paddingBlock: 6 }}>
            <b style={{ fontFamily: brandFont(kit.id, role, 'inherit') }}>{role}</b>
            <select
              style={{ maxWidth: '50%', height: 32 }}
              disabled={task.busy}
              value={value?.file ? 'file' : (value?.name ?? '')}
              aria-label={`Font for ${role.toLowerCase()} text`}
              onChange={(e) => void update(role, e.target.value ? { id: crypto.randomUUID(), name: e.target.value } : undefined)}
            >
              <option value="">Albert Sans</option>
              {options.map((s) => (
                <option style={{ fontFamily: s }} key={s}>
                  {s}
                </option>
              ))}
              {value?.file ? <option value="file">{value.name}</option> : null}
            </select>
            <label className="btn pg-file">
              Upload
              <input
                type="file"
                aria-label={`Upload ${role} font`}
                className="sr-only"
                accept=".woff,.woff2,.ttf,.otf"
                disabled={task.busy}
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  e.target.value = '';
                  if (!file) return;
                  if (file.size > 8 * 1024 ** 2 || !/\.(woff2?|ttf|otf)$/i.test(file.name))
                    return task.fail('Choose a WOFF2, WOFF, TTF or OTF font up to 8 MB.');
                  void update(role, { id: crypto.randomUUID(), name: file.name, file });
                }}
              />
            </label>
          </div>
        );
      })}
      <p className="small muted">
        Title applies to large and bold text. Label applies to captions and small text. Use fonts you have permission to embed in
        videos.
      </p>
      {task.error ? <Notice tone="danger">{task.error}</Notice> : null}
    </>
  );
}
export function Motion({ kit, save }: Props) {
  const { store } = useApp(),
    task = useTask(),
    canvas = useRef<HTMLCanvasElement>(null);
  const [draft, set] = useState<BrandMotion>(() => ({
    id: crypto.randomUUID(),
    title: kit.name,
    subtitle: '',
    kind: 'Opening',
    enter: 'rise',
    exit: 'fade',
    ms: 450,
  }));
  const motions = kit.motions ?? [];
  function project(p: BrandMotion) {
    const project = draftProject({ title: p.title });
    project.brandKitId = kit.id;
    project.scenes[0]!.elements = layers(kit, p);
    return project;
  }
  useEffect(() => {
    let live = true,
      frame = 0;
    const sample = project(draft);
    const duration = sceneDuration(sample.scenes[0]!);
    void Promise.all([prepareBrand(kit), loadFrameImages(sample, store)])
      .then(([, res]) => {
        const g = canvas.current?.getContext('2d');
        if (!g || !live) return;
        const start = performance.now();
        const paint = () => {
          if (!live) return;
          drawFrame(g, sample, 0, ((performance.now() - start) / 1000) % duration, res.images);
          frame = requestAnimationFrame(paint);
        };
        if (matchMedia('(prefers-reduced-motion: reduce)').matches)
          drawFrame(g, sample, 0, duration * (draft.kind === 'Ending' ? 0.76 : 0.24), res.images);
        else paint();
      })
      .catch((e) => task.fail(e.message));
    return () => {
      live = false;
      cancelAnimationFrame(frame);
    };
  }, [draft, kit, store]);
  const animations: Animation[] = ['none', 'rise', 'slide', 'grow', 'fade'];
  return (
    <section className="by-body">
      <div className="pg-stack">
        <h2>Brand motion</h2>
        <label>
          Placement
          <select
            className="input"
            value={draft.kind}
            onChange={(e) => set({ ...draft, kind: e.target.value as BrandMotion['kind'] })}
          >
            {['Opening', 'Lower third', 'Ending'].map((x) => (
              <option key={x}>{x}</option>
            ))}
          </select>
        </label>
        {(['title', 'subtitle'] as const).map((k) => (
          <label key={k}>
            {k === 'title' ? 'Title' : 'Subtitle'}
            <input className="input" maxLength={140} value={draft[k]} onChange={(e) => set({ ...draft, [k]: e.target.value })} />
          </label>
        ))}
        {(['enter', 'exit'] as const).map((k) => (
          <label key={k}>
            {k === 'enter' ? 'Entrance' : 'Exit'}
            <select className="input" value={draft[k]} onChange={(e) => set({ ...draft, [k]: e.target.value as Animation })}>
              {animations.map((a) => (
                <option key={a}>{a}</option>
              ))}
            </select>
          </label>
        ))}
        <label>
          Transition · {draft.ms} ms
          <input
            type="range"
            min={100}
            max={1200}
            step={50}
            value={draft.ms}
            onChange={(e) => set({ ...draft, ms: Number(e.target.value) })}
          />
        </label>
        <Button
          variant="primary"
          disabled={!draft.title.trim() || task.busy}
          onClick={() => void task.run(() => save({ motions: [...motions.filter((x) => x.id !== draft.id), draft] }))}
        >
          {motions.some((x) => x.id === draft.id) ? 'Update preset' : 'Save preset'}
        </Button>
        <Button onClick={() => set({ ...draft, id: crypto.randomUUID() })}>New from current</Button>
        {task.error ? <Notice tone="danger">{task.error}</Notice> : null}
      </div>
      <div className="pg-stack">
        <canvas style={{ width: '100%', borderRadius: 16 }} ref={canvas} width={640} height={360} />
        <h2>Saved presets</h2>
        <p className="small muted">In Studio, choose Brand and select a preset to add its editable layers to a scene.</p>
        {motions.map((m) => (
          <div key={m.id} className="pg-row">
            <Button onClick={() => set(m)}>
              {m.kind} · {m.title}
            </Button>
            <Button onClick={() => void task.run(() => openNew(store, project(m)))}>Use in new video</Button>
            <Button variant="quiet" onClick={() => void task.run(() => save({ motions: motions.filter((x) => x.id !== m.id) }))}>
              Remove
            </Button>
          </div>
        ))}
      </div>
    </section>
  );
}

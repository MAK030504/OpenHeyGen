import type { Aspect, Asset } from '@openheygen/contracts';
import { Button, Notice, Segmented } from '@openheygen/ui-theme';
import { useState } from 'react';
import { useApp, useAssetUrl } from '../../services.tsx';
import { download, fileName, money } from '../common/format.ts';
import { draftProject, openNew } from '../common/projects.ts';
import { DataNote } from '../common/sources.tsx';
import { progressText, useTask } from '../common/use-task.ts';

const shapes = (['16:9', '9:16', '1:1'] as const).map((value) => ({ value, label: value }));

/** Stays mounted during tab changes so an accepted generation can still finish. */
export function ImageCard({ id, text, onText }: { id: string; text: string; onText: (t: string) => void }) {
  const app = useApp(); const source = app.bound('image'); const task = useTask();
  const [aspect, setAspect] = useState<Aspect>('16:9');
  const [made, setMade] = useState<{ asset: Asset; aspect: Aspect }>();
  const url = useAssetUrl(made?.asset.id);
  if (!source?.adapter.image) return null;
  const stage = source.adapter.image;
  const make = () => task.run(async (ctx) => {
    const prompt = text.trim();
    const { image } = await stage.create({ prompt, aspect }, { credentials: source.credentials, ...ctx });
    const asset = await app.store.addAsset({ kind: 'image', name: prompt.slice(0, 60), blob: image });
    setMade({ asset, aspect });
  });
  const usePicture = () => task.run(async () => {
    if (!made) return;
    const project = draftProject({ aspect: made.aspect, title: made.asset.name });
    project.scenes[0]!.background = { kind: 'image', assetId: made.asset.id };
    await openNew(app.store, project);
  });
  return <div className="cr-image">
    <div className="cr-card">
      <label htmlFor={id}>Describe your image</label>
      <textarea id={id} maxLength={2000} value={text} onChange={(e) => onText(e.target.value)} placeholder="A quiet desk by a tall window, soft morning light, one green plant" />
      <DataNote stage="image" />
      <p className="small muted">{money(stage.estimate())}</p>
      <div className="cr-foot">
        <Segmented label={source.adapter.imageRunner?.keyVariable ? 'Video shape' : 'Image shape'} value={aspect} options={shapes} onChange={setAspect} />
        {task.busy ? <><span role="status">{progressText(task.progress, 'Working')}</span><Button onClick={task.cancel}>Stop waiting</Button></>
          : <button type="button" className="cr-go" disabled={!text.trim()} onClick={() => void make()}>Generate</button>}
      </div>
    </div>
    {task.error ? <Notice tone="danger">{task.error}</Notice> : null}
    {task.warning ? <Notice tone="warn">{task.warning}</Notice> : null}
    {made && url ? <figure><img src={url} alt={made.asset.name} /><figcaption>Saved in Media
      <Button disabled={task.busy} onClick={() => void usePicture()}>Use as background in a new video</Button>
      <Button onClick={() => download(made.asset.blob, fileName(made.asset.name, made.asset.blob.type.split('/')[1] || 'png'))}>Download image</Button>
    </figcaption></figure> : null}
  </div>;
}

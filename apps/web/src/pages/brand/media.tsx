import type { BrandKit } from '@openheygen/contracts';
import { Notice } from '@openheygen/ui-theme';
import { Plus } from 'lucide-react';
import { useApp, useAssetUrl, useCollection } from '../../services.tsx';
import { PICTURE_TYPES, cleanPicture } from '../common/photo.ts';
import { removeUnusedAssets } from '../common/projects.ts';
import { changeKit } from './kits.ts';
import { LogoImage } from './logo-image.tsx';
import { useTask } from '../common/use-task.ts';

function Thumb({ id, video, logo }: { id: string; video: boolean; logo: boolean }) {
  const url = useAssetUrl(id);
  return url ? video ? <video src={url} controls style={{ maxWidth: '100%', maxHeight: '100%' }} /> : logo ? <LogoImage src={url} alt="" /> : <img src={url} alt="" /> : null;
}
export function BrandMedia({ kit, logos = false }: { kit: BrandKit; logos?: boolean }) {
  const { store } = useApp(),
    task = useTask(),
    assets = useCollection('assets') ?? [];
  const field = logos ? 'logoAssetIds' : 'assetIds';
  const ids = kit[field] ?? [];
  const update = (change: (current: BrandKit) => Partial<BrandKit>) => changeKit(store,kit.id,change);
  const upload = (files: File[]) =>
    task.run(async ({ signal }) => {
      const added: string[] = [];
      try {
        if (ids.length + files.length > 1000) throw Error('Split this collection into kits with up to 1,000 files each.');
        for (const file of files) {
          signal.throwIfAborted();
          const video = !logos && ['video/mp4', 'video/webm'].includes(file.type);
          if (video && file.size > 100 * 1024 ** 2) throw Error('Choose a clip under 100 MB.');
          const blob = video ? file : await cleanPicture(file);
          added.push((await store.addAsset({ name: file.name, kind: video ? 'video' : 'image', blob })).id);
        }
        signal.throwIfAborted();
        await update((now) => ({ [field]: [...new Set([...(now[field] ?? []), ...added])] }));
      } catch (error) {
        await removeUnusedAssets(store, added);
        throw error;
      }
    });
  const remove = (id: string) =>
    task.run(async () => {
      if (!confirm('Remove this file from the brand system?')) return;
      await update((now) => ({ [field]: now[field]?.filter((x) => x !== id) }));
      await removeUnusedAssets(store, [id]);
    });
  const primary = (id: string) =>
    task.run(() =>
      update((now) => ({
        logoAssetId: id,
        logoAssetIds: [...(now.logoAssetId ? [now.logoAssetId] : []), ...(now.logoAssetIds ?? []).filter((x) => x !== id)],
      })),
    );
  return (
    <>
      {task.busy && <button type="button" className="btn" onClick={task.cancel}>Stop upload</button>}
      {task.error ? <Notice tone="danger">{task.error}</Notice> : null}
      <ul className="by-tiles">
        <li>
          <div className="by-pic">
            <label className="btn pg-file">
              <Plus size={15} />
              Upload
              <input
                type="file"
                multiple
                className="sr-only"
                accept={PICTURE_TYPES.join(',') + (logos ? '' : ',video/mp4,video/webm')}
                disabled={task.busy}
                onChange={(e) => {
                  void upload([...(e.target.files ?? [])]);
                  e.target.value = '';
                }}
              />
            </label>
          </div>
        </li>
        {logos && kit.logoAssetId ? (
          <li>
            <div className="by-pic">
              <Thumb id={kit.logoAssetId} video={false} logo />
            </div>
            <p>Primary Logo</p>
          </li>
        ) : null}
        {ids.map((id) => {
          const asset = assets.find((x) => x.id === id);
          return (
            <li key={id}>
              <div className="by-pic">
                <Thumb id={id} video={asset?.kind === 'video'} logo={logos} />
              </div>
              <p>{asset?.name}</p>
              <div className="by-under">
                {logos ? (
                  <button className="by-small" disabled={task.busy} onClick={() => void primary(id)}>
                    Set primary
                  </button>
                ) : null}
                <button className="by-small" disabled={task.busy} onClick={() => void remove(id)}>
                  Remove
                </button>
              </div>
            </li>
          );
        })}
      </ul>
    </>
  );
}

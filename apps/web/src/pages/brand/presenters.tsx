import type { BrandKit } from '@openheygen/contracts';
import { hasConsent } from '@openheygen/studio-core';
import { Notice } from '@openheygen/ui-theme';
import { useCollection } from '../../services.tsx';
import { useTask } from '../common/use-task.ts';

export function Presenters({kit,save}: {kit:BrandKit;save:(patch:Partial<BrandKit>)=>Promise<void>}) {
  const avatars = useCollection('avatars');
  const task = useTask();
  return <div className="by-pane pg-stack">
    <h2>Brand presenters</h2>
    <p>Choose presenters for this kit. Studio still checks permission every time you use them.</p>
    {avatars?.map(avatar=>{
      const selected = kit.avatarIds?.includes(avatar.id) ?? false;
      return <label key={avatar.id}><input type="checkbox" checked={selected}
        disabled={task.busy || !selected && !hasConsent(avatar)}
        onChange={e=>{
          const avatarIds = e.target.checked ? [...kit.avatarIds ?? [],avatar.id] : kit.avatarIds?.filter(id=>id!==avatar.id);
          void task.run(()=>save({avatarIds}));
        }}/> {avatar.name}{!hasConsent(avatar) && ' · confirm permission in Avatars'}</label>;
    })}
    <a className="btn" href="#/avatars">Manage avatars</a>
    {task.error && <Notice tone="danger">{task.error}</Notice>}
  </div>;
}

import { lazy, Suspense, useState } from 'react';
import { AudioLines } from 'lucide-react';
import type { Avatar, BrandKit } from '@openheygen/contracts';
import { CAPTION_STYLES } from '@openheygen/studio-core';
import { Button, Modal } from '@openheygen/ui-theme';
import { useApp } from '../../services.tsx';
import { AvatarSelect } from '../common/avatar-select.tsx';
import { DataNote, SetupNotice } from '../common/sources.tsx';
import type { Deck } from './outline.ts';

const VoicePicker = lazy(async () => {
  const [studio] = await Promise.all([import('../../editor/voice.tsx'), import('../../editor/editor.css')]);
  return { default: studio.VoicePicker };
});

export function PresentationOptions({ deck, change, avatar, kits }: {
  deck: Deck; change: (deck: Deck) => void; avatar?: Avatar; kits?: BrandKit[];
}) {
  const app = useApp();
  const [picking, pick] = useState(false);
  const voice = deck.voice === undefined ? avatar?.voice : deck.voice;
  const source = app.bound('voice');
  const patch = (fields: Partial<Deck>) => change({ ...deck, ...fields });
  return <div className="sl-settings">
    <div className="sl-controls">
      <AvatarSelect value={deck.avatarId ?? ''} onChange={avatarId => patch({ avatarId })} />
      {deck.avatarId && <>
        <label>Presenter position
          <select value={deck.presenterLeft ? 'left' : 'right'} onChange={e => patch({ presenterLeft: e.target.value === 'left' })}>
            <option value="left">Left</option><option value="right">Right</option>
          </select>
        </label>
        <Button onClick={() => patch({ avatarId: '' })}>Remove presenter</Button>
      </>}
      {source && <Button onClick={() => pick(true)}><AudioLines size={16} />{voice ? 'Voice · ' + voice.name : 'Choose a voice'}</Button>}
      {voice && <Button onClick={() => patch({ voice: null })}>Remove voice</Button>}
      <label>Captions
        <select value={deck.captionStyle ?? 'plain'} onChange={e => patch({ captionStyle: e.target.value })}>
          <option value="off">Off</option>
          {CAPTION_STYLES.map(style => <option key={style.id} value={style.id}>{style.name}</option>)}
        </select>
      </label>
      {!!kits?.length && <label>Brand
        <select value={deck.brandKitId ?? ''} onChange={e => patch({ brandKitId: e.target.value || undefined })}>
          <option value="">Studio colors</option>
          {kits.map(kit => <option key={kit.id} value={kit.id}>{kit.name}</option>)}
        </select>
      </label>}
    </div>
    {!source && <SetupNotice stage="voice" purpose="Spoken narration" />}
    {voice && source && voice.providerId !== source.adapter.manifest.id &&
      <p role="alert">Choose a voice from your current source to generate narration in Studio.</p>}
    {(voice || deck.slides.some(card => !card.excluded && card.audioAssetId)) && deck.avatarId &&
      <SetupNotice stage="talking-photo" purpose="Animating the presenter" />}
    <Modal open={picking} title="Choose a voice for all narrated slides" onClose={() => pick(false)}>
      <DataNote stage="voice" />
      <Suspense fallback={<p role="status">Opening voices…</p>}>
        <VoicePicker value={voice ?? null} onPick={voice => { patch({ voice }); pick(false); }} />
      </Suspense>
    </Modal>
  </div>;
}

import { Button, Modal } from '@openheygen/ui-theme';
import { ChevronDown } from 'lucide-react';
import { lazy, Suspense, useState } from 'react';
import type { Media } from '../../modules/common/files.tsx';

const LipSyncPanel = lazy(() => import('./lipsync-panel.tsx'));

export function LipSync({ media, dubbed }: { media?: Media; dubbed?: File }) {
  const [open, setOpen] = useState(false);
  return <>
    {dubbed ? <Button onClick={() => setOpen(true)}>Match lips to this dub</Button> :
      <button type="button" className="tr-field" aria-label="Open lip sync engine" onClick={() => setOpen(true)}>
        Lip sync <ChevronDown size={16} />
      </button>}
    <Modal title="Match lips to a new recording" open={open} width={860} onClose={() => setOpen(false)}>
      <Suspense fallback={<p role="status">Opening lip sync…</p>}>
        <LipSyncPanel media={media} dubbed={dubbed} />
      </Suspense>
    </Modal>
  </>;
}

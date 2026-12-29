import type { VoiceChoice } from '@openheygen/contracts';
import { Button, Modal } from '@openheygen/ui-theme';
import { useState } from 'react';
import { useApp } from '../../services.tsx';
import { VoiceBrowser } from './browser.tsx';

/** The big window for choosing a voice. Nothing changes until Next is pressed. */
export function VoiceDialog({ open, value, onPick, onClose }: { open: boolean; value: VoiceChoice | null; onPick: (v: VoiceChoice) => void; onClose: () => void }) {
  return <Modal title="Pick a voice" open={open} onClose={onClose} width={1200} bare><Choose value={value} onPick={onPick} onClose={onClose} /></Modal>;
}
function Choose({ value, onPick, onClose }: { value: VoiceChoice | null; onPick: (v: VoiceChoice) => void; onClose: () => void }) {
  const source = useApp().bound('voice');
  const [marked, setMarked] = useState(value && value.providerId === source?.adapter.manifest.id ? value : null);
  return <div className="vo-dialog"><h2>Pick a voice</h2><div className="vo-scroll"><VoiceBrowser marked={marked} onMark={setMarked} /></div>
    <footer><Button onClick={onClose}>Cancel</Button><Button variant="primary" disabled={!marked || marked.providerId !== source?.adapter.manifest.id} onClick={() => { if (marked) onPick(marked); }}>Next</Button></footer></div>;
}

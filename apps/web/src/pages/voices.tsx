import { useApp } from '../services.tsx';
import { Sheet } from './avatars/sheet.tsx';
import { VoiceBrowser } from './voices/browser.tsx';

export default function Voices() {
  const source = useApp().bound('voice');
  return <Sheet title="Voices" intro={source ? `Listen to ${source.adapter.manifest.name} voices, save favorites or choose a speaker for your avatar.` : 'The voice reads your script. Choose where voices come from first.'}><VoiceBrowser /></Sheet>;
}

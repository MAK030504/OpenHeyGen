import { useApp } from '../services.tsx';
import { localVoiceId } from '../lib/voice/local.ts';
import { Sheet } from './avatars/sheet.tsx';
import { VoiceBrowser } from './voices/browser.tsx';

export default function Voices() {
  const app = useApp();
  const source = app.bound('voice');
  const intro = app.settings.sources.voice === localVoiceId
    ? 'Clone your own voice, listen to saved samples or withdraw a voice from this browser.'
    : source ? `Listen to ${source.adapter.manifest.name} voices, save favorites or choose a speaker for your avatar.`
      : 'Choose a speaker for your script or clone your voice on your computer.';
  return <Sheet title="Voices" intro={intro}><VoiceBrowser /></Sheet>;
}

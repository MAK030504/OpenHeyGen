/** The local English voice accepts its published phoneme vocabulary. Other voices use the written approximation. */
import { tokens } from '../../lib/voice/model.ts';
import type { Entry } from './terms.ts';

export function phonemes(value:string) {
  const sounds = value.trim().replace(/^\/(.*)\/$/,'$1').replace(/[ː.]/g,'')
    .replaceAll('aɪ','I').replaceAll('aʊ','W').replaceAll('eɪ','A').replaceAll('ɔɪ','Y')
    .replace(/(?:o|ə)ʊ/g,'O').replaceAll('dʒ','ʤ').replaceAll('tʃ','ʧ').replaceAll('ɚ','əɹ')
    .replaceAll('ɝ','ɜɹ').replaceAll('g','ɡ').replaceAll('r','ɹ').replaceAll('ɒ','ɑ');
  if (!sounds || sounds.length>80 || !/^[\p{L}ˈˌ]+$/u.test(sounds) || !/[^ˈˌ]/.test(sounds)) return;
  try { tokens(sounds); return sounds; } catch { return; }
}

export function spokenRule(rule:Entry, provider?:string) {
  if (provider === 'browser-voice') {
    if (rule.recording) return '⟦rec'+rule.id.replaceAll('-','')+'⟧';
    const ipa = rule.ipa && phonemes(rule.ipa);
    if (ipa) return '⟦ipa'+ipa+'⟧';
  }
  return rule.text;
}

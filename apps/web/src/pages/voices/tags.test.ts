import { expect, test, vi } from 'vitest';
import { saveCredentials, saveSettings } from '../../settings.ts';
import { speech } from './tags.ts';

test('reads the language and accent the way each source writes them', () => {
  const of = (language?: string) => speech({ id: 'v', name: 'Robin', ...(language ? { language } : {}) });
  expect(of('English (US)')).toEqual({ language: 'English', accent: 'US' });
  expect(of('pt-BR')).toEqual({ language: 'Portuguese', accent: 'Brazil' });
  expect(of('en')).toEqual({ language: 'English' });
  expect(of('32 languages')).toEqual({ language: '32 languages' });
  expect(of()).toEqual({});
});

test('keeps the supplied accent even when a language code includes a region', () => {
  const voice = {id:'v', name:'Moss',accent:'Welsh'};
  expect(speech(voice)).toEqual({accent:'Welsh'});
  expect(speech({...voice,language:'en-GB'})).toEqual({language:'English',accent:'Welsh'});
  expect(speech({...voice,language:'English (UK)'})).toEqual({language:'English',accent:'Welsh'});
});

test('ignores storage quota errors when saving preferences or keys', () => {
  const broken = { setItem: () => { throw new DOMException('full', 'QuotaExceededError'); }, removeItem: () => { throw new DOMException('blocked', 'SecurityError'); }, getItem: () => null };
  vi.stubGlobal('localStorage', broken); vi.stubGlobal('sessionStorage', broken);
  try {
    expect(() => saveSettings({ sources: {}, resolution: '720p', theme: 'light' })).not.toThrow();
    expect(() => saveCredentials('p', { apiKey: 'k' }, true)).not.toThrow();
  } finally { vi.unstubAllGlobals(); }
});

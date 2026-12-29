import { DEFAULT_ORIGIN, installed, launched, type Pair } from './lib/device.ts';
import type { ImageRunnerStatus } from '@openheygen/contracts';
import { setPairing } from './lib/media.ts';
import { portrait, portraitId, portraitInstalled } from './lib/portrait.ts';
import { localVoice, localVoiceId } from './lib/voice/local.ts';
/** The only place the page wires modules together: storage, settings, keys, providers and navigation. */
import { type Asset, type Project, type ProviderAdapter, type Stage } from '@openheygen/contracts';
import { providers as builtInProviders, officialProviderId, loadImagineModels } from '@openheygen/providers';
import { type BoundProvider, type StudioStore } from '@openheygen/studio-core';
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { loadCredentials, loadSettings, saveCredentials, saveSettings, type Settings } from './settings.ts';

export interface AppServices {
  device?: ImageRunnerStatus;
  checking: boolean;
  connectionFailed: boolean;
  connectDevice(status:ImageRunnerStatus, pair:Pair, selected?:string):void;
  setPortraitReady?(ready: boolean): void;
  setLocalVoiceReady?(ready: boolean): void;
  store: StudioStore;
  providers: ProviderAdapter[];
  settings: Settings;
  updateSettings(patch: Partial<Settings>): void;
  credentialsFor(providerId: string): Record<string, string>;
  setCredentials(providerId: string, values: Record<string, string>, remember: boolean): void;
  isReady(provider: ProviderAdapter): boolean;
  /** The provider the user picked for a stage, with its keys. null = not chosen or key missing. Never falls back. */
  bound(stage: Stage): BoundProvider | null;
  toast(message: string): void;
}
const Ctx = createContext<AppServices | null>(null);
export function useApp(): AppServices { const v = useContext(Ctx); if (!v) throw new Error('useApp needs AppProvider'); return v; }

export function AppProvider({ store, children }: { store: StudioStore; children: ReactNode }) {
  const providers = useMemo(() => [...builtInProviders, portrait, localVoice], []);
  const [stored, setSettings] = useState(loadSettings);
  const [shortcut, prefer] = useState<string>();
  const settings = useMemo(()=>shortcut ? {...stored,sources:{...stored.sources,image:shortcut}} : stored,[stored,shortcut]);
  const [keys, setKeys] = useState<Record<string, Record<string, string>>>(() => Object.fromEntries(providers.map((p) => [p.manifest.id, p.imageRunner ? {} : loadCredentials(p.manifest.id)])));
  const [device,setDevice] = useState<ImageRunnerStatus>();
  const [portraitReady, setPortraitReady] = useState(false);
  const [localVoiceReady, setLocalVoiceReady] = useState(false);
  useEffect(() => {
    if (!device || settings.sources['talking-photo'] !== portraitId) return;
    const controller = new AbortController();
    void portraitInstalled(controller.signal).then(ready => {
      if (!controller.signal.aborted) setPortraitReady(ready);
    }).catch(() => { if (!controller.signal.aborted) setPortraitReady(false); });
    return () => controller.abort();
  }, [device, settings.sources['talking-photo']]);
  useEffect(() => {
    if (!device || settings.sources.voice !== localVoiceId) return;
    const controller = new AbortController();
    const { signal } = controller;
    void localVoice.check({signal, credentials:{}}).then(({ok}) => {
      if (!signal.aborted) setLocalVoiceReady(ok);
    }).catch(() => { if (!signal.aborted) setLocalVoiceReady(false); });
    return () => controller.abort();
  }, [device, settings.sources.voice]);
  const [checking,check] = useState(false);
  const [connectionFailed,failed] = useState(false);
  const connectDevice = useCallback((status:ImageRunnerStatus, pair:Pair, selected='')=>{
    const model = installed(status,selected);
    setPairing(pair.token,pair.origin);
    setPortraitReady(false);
    setLocalVoiceReady(false);
    setDevice(status); failed(false);
    setKeys(previous=>{
      const next = {...previous};
      for (const p of providers) if (p.imageRunner) {
        const ready = p.imageRunner.keyVariable ? status.providers.includes(p.imageRunner.provider) : status.comfy;
        next[p.manifest.id] = {...pair,model,enabled:ready?'yes':''};
      }
      return next;
    });
  },[providers]);
  useEffect(()=>{
    const pair=launched();
    const local=providers.find(p=>p.imageRunner && !p.imageRunner.keyVariable);
    if (!pair || !local?.imageRunner) return;
    const controller=new AbortController();
    const signal=controller.signal;
    check(true);
    void local.imageRunner.status({credentials:{...pair},signal}).then(status=>{
      if (signal.aborted) return;
      connectDevice(status,pair);
      // Only the initial launcher connection can carry an explicit shortcut choice.
      // Manual pairing and later status refreshes cannot switch to a paid source.
      const picked = providers.find(p=>p.imageRunner?.keyVariable &&
        p.imageRunner.provider===status.preferredProvider && status.providers.includes(p.imageRunner.provider));
      if (picked) prefer(picked.manifest.id);
      else if (installed(status)) setSettings(prev=>{
        if (prev.sources.image) return prev;
        // The automatic choice belongs to this launcher session only.
        return {...prev,sources:{...prev.sources,image:local.manifest.id}};
      });
    }).catch(()=>{if (!signal.aborted) failed(true);}).finally(()=>{if (!signal.aborted) check(false);});
    return ()=>controller.abort();
  },[connectDevice, providers]);
  // Classic Studio uses the same current quotes as the catalogue when paired.
  const paired = !!keys[officialProviderId]?.enabled;
  const [rateDate, refreshQuotes] = useState('');
  useEffect(() => {
    if (!paired) return;
    const controller = new AbortController();
    const { signal } = controller;
    void loadImagineModels({ signal, credentials: {} }).then(list => {
      if (!signal.aborted) refreshQuotes(list[0]?.readAt || '');
    }).catch(() => { /* The adapter labels its dated fallback. */ });
    return () => controller.abort();
  }, [paired]);
  const [toasts, setToasts] = useState<Array<{ id: number; message: string }>>([]);
  const toast = useCallback((message: string) => {
    const id = Date.now() + Math.random();
    setToasts((t) => [...t.slice(-2), { id, message }]);
    setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), 5000);
  }, []);
  const value = useMemo<AppServices>(() => {
    const getProvider = (id: string) => providers.find(p => p.manifest.id === id);
    const credentialsFor = (id: string) => {
      const p = getProvider(id); const saved = keys[id] ?? {};
      if (p?.imageRunner) return { ...saved, origin:saved.origin || DEFAULT_ORIGIN };
      return Object.fromEntries((p?.manifest.credentials ?? []).map((f) => [f.key, saved[f.key] || f.defaultValue || '']));
    };
    const isReady = (p: ProviderAdapter) => {
      if (p.manifest.id === portraitId) return portraitReady;
      if (p.manifest.id === localVoiceId) return localVoiceReady;
      const c = credentialsFor(p.manifest.id);
      return p.manifest.credentials.every((f) => !f.required || c[f.key]);
    };
    return {
      store, providers, settings, toast, device, connectDevice, checking, connectionFailed, credentialsFor, isReady, setPortraitReady, setLocalVoiceReady,
      updateSettings: (patch) => {
        const keepShortcut = shortcut && patch.sources && patch.sources.image===shortcut;
        if (patch.sources && !keepShortcut) prefer(undefined);
        setSettings((s) => {
          const next = { ...s, ...patch };
          // Saving unrelated preferences must never persist the shortcut.
          if (keepShortcut) next.sources = {...next.sources,image:s.sources.image};
          saveSettings(next);
          return next;
        });
      },
      setCredentials: (id, values, remember) => {
        if (getProvider(id)?.imageRunner) {
          setPortraitReady(false);
          setLocalVoiceReady(false);
          if (!values.token) { setDevice(undefined); prefer(undefined); }
          setPairing(values.token ?? '', values.origin);
          // One loopback token. Never persist it, even in sessionStorage.
          const paired = providers.filter((p) => p.imageRunner).map((p) => {
            const enabled = values.enabled?.split(',').includes(p.imageRunner!.provider);
            return [p.manifest.id, { ...values, enabled: enabled ? 'yes' : '' }];
          });
          setKeys((k) => ({ ...k, ...Object.fromEntries(paired) }));
          return;
        }
        saveCredentials(id, values, remember);
        setKeys((k) => ({ ...k, [id]: values }));
      },
      bound: (stage) => {
        const p = getProvider(settings.sources[stage] ?? '');
        return p && p.manifest.stages.includes(stage) && isReady(p) ? { adapter: p, credentials: credentialsFor(p.manifest.id) } : null;
      },
    };
  }, [store, settings, shortcut, keys, toast, device, connectDevice, checking, connectionFailed, providers, portraitReady, localVoiceReady, rateDate]);
  return <Ctx.Provider value={value}>{children}<div className="toasts" role="status" aria-live="polite">{toasts.map((t) => <div key={t.id} className="toast">{t.message}</div>)}</div></Ctx.Provider>;
}

/** Live list of a stored collection. undefined while loading. */
export function useCollection<K extends 'projects' | 'avatars' | 'assets' | 'brandKits' | 'exports'>(name: K): Awaited<ReturnType<StudioStore[K]['list']>> | undefined {
  const { store } = useApp();
  type List = Awaited<ReturnType<StudioStore[K]['list']>>;
  const [items, setItems] = useState<List>();
  useEffect(() => {
    let live = true;
    const load = () => void store[name].list().then((r) => { if (live) setItems(r as List); });
    load();
    const off = store.subscribe((c) => { if (c === name) load(); });
    return () => { live = false; off(); };
  }, [store, name]);
  return items;
}

/** Projects that are not in the trash. Use this on every page except the trash itself. */
export function useProjects(): Project[] | undefined {
  const all = useCollection('projects');
  return useMemo(() => all?.filter((p) => !p.trashedAt && !p.template), [all]);
}

/** Object URL for a stored asset, released automatically. */
export function useAssetUrl(assetId: string | null | undefined): string | undefined {
  const { store } = useApp();
  const [url, setUrl] = useState<string>();
  useEffect(() => {
    let current: string | undefined; let live = true;
    setUrl(undefined);
    if (assetId) void store.assets.get(assetId).then((a: Asset | undefined) => { if (live && a) { current = URL.createObjectURL(a.blob); setUrl(current); } });
    return () => { live = false; if (current) URL.revokeObjectURL(current); };
  }, [store, assetId]);
  return url;
}

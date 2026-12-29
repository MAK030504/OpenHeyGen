import { DEFAULT_ORIGIN, installed, launched, type Pair } from './lib/device.ts';
import type { ImageRunnerStatus } from '@openheygen/contracts';
import { setPairing } from './lib/media.ts';
/** The only place the page wires modules together: storage, settings, keys, providers and navigation. */
import { type Project, type ProviderAdapter, type Stage } from '@openheygen/contracts';
import { getProvider, providers } from '@openheygen/providers';
import { type BoundProvider, type StudioStore } from '@openheygen/studio-core';
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { loadCredentials, loadSettings, saveCredentials, saveSettings, type Settings } from './settings.ts';

export interface AppServices {
  device?: ImageRunnerStatus;
  checking: boolean;
  connectionFailed: boolean;
  connectDevice(status:ImageRunnerStatus, pair:Pair, selected?:string):void;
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
  const [stored, setSettings] = useState(loadSettings);
  const [shortcut, prefer] = useState<string>();
  const settings = useMemo(()=>shortcut ? {...stored,sources:{...stored.sources,image:shortcut}} : stored,[stored,shortcut]);
  const [keys, setKeys] = useState<Record<string, Record<string, string>>>(() => Object.fromEntries(providers.map((p) => [p.manifest.id, p.imageRunner ? {} : loadCredentials(p.manifest.id)])));
  const [device,setDevice] = useState<ImageRunnerStatus>();
  const [checking,check] = useState(false);
  const [connectionFailed,failed] = useState(false);
  const connectDevice = useCallback((status:ImageRunnerStatus, pair:Pair, selected='')=>{
    const model = installed(status,selected);
    setPairing(pair.token,pair.origin);
    setDevice(status); failed(false);
    setKeys(previous=>{
      const next = {...previous};
      for (const p of providers) if (p.imageRunner) {
        const ready = p.imageRunner.keyVariable ? status.providers.includes(p.imageRunner.provider) : status.comfy;
        next[p.manifest.id] = {...pair,model,enabled:ready?'yes':''};
      }
      return next;
    });
  },[]);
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
  },[connectDevice]);
  const [toasts, setToasts] = useState<Array<{ id: number; message: string }>>([]);
  const toast = useCallback((message: string) => {
    const id = Date.now() + Math.random();
    setToasts((t) => [...t.slice(-2), { id, message }]);
    setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), 5000);
  }, []);
  const value = useMemo<AppServices>(() => {
    const credentialsFor = (id: string) => {
      const p = getProvider(id); const saved = keys[id] ?? {};
      if (p?.imageRunner) return { ...saved, origin:saved.origin || DEFAULT_ORIGIN };
      return Object.fromEntries((p?.manifest.credentials ?? []).map((f) => [f.key, saved[f.key] || f.defaultValue || '']));
    };
    const isReady = (p: ProviderAdapter) => { const c = credentialsFor(p.manifest.id); return p.manifest.credentials.every((f) => !f.required || c[f.key]); };
    return {
      store, providers, settings, toast, device, connectDevice, checking, connectionFailed, credentialsFor, isReady,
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
  }, [store, settings, shortcut, keys, toast, device, connectDevice, checking, connectionFailed]);
  return <Ctx.Provider value={value}>{children}<div className="toasts" role="status" aria-live="polite">{toasts.map((t) => <div key={t.id} className="toast">{t.message}</div>)}</div></Ctx.Provider>;
}

/** Live list of a stored collection. undefined while loading. */
export function useCollection<K extends 'projects' | 'avatars' | 'assets' | 'brandKits' | 'exports'>(name: K): Awaited<ReturnType<StudioStore[K]['list']>> | undefined {
  const { store } = useApp();
  type List = Awaited<ReturnType<StudioStore[K]['list']>>;
  const [result, setResult] = useState<{ store: StudioStore; name: K; items?: List; error?: Error }>();
  useEffect(() => {
    let revision = 0;
    const load = async () => {
      const read = ++revision;
      try {
        const items = await store[name].list() as List;
        if (read === revision) setResult({ store, name, items });
      } catch {
        // Let the surrounding page offer Retry instead of loading forever or showing an empty library.
        const error = new Error('Could not open your saved ' + (name === 'brandKits' ? 'brand systems' : name) +
          '. Check that this browser allows site storage, then try again.');
        if (read === revision) setResult({ store, name, error });
      }
    };
    void load();
    const off = store.subscribe((c) => { if (c === name) void load(); });
    return () => { revision++; off(); };
  }, [store, name]);
  if (result?.store !== store || result.name !== name) return;
  if (result.error) throw result.error;
  return result.items;
}

/** Projects that are not in the trash. Use this on every page except the trash itself. */
export function useProjects(): Project[] | undefined {
  const all = useCollection('projects');
  return useMemo(() => all?.filter((p) => !p.trashedAt && !p.template), [all]);
}

interface AssetState { url?: string; error?: 'missing' | 'unavailable' }

/** Only expose a URL or read failure for the requested asset. Release it on change. */
export function useAssetState(assetId: string | null | undefined): AssetState {
  const { store } = useApp();
  const [result, set] = useState<AssetState & { id: string; store: StudioStore }>();
  useEffect(() => {
    set(undefined);
    if (!assetId) return;
    let current: string | undefined; let live = true;
    void store.assets.get(assetId).then(asset => {
      if (!live) return;
      if (!asset) { set({ store, id: assetId, error: 'missing' }); return; }
      current = URL.createObjectURL(asset.blob);
      set({ store, id: assetId, url: current });
    }).catch(() => { if (live) set({ store, id: assetId, error: 'unavailable' }); });
    return () => { live = false; if (current) URL.revokeObjectURL(current); };
  }, [store, assetId]);
  return result && result.store === store && result.id === assetId ? result : {};
}

/** Object URL for a stored asset, released automatically. */
export function useAssetUrl(assetId: string | null | undefined): string | undefined {
  return useAssetState(assetId).url;
}

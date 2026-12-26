/** Projects and files, kept in the browser with IndexedDB. */
import type { Asset, Avatar, BrandKit, ExportedVideo, Project } from '@openheygen/contracts';
import type { Collection, StudioStore } from './api.ts';
import { probeMedia } from './media.ts';
import { migrateProject } from './project.ts';

const COLLECTIONS = ['projects', 'avatars', 'assets', 'brandKits', 'exports'] as const;
type CollectionName = (typeof COLLECTIONS)[number];

/**
 * Database upgrades. Entry n moves the database from version n to n + 1. Append only, never edit a released entry.
 * Changes to the shape of a project belong in migrateProject instead.
 */
export type DbMigration = (db: IDBDatabase, tx: IDBTransaction) => void;
const DB_MIGRATIONS: DbMigration[] = [
  (db) => { for (const name of COLLECTIONS) db.createObjectStore(name, { keyPath: 'id' }); },
];

const request = <T>(req: IDBRequest<T>) => new Promise<T>((resolve, reject) => { req.onsuccess = () => resolve(req.result); req.onerror = () => reject(req.error); });

function openDb(name: string, migrations: DbMigration[]): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(name, migrations.length);
    req.onupgradeneeded = (e) => { for (let v = e.oldVersion; v < migrations.length; v++) migrations[v]!(req.result, req.transaction!); };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

function writeError(error: DOMException | null): Error {
  return error?.name === 'QuotaExceededError'
    ? new Error('Your browser is out of storage space. Delete videos or files you no longer need, then try again.')
    : new Error('Your browser could not save this. Reload the page and try again.', { cause: error });
}

/** Lists are newest first. `migrations` is a parameter so upgrades can be tested. */
export async function openStore(name = 'ov-studio', migrations: DbMigration[] = DB_MIGRATIONS): Promise<StudioStore> {
  let db = await openDb(name, migrations);
  let open = true;
  // Close when another tab needs to upgrade or the browser drops the connection. The next call opens it again.
  const watch = () => { db.onversionchange = () => { db.close(); open = false; }; db.onclose = () => { open = false; }; };
  watch();
  let reopening: Promise<void> | null = null;
  const connection = async () => {
    if (!open) await (reopening ??= openDb(name, migrations).then((next) => { db = next; open = true; watch(); }).finally(() => { reopening = null; }));
    return db;
  };
  const listeners = new Set<(collection: string) => void>();
  const notify = (collection: string) => { for (const listener of [...listeners]) listener(collection); };
  // Other tabs share the database, so they must hear about writes too.
  const tabs = typeof BroadcastChannel === 'undefined' ? null : new BroadcastChannel(`${name}.changes`);
  if (tabs) tabs.onmessage = (e: MessageEvent<string>) => notify(e.data);
  // Node, unlike a browser, would stay running while the channel is open.
  (tabs as { unref?(): void } | null)?.unref?.();

  function collection<T extends { id: string; createdAt: number; updatedAt?: number }>(store: CollectionName, read: (raw: T) => T = (v) => v): Collection<T> {
    const write = async (action: (s: IDBObjectStore) => void) => {
      const tx = (await connection()).transaction(store, 'readwrite');
      await new Promise<void>((resolve, reject) => {
        tx.oncomplete = () => resolve();
        tx.onabort = () => reject(writeError(tx.error));
        action(tx.objectStore(store));
      });
      notify(store);
      tabs?.postMessage(store);
    };
    const reader = async () => (await connection()).transaction(store).objectStore(store);
    return {
      async list() {
        const rows = await request((await reader()).getAll() as IDBRequest<T[]>);
        return rows.flatMap((row) => {
          // One unreadable document must not hide the others.
          try { return [read(row)]; } catch (e) { console.warn(`Skipped ${store} item ${row.id}.`, e); return []; }
        }).sort((a, b) => (b.updatedAt ?? b.createdAt) - (a.updatedAt ?? a.createdAt));
      },
      async get(id) {
        const row = await request((await reader()).get(id) as IDBRequest<T | undefined>);
        return row && read(row);
      },
      put: (value) => write((s) => s.put(value)),
      remove: (id) => write((s) => s.delete(id)),
    };
  }

  const assets = collection<Asset>('assets');
  return {
    projects: collection<Project>('projects', migrateProject), avatars: collection<Avatar>('avatars'), assets,
    brandKits: collection<BrandKit>('brandKits'), exports: collection<ExportedVideo>('exports'),
    async addAsset({ kind, name: assetName, blob }) {
      const asset: Asset = { id: crypto.randomUUID(), kind, name: assetName, blob, ...await probeMedia(kind, blob), createdAt: Date.now() };
      await assets.put(asset);
      return asset;
    },
    subscribe(listener) { listeners.add(listener); return () => { listeners.delete(listener); }; },
  };
}

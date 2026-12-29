import { clear, createStore, del, get, update } from 'idb-keyval';
import { useCallback, useEffect, useRef, useState, type SetStateAction } from 'react';
import useUndo from 'use-undo';

const drafts = createStore('ov.tool-drafts', 'documents');
export const clearToolDrafts = () => clear(drafts);
interface Stored<T> { value: T; revision: string }
const conflict = 'Another tab changed this draft. Export your work or reload to open the latest copy.';

/**
 * One private, explicit save slot per tool. Store structured data (including
 * Files and Blobs) directly, never object URLs, decoded frames or credentials.
 * use-undo holds checkpoint IDs so moving a playhead preserves redo, and we
 * can release old snapshots without copying large media into each entry.
 */
export function useToolDraft<T>(key: string, initial: T) {
  const [history, actions] = useUndo(0);
  const [start] = useState(() => initial);
  const [loaded, setLoaded] = useState('');
  const [error, fail] = useState('');
  const [savedCopy, mark] = useState<Stored<T>>();
  const [saving, savingNow] = useState(false);
  const busy = useRef(false);
  const [snapshots] = useState(() => new Map([[0, start]]));
  const serial = useRef(0);
  const current = useRef(0);
  const [, redraw] = useState(0);
  const ready = loaded === key;
  const { reset, set: checkpoint } = actions;
  const restart = useCallback((copy?: Stored<T>) => {
    snapshots.clear();
    snapshots.set(0, copy ? copy.value : start);
    current.current = 0;
    reset(0);
    mark(copy);
  }, [reset, snapshots, start]);

  useEffect(() => {
    let closed = false;
    fail('');
    setLoaded('');
    void (async () => {
      try {
        const copy = await get<Stored<T>>(key, drafts);
        if (!closed) restart(copy);
      } catch {
        if (!closed) {
          restart();
          fail('Could not open the saved draft. Allow browser storage or export a file before leaving.');
        }
      } finally {
        if (!closed) setLoaded(key);
      }
    })();
    return () => { closed = true; };
  }, [key, restart]);

  const change = useCallback((next: SetStateAction<T>, record: boolean) => {
    if (!ready) return;
    const previous = snapshots.get(current.current)!;
    const value = typeof next === 'function' ? (next as (v: T) => T)(previous) : next;
    if (Object.is(previous, value)) return;
    if (record) {
      current.current = ++serial.current;
      checkpoint(current.current);
    } else redraw(n => n + 1);
    snapshots.set(current.current, value);
    // Bound memory even for uninterrupted edits of a long clip.
    while (snapshots.size > 101) snapshots.delete(snapshots.keys().next().value!);
  }, [ready, snapshots, checkpoint]);
  const set = useCallback((next: SetStateAction<T>) => change(next, true), [change]);
  const replace = useCallback((next: SetStateAction<T>) => change(next, false), [change]);
  const previous = history.past.at(-1);
  const following = history.future[0];
  const canUndo = previous !== undefined && snapshots.has(previous);
  const canRedo = following !== undefined && snapshots.has(following);
  const value = snapshots.get(history.present)!;

  async function save(snapshot: T = snapshots.get(current.current)!): Promise<boolean> {
    if (!ready || busy.current) return false;
    busy.current = true;
    savingNow(true);
    fail('');
    try {
      replace(snapshot);
      const copy = { value: snapshot, revision: crypto.randomUUID() };
      await update<Stored<T>>(key, old => {
        if (old?.revision !== savedCopy?.revision) throw Error(conflict);
        return copy;
      }, drafts);
      mark(copy);
      return true;
    } catch (e) {
      fail(e instanceof Error && e.message === conflict ? conflict :
        'Could not save the draft. Free some browser storage and try again, or export a file.');
      return false;
    } finally {
      busy.current = false;
      savingNow(false);
    }
  }
  return {
    value, set, replace, ready, error, save, saving,
    saved: !!savedCopy && Object.is(savedCopy.value, value),
    canUndo, canRedo,
    undo() { if (canUndo) { current.current = previous; actions.undo(); } },
    redo() { if (canRedo) { current.current = following; actions.redo(); } },
    async clear() {
      if (!ready || busy.current) return;
      busy.current = true;
      savingNow(true);
      try {
        await del(key, drafts);
        restart();
        fail('');
      } catch {
        fail('Could not remove this draft. Allow browser storage and try again.');
      } finally {
        busy.current = false;
        savingNow(false);
      }
    },
  };
}

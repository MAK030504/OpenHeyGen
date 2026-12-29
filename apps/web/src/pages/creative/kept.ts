import { createContext, useContext, useEffect, useState, type Dispatch, type SetStateAction } from 'react';

/** What was chosen on each tab of the Creative Studio. The page holds it, because a tab's card goes away with the tab. */
export const Kept = createContext<Map<string, unknown>>(new Map());
/** useState that finds its value again after a look at another tab. */
export function useKept<T>(key: string, start: T): [T, Dispatch<SetStateAction<T>>] {
  const box = useContext(Kept); const [value, set] = useState<T>(() => (box.has(key) ? (box.get(key) as T) : start));
  useEffect(() => { box.set(key, value); }, [box, key, value]);
  return [value, set];
}

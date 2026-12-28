import { useEffect, useState } from 'react';

/** Stays true a moment longer than `on`, so that what is in a menu is still there while the menu fades out. */
export function useLinger(on: boolean, ms = 150): boolean {
  const [late, setLate] = useState(on);
  useEffect(() => { if (on) { setLate(true); return; } const t = setTimeout(() => setLate(false), ms); return () => clearTimeout(t); }, [on, ms]);
  return on || late;
}

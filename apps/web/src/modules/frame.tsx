/** The top of every app page: the way back and the centred title. */
import { useT } from '../shell/language.ts';
import { BRAND } from '@openheygen/ui-theme';
import { ChevronLeft } from 'lucide-react';
import { useEffect, type ReactNode } from 'react';
import './frame.css';

export function useTitle(name: string) { useEffect(() => { document.title = `${name} - ${BRAND.name}`; }, [name]); }
/** Stays at the top left of the page area while the page scrolls, so it takes no room in the column. */
export function BackToApps() { const t = useT(); return <a className="af-back" href="#/apps?return=1"><ChevronLeft size={16} aria-hidden="true" />{t('Back to Apps')}</a>; }
/** How much wider or narrower the letters of a title stand, so that it is as wide as in the design. */
const FIT: Record<string, number> = { 'Narrated slides': -.86, 'Creative Studio': -.32, 'Batch mode': .42, 'Video Remix': .3, 'Upscale Images and Videos': .14, 'AI Clipping': -.25 };
export function AppTitle({ children }: { children: string }) { const more = FIT[children]; return <h1 className="af-title" style={more ? { letterSpacing: `calc(var(--display-spacing) + ${more}px)` } : undefined}>{children}</h1>; }
/** Both of them above a 992 wide column. The title starts at 80, the content 52 under it. */
export function AppPage({ title, name = title, className = '', children }: { title: string; /** For the browser tab, when the title is a sentence. */ name?: string; className?: string; children: ReactNode }) {
  useTitle(name);
  return <div className={`af ${className}`}><BackToApps /><AppTitle>{title}</AppTitle>{children}</div>;
}

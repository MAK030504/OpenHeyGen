/**
 * Slots for the apps. Each one has a finished screen: every box, field and button is in place, and the button that would do the work says what is missing.
 * The work itself comes from a contributor. To fill a slot: put the module in modules/<page>/index.tsx with a default export that takes no props, and set `Module` here:
 * Module: lazy(() => import('./podcast/index.tsx')). It takes the place of the screen and may reuse its parts. Then remove its entry from stubs/apps.ts.
 */
import { lazy, type ComponentType, type LazyExoticComponent } from 'react';
import type { StubId } from '../stubs/index.ts';

type Page = LazyExoticComponent<ComponentType>;
export interface ModuleSlot { title: string; /** What the main button of the screen says is missing. */ stub?: StubId; /** The design without the work behind it. */ Screen: Page; Module?: Page }
/** The key is the page name in features.ts. */
export const modules: Record<string, ModuleSlot> = {
  podcast: { title: 'Video Podcast', Screen: lazy(() => import('./podcast/screen.tsx')) },
  cinematic: { title: 'Cinematic Shots', Screen: lazy(() => import('./cinematic/screen.tsx')) },
  card: { title: 'AI Business Card', Screen: lazy(() => import('./card/screen.tsx')) },
  remix: { title: 'Video Remix', Screen: lazy(() => import('./remix/screen.tsx')) },
  upscale: { title: 'Upscale Images and Videos', Screen: lazy(() => import('./upscale/screen.tsx')) },
  interactive: { title: 'Interactive Video', Screen: lazy(() => import('./interactive/screen.tsx')) },
  clipping: { title: 'AI Clipping', Screen: lazy(() => import('./clipping/screen.tsx')) },
  integrations: { title: 'Integrations', Screen: lazy(() => import('./integrations/screen.tsx')) },
};

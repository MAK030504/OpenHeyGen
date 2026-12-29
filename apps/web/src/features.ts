/** Page registry. Adding a page = one file in pages/ and one line here. */
import { Aperture, AudioLines, Workflow, Blocks, Brush, Calculator, CircleUserRound, Files, Film, Folder, House, IdCard, ImageUpscale, Languages, MousePointerClick, PencilRuler, Play, Podcast, Presentation, Scissors, Shuffle, Sparkles, SquarePlay, SwatchBook, Trash2, WandSparkles, type LucideIcon } from 'lucide-react';
import { lazy, type ComponentType, type LazyExoticComponent } from 'react';
import { Home, Joined, Layout, Reader } from './shell/icons.tsx';

/** The icon rail. A section with a title opens a second panel that lists its pages. Home always shows the creation panel on desktop when expanded. */
export type SectionId = 'home' | 'avatar' | 'brand' | 'apps' | 'projects' | 'rates';
export interface Section { id: SectionId; label: string; icon: LucideIcon; /** Drawn a little thinner than the others. */ thin?: true; /** Where its rail button leads. */ page: string; title?: string; /** The title in the drawer of a phone. */ phoneTitle?: string; group: 'main' | 'work' }
export const sections: Section[] = [
  { id: 'home', label: 'Home', icon: House, page: 'home', group: 'main' },
  { id: 'avatar', label: 'Avatar', icon: CircleUserRound, page: 'avatar', title: 'Manage Avatars', phoneTitle: 'Avatar videos', group: 'main' },
  { id: 'brand', label: 'Brand', icon: SwatchBook, thin: true, page: 'brand', title: 'Brand', group: 'main' },
  { id: 'apps', label: 'Apps', icon: PencilRuler, page: 'apps', title: 'Apps', group: 'main' },
  { id: 'projects', label: 'Projects', icon: Folder, page: 'projects', title: 'Projects', group: 'work' },
  { id: 'rates', label: 'Rates', icon: Calculator, page: 'rates', phoneTitle: 'Rates', group: 'work' },
];

export interface Feature { page: string; label: string; icon: LucideIcon; section: SectionId; /** false = reached from elsewhere, not listed in the panel. */ listed: boolean; /** Its name in the drawer of a phone, where it is listed too. */ phone?: string; /** The listed page it belongs to, when that is not the first of its section. Empty = none, so no row is marked. */ under?: string; Page: LazyExoticComponent<ComponentType> }
export const features: Feature[] = [
  { page: 'home', label: 'Home', icon: House, section: 'home', listed: false, Page: lazy(() => import('./pages/home.tsx')) },
  { page: 'avatar', label: 'Create', icon: SquarePlay, section: 'avatar', listed: false, phone: 'Avatar Shots', Page: lazy(() => import('./pages/avatar.tsx')) },
  { page: 'avatars', label: 'Avatars', icon: CircleUserRound, section: 'avatar', listed: true, Page: lazy(() => import('./pages/avatars.tsx')) },
  { page: 'voices', label: 'Voices', icon: AudioLines, section: 'avatar', listed: true, Page: lazy(() => import('./pages/voices.tsx')) },
  { page: 'brand', label: 'Brand Systems', icon: SwatchBook, section: 'brand', listed: true, Page: lazy(() => import('./pages/brand.tsx')) },
  { page: 'templates', label: 'Brand Templates', icon: Layout, section: 'brand', listed: true, Page: lazy(() => import('./pages/templates.tsx')) },
  { page: 'glossary', label: 'Brand Glossary', icon: Reader, section: 'brand', listed: true, Page: lazy(() => import('./pages/glossary.tsx')) },
  { page: 'apps', label: 'Home', icon: Home, section: 'apps', listed: true, Page: lazy(() => import('./pages/apps.tsx')) },
  { page: 'imagine', label: 'Model studio', icon: Sparkles, section: 'apps', listed: true, Page: lazy(() => import('./modules/imagine/page.tsx').then(({ ImaginePage }) => ({ default: ImaginePage }))) },
  { page: 'rates', label: 'Models and rates', icon: Calculator, section: 'rates', listed: true, Page: lazy(() => import('./modules/rates/page.tsx')) },
  { page: 'workflows', label: 'Workflows', icon: Workflow, section: 'apps', listed: true, Page: lazy(() => import('./pages/workflows.tsx')) },
  { page: 'mcp', label: 'Agent tools', icon: Blocks, section: 'apps', listed: true, Page: lazy(() => import('./pages/platform/computer.tsx')) },
  { page: 'account', label: 'Your account', icon: CircleUserRound, section: 'projects', listed: true, Page: lazy(() => import('./pages/account.tsx')) },
  { page: 'integrations', label: 'Integrations', icon: Joined, section: 'apps', listed: true, Page: lazy(() => import('./modules/page.tsx')) },
  { page: 'settings', label: 'AI Sources', icon: Blocks, section: 'apps', listed: false, Page: lazy(() => import('./pages/settings.tsx')) },
  { page: 'translate', label: 'Translate', icon: Languages, section: 'apps', listed: false, under: '', Page: lazy(() => import('./pages/translate.tsx')) },
  { page: 'projects', label: 'Project library', icon: Folder, section: 'projects', listed: true, Page: lazy(() => import('./pages/projects.tsx')) },
  { page: 'videos', label: 'Exported Videos', icon: Film, section: 'projects', listed: true, Page: lazy(() => import('./pages/videos.tsx')) },
  { page: 'trash', label: 'Trash', icon: Trash2, section: 'projects', listed: true, Page: lazy(() => import('./pages/trash.tsx')) },
  { page: 'watch', label: 'Watch', icon: Play, section: 'projects', listed: false, under: 'videos', Page: lazy(() => import('./pages/watch.tsx')) },
  { page: 'agent', label: 'Scene planner', icon: WandSparkles, section: 'apps', listed: false, under: '', Page: lazy(() => import('./pages/agent.tsx')) },
  { page: 'creative', label: 'Creative Studio', icon: Brush, section: 'apps', listed: false, Page: lazy(() => import('./pages/creative.tsx')) },
  { page: 'podcast', label: 'Video Podcast', icon: Podcast, section: 'apps', listed: false, Page: lazy(() => import('./modules/page.tsx')) },
  { page: 'slides', label: 'Narrated slides', icon: Presentation, section: 'apps', listed: false, Page: lazy(() => import('./pages/slides.tsx')) },
  { page: 'cinematic', label: 'Camera moves', icon: Aperture, section: 'apps', listed: false, Page: lazy(() => import('./modules/page.tsx')) },
  { page: 'card', label: 'AI Business Card', icon: IdCard, section: 'apps', listed: false, Page: lazy(() => import('./modules/page.tsx')) },
  { page: 'remix', label: 'Video Remix', icon: Shuffle, section: 'apps', listed: false, Page: lazy(() => import('./modules/page.tsx')) },
  { page: 'upscale', label: 'Upscale Images and Videos', icon: ImageUpscale, section: 'apps', listed: false, Page: lazy(() => import('./modules/page.tsx')) },
  { page: 'interactive', label: 'Viewer choices', icon: MousePointerClick, section: 'apps', listed: false, Page: lazy(() => import('./modules/page.tsx')) },
  { page: 'clipping', label: 'AI Clipping', icon: Scissors, section: 'apps', listed: false, Page: lazy(() => import('./modules/page.tsx')) },
  { page: 'batch', label: 'Batch Mode', icon: Files, section: 'apps', listed: false, Page: lazy(() => import('./pages/batch.tsx')) },
];
export const Studio = lazy(() => import('./editor/studio.tsx'));

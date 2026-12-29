/** Everything in the app library. An unfinished app still opens its page, which says what is missing. */
import type { ArtKind } from './art.tsx';

export interface AppItem { title: string; text: string; isNew?: true; /** Left out on a phone, where it does not fit. */ wide?: true; /** Nothing = an empty project in the studio. */ href?: string }
export const apps: Record<ArtKind, AppItem> = {
  cleanup: {title:'Recording cleanup',text:'Remove pauses, cut retakes and reduce noise in speech.',isNew:true,href:'#/apps/ai-speech-cleanup'},
  creative: { title: 'Creative Studio', text: 'One place to make clips, pictures, voices and music from words.', isNew: true, href: '#/creative' },
  agent: { title: 'Scene planner', text: 'Describe your idea and let an agent plan all the scenes.', href: '#/agent' },
  podcast: { title: 'Video Podcast', text: 'A talk between two avatars, from a topic or script.', isNew: true, href: '#/podcast' },
  slides: { title: 'Narrated slides', text: 'Turn a PowerPoint or PDF file into a video, scene by scene.', href: '#/slides' },
  cinematic: { title: 'Camera moves', text: 'Your avatar in a new place, with a moving camera.', href: '#/cinematic' },
  studio: { title: 'Scene editor', text: 'Build a video scene by scene, from an empty one.', wide: true },
  card: { title: 'AI Business Card', text: 'A card that greets people and answers them from notes you wrote.', isNew: true, href: '#/card' },
  remix: { title: 'Video Remix', text: 'Give a clip a new look or another avatar.', isNew: true, href: '#/remix' },
  upscale: { title: 'Upscale Images and Videos', text: 'Make pictures and videos larger and sharper.', href: '#/upscale' },
  interactive: { title: 'Viewer choices', text: 'Let viewers choose what they see next.', href: '#/interactive' },
  clipping: { title: 'AI Clipping', text: 'Cut a long video into short clips worth sharing.', href: '#/clipping' },
  translate: { title: 'Language versions', text: 'Copy a project into another language.', href: '#/translate' },
  batch: { title: 'Batch Mode', text: 'Set up several videos at once, each with its own script or avatar.', href: '#/batch' },
};
export type Group = 'create' | 'enhance' | 'edit' | 'interactive';
/** all = its part of the whole list. alone = what its filter shows. The marked word of the heading sits between the first two parts, the last part is the second line. */
export const groups: Array<{ id: Group; label: string; heading: [string, string, string, string]; all: ArtKind[]; alone: ArtKind[] }> = [
  { id: 'create', label: 'Create', heading: ['Apps to ', 'create', ' a video', 'from wherever you begin.'], all: ['creative', 'agent', 'podcast', 'slides', 'cinematic', 'studio', 'card'], alone: ['podcast', 'card', 'studio', 'agent', 'cinematic', 'slides', 'creative', 'batch', 'interactive'] },
  { id: 'enhance', label: 'Enhance', heading: ['Apps to ', 'enhance', '', 'what you already have.'], all: ['cleanup', 'remix', 'upscale', 'interactive', 'agent'], alone: ['cleanup', 'clipping', 'upscale', 'remix'] },
  { id: 'edit', label: 'Edit', heading: ['Apps to ', 'edit', ', cut', 'and reuse your content'], all: ['clipping', 'translate', 'batch'], alone: ['translate', 'clipping', 'upscale'] },
  { id: 'interactive', label: 'Interactive', heading: ['Apps that ', 'answer', '', 'the people who watch.'], all: [], alone: ['interactive', 'card'] },
];
export const featured: ArtKind[] = ['translate', 'slides', 'creative'];

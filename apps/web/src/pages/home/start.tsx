import { BRAND } from '@openheygen/ui-theme';
import { ArrowRight } from 'lucide-react';
import { Art, inkOf, type ArtKind } from './art.tsx';
import { RecentCreations } from './recent.tsx';
import { Composer } from './composer.tsx';

const CARDS: Array<{ title: [string, string]; link: string; href: string; art: ArtKind }> = [
  { title: ['Create an', 'Avatar'], link: 'Go to Avatars', href: '#/avatars?new=1', art: 'face' },
  { title: ['PPT/PDF', 'to Video'], link: 'Create now', href: '#/slides', art: 'slides' },
  { title: ['Photo', 'to Video'], link: 'Try it now', href: '#/avatars?new=video', art: 'photo' },
  { title: ['Translate', 'any Video'], link: 'Translate now', href: '#/translate', art: 'talk' },
  { title: ['Start from', 'a Template'], link: 'Create yours', href: '#/templates?tab=recommended', art: 'lesson' },
  { title: ['Cinematic', 'Shots'], link: 'Have a look', href: '#/cinematic', art: 'lens' },
  { title: ['AI Clipping', 'of long Videos'], link: 'Have a look', href: '#/clipping', art: 'film' },
  { title: ['Video', 'Podcast'], link: 'Have a look', href: '#/podcast', art: 'sound' },
  { title: ['Many Videos', 'at once'], link: 'Open Batch Mode', href: '#/batch', art: 'tiles' },
];
/** Home for people who have made something: write first, then ideas. */
export function StartHome() {
  return <div className="hm-start">
    <h1>Start with your words</h1><p className="hm-line">{BRAND.name} turns a script into a video with your avatar.</p>
    <Composer />
    <ul className="hm-grid">{CARDS.map(({ title, link, href, art }) => <li key={href}><a className="hm-art" data-ink={inkOf(art)} href={href}><Art kind={art} /><b>{title[0]}<br />{title[1]}</b><span>{link}<ArrowRight size={16} aria-hidden="true" /></span></a></li>)}</ul>
    <RecentCreations />
  </div>;
}

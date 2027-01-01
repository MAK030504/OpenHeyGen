import { useT } from '../../shell/language.ts';
import { ArrowRight } from 'lucide-react';
import { Art, inkOf, type ArtKind } from './art.tsx';
import { RecentCreations } from './recent.tsx';
import { Composer } from './composer.tsx';

const CARDS: Array<{ title: [string, string]; link: string; href: string; art: ArtKind }> = [
  { title: ['Add a', 'portrait'], link: 'Go to Avatars', href: '#/avatars?new=1', art: 'face' },
  { title: ['Narrated', 'slides'], link: 'Create now', href: '#/slides', art: 'slides' },
  { title: ['Animate a', 'portrait'], link: 'Start with a photo', href: '#/avatars?new=video', art: 'photo' },
  { title: ['Make a', 'translation'], link: 'Translate now', href: '#/translate', art: 'talk' },
  { title: ['Start from', 'a Template'], link: 'Create yours', href: '#/templates?tab=recommended', art: 'lesson' },
  { title: ['Camera', 'moves'], link: 'Set a move', href: '#/cinematic', art: 'lens' },
  { title: ['AI Clipping', 'of long Videos'], link: 'Pick a clip', href: '#/clipping', art: 'film' },
  { title: ['Video', 'Podcast'], link: 'Choose speakers', href: '#/podcast', art: 'sound' },
  { title: ['Many Videos', 'at once'], link: 'Open Batch Mode', href: '#/batch', art: 'tiles' },
];
/** Home for people who have made something: write first, then ideas. */
export function StartHome() {
  const t = useT();
  return <div className="hm-start">
    <h1>{t('Start with your words')}</h1><p className="hm-line">{t('Create and edit narrated videos from your script, slides or photos.')} <a className="hm-setup" href="#/settings">{t('Set up AI')} ↗</a></p>
    <Composer />
    <ul className="hm-grid">{CARDS.map(({ title, link, href, art }) => <li key={href}><a className="hm-art" data-ink={inkOf(art)} href={href}><Art kind={art} /><b>{t(title[0])}<br />{t(title[1])}</b><span>{t(link)}<ArrowRight size={16} aria-hidden="true" /></span></a></li>)}</ul>
    <RecentCreations />
  </div>;
}

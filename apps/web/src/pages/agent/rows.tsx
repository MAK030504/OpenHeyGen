/** Starting points below the cards, sorted by subject. A click puts the idea into the field. */
import { ArrowRight, Clapperboard, GraduationCap, House, Lightbulb, Rocket, type LucideIcon } from 'lucide-react';
import { useState } from 'react';
import { Photo, type PhotoName } from '../apps/photo.tsx';

/** Name in two lines, colour of the letters, picture, how far it is enlarged and shifted, colour that lies under the letters, idea. */
type Card = [name: [string, string?], ink: string, of: PhotoName, at: [zoom: number, x: number, y: number], wash: string, idea: string];
const CARDS = {
  tips: [['Tips &', 'How-To'], '#2a1a0e', 'presenter', [1.5, -20, 6], '#f3e8da', 'Show how to do one thing well in three short tips. The topic is '],
  expert: [['Expert', 'Explainer'], '#ffffff', 'maker', [1.35, -8, 2], '#2f3a22', 'Explain one idea from my field so that anybody understands it. The idea is '],
  school: [['Educational', 'Video'], '#ffffff', 'slides', [1.15, 6, 0], '#5b3a26', 'Teach one fact with an example from daily life and a question at the end. The fact is '],
  course: [['Course', 'Lesson Video'], '#1e1b1c', 'interactive', [1.1, 0, 0], '#ddd0c8', 'Make one lesson of a course, with a goal, an example and a short summary. The lesson is about '],
  news: [['News Brief', 'Video'], '#f9fdcf', 'ocean', [1.2, 8, 0], '#17324f', 'Sum up the news of this week in one minute, the most important part first. The news: '],
  sales: [['Sales', 'Outreach'], '#ffffff', 'cinematic', [1.2, 0, 0], '#0b0c10', 'Introduce our offer to one customer in a friendly way, with a next step. The offer is '],
  micro: [['Micro-lesson'], '#1f2a33', 'presenter', [1.35, -16, 0], '#b9dcdb', 'Explain one small skill in thirty seconds. The skill is '],
  training: [['Corporate Training', 'Video'], '#ffffff', 'batch', [1, 0, 0], '#6d5a4c', 'Train my team step by step, with a check at the end. They need to learn '],
  onboard: [['Team', 'Onboarding'], '#ffffff', 'presenter', [1.05, 0, 0], '#4a4034', 'Welcome new people, show them who to ask and what to do on the first day. They are joining '],
  policy: [['Policy', 'Explainer'], '#ffffff', 'cleanup', [1.1, 0, 0], '#1d2433', 'Explain a rule at work in simple words: what changes, for whom and from when. The rule is '],
  skills: [['Skills', 'Refresher'], '#ffffff', 'captions', [1, 0, 0], '#4a2f20', 'Refresh something people learned some time ago, with three questions. The subject is '],
  update: [['Internal', 'Update'], '#ffffff', 'ocean', [1, 0, 0], '#0d3b47', 'Make a one minute update for my team: what is done, what is next. This week: '],
  ads: [['Ads &', 'Promo'], '#f9fdcf', 'coffee', [1.6, 18, 0], '#6a3a1c', 'Make a short ad with a strong first line and one clear offer. The product is '],
  podcast: [['Video', 'Podcast'], '#f4ece1', 'podcast', [1.1, 0, 0], '#120f14', ''],
  market: [['Market', 'Updates'], '#1f1b1c', 'translate', [1, 0, 0], '#dfe6df', 'Sum up how prices of homes moved in one area, and what it means for sellers. The area is '],
  hosted: [['Hosted', 'Home Tour'], '#1f1b1c', 'maker', [1.2, -4, 0], '#e3d8cc', 'Walk through a home room by room, as a friendly host. The home has '],
  listing: [['Listing', 'Spotlight'], '#1f1b1c', 'coffee', [1.55, -26, 0], '#e9dfd2', 'Present one home in thirty seconds: place, rooms, price and how to visit. The home: '],
  cinema: [['Cinematic', 'Home Tour'], '#1f1b1c', 'cinematic', [1.1, 0, 0], '#d9b58d', 'Show a home in slow, calm pictures with few words. The home is '],
  meet: [['Meet', 'the Agent'], '#1f1b1c', 'presenter', [1.35, -14, 4], '#e8ddcf', 'Introduce me as an estate agent: how I work and why people call me. My name is '],
} satisfies Record<string, Card>;
const ROWS: Array<{ tab: string; title: string; icon: LucideIcon; cards: Array<keyof typeof CARDS> }> = [
  { tab: 'Personal Brand', title: 'Grow your personal brand', icon: Rocket, cards: ['tips', 'expert', 'school', 'course', 'news', 'sales'] },
  { tab: 'Lessons and demos', title: 'Make lessons that people keep', icon: Lightbulb, cards: ['course', 'micro', 'training', 'school', 'expert', 'tips'] },
  { tab: 'Corporate Training', title: 'Turn know-how into training', icon: GraduationCap, cards: ['training', 'course', 'onboard', 'policy', 'skills', 'update'] },
  { tab: 'Creator Channels', title: 'Make videos for your channel', icon: Clapperboard, cards: ['ads', 'school', 'expert', 'tips', 'news', 'podcast'] },
  { tab: 'Property tours', title: 'Show homes in better videos', icon: House, cards: ['market', 'hosted', 'listing', 'cinema', 'meet'] },
];
export function Rows({ onIdea }: { onIdea: (idea: string) => void }) {
  const [tab, setTab] = useState('For You');
  const card = (id: keyof typeof CARDS) => {
    const [name, ink, of, [zoom, x, y], wash, idea] = CARDS[id] as Card; const label = name.join(' '); const action = idea ? 'Create yours' : 'Open podcast'; const style = { color: ink, '--wash': wash } as object;
    const inside = <><Photo of={of} style={{ scale: String(zoom), translate: `${-x}% ${y}%` }} /><b>{name[0]}{name[1] ? <><br />{name[1]}</> : null}</b><span>{action}<ArrowRight size={14} aria-hidden="true" /></span></>;
    return idea ? <button key={id} type="button" style={style} aria-label={`${label}, ${action}`} onClick={() => onIdea(idea)}>{inside}</button> : <a key={id} href="#/podcast" style={style} aria-label={`${label}, ${action}`}>{inside}</a>;
  };
  // The bar stays in sight for the first group, then it leaves with it.
  const [first, ...rest] = ROWS.filter((r) => tab === 'For You' || r.tab === tab).map(({ title, icon: Icon, cards }) => <section key={title} className="ag-row"><h2><Icon size={22} aria-hidden="true" />{title}</h2><div>{cards.map(card)}</div></section>);
  return <><div className="ag-start"><div className="ag-tabs" role="group" aria-label="Subject">{['For You', ...ROWS.map((r) => r.tab)].map((t) => <button key={t} type="button" aria-pressed={t === tab} onClick={() => setTab(t)}>{t}</button>)}</div>{first}</div>{rest}</>;
}

import MiniSearch from 'minisearch';
import { questions } from './player.ts';

export interface LiveSettings {
  presenter: string;
  voice: string;
  greeting: string;
  notes: string;
  video: boolean;
  faceId: string;
  conversational: boolean;
  head?: File;
  photo?: File;
  camera?: 'head' | 'upper' | 'full';
  mood?: 'neutral' | 'happy';
  body?: 'F' | 'M';
}
export const blank: LiveSettings = {
  presenter: 'Sage', voice: 'af_heart', greeting: '', notes: '', video: false, faceId: '', conversational: false,
};
export const example = {
  greeting: 'Welcome to our print workshop. What would you like to know?',
  notes: [
    'Opening hours | The workshop opens at ten and closes at five, Tuesday through Saturday.',
    'Classes and bookings | You can book a beginner class at the front desk or by phone.',
    'Supplies | We provide paper, ink and aprons. Bring a sketch if you like.',
  ].join('\n'),
};

const filler = new Set('a am an and are at be can could did do does for have how i if in is it me my of on please should tell that the their there they this to what when where which who will with would you your'.split(' '));

export function knowledge(notes: string) {
  const rows = questions(notes);
  const topics = new Map(rows.map(row => [row.topic.toLowerCase(), row]));
  if (topics.size !== rows.length) throw Error('Use a different topic for each answer.');
  if (rows.some(row => row.topic.length > 100 || row.answer.length > 500))
    throw Error('Keep each topic under 100 characters and each answer under 500.');
  const index = new MiniSearch({
    fields: ['topic', 'answer'],
    processTerm: word => filler.has(word.toLowerCase()) ? null : word.toLowerCase(),
    searchOptions: { boost: {topic: 4}, fuzzy: term => term.length > 4 ? .2 : false },
  });
  index.addAll(rows.map((row, id) => ({ ...row, id })));
  return {
    topics: rows.map(row => row.topic),
    match(question: string) {
      const exact = topics.get(question.trim().toLowerCase());
      if (exact) return exact;
      const first = index.search(question)[0];
      return first ? rows[first.id] : undefined;
    },
  };
}

export type Turn = { speaker: 'You' | 'Avatar'; text: string; interrupted?: boolean; latency?: number };
export function transcript(turns: Turn[]) {
  return turns.map(turn => turn.speaker + (turn.latency === undefined ? '' : ' (' + turn.latency + ' ms)')
    + (turn.interrupted ? ' [interrupted]' : '') + '\n' + turn.text).join('\n\n');
}

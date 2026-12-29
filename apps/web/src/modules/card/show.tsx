import { useMemo } from 'react';
import { useUrl } from '../common/files.tsx';
import { cardPage, questions } from './player.ts';

/** Run the same self-contained player that readers get in a downloaded card. */
export function Show() {
  const example = useMemo(() => cardPage({
    name: 'Jo',
    role: 'Pottery teacher',
    intro: 'Welcome to my workshop. Ask me about classes or tools.',
    img: new URL('./showcase/hero-studio.jpg', document.baseURI).href,
    email: '',
    faq: questions('Classes | We start with a pinch pot and finish with a hand-built mug.\nTools | The workshop supplies clay and tools. Bring an apron.'),
    videos: [],
  }), []);
  const url = useUrl(example);
  return <figure className="bc-show">
    <figcaption>Example card · Try a topic or type a question</figcaption>
    {url && <iframe title="Example profile card" sandbox="allow-scripts allow-forms" src={url} />}
  </figure>;
}

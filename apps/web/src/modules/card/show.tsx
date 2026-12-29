import { useEffect, useMemo, useRef } from 'react';
import { previewCard, questions, type Card } from './player.ts';

export function Preview({ card, label = 'Card preview' }: { card: Card; label?: string }) {
  const host = useRef<HTMLDivElement>(null);
  useEffect(() => previewCard(host.current!, card), [card]);
  return <div className="bc-preview" role="region" aria-label={label} ref={host}/>;
}

/** Use the builder's controls so the example also works under Studio's script policy. */
export function Show() {
  const example = useMemo<Card>(() => ({
    name: 'Jo',
    role: 'Pottery teacher',
    intro: 'Welcome to my workshop. Ask me about classes or tools.',
    img: new URL('./showcase/hero-studio.avif', document.baseURI).href,
    email: '',
    faq: questions('Classes | We start with a pinch pot and finish with a hand-built mug.\nTools | The workshop supplies clay and tools. Bring an apron.'),
    videos: [],
  }), []);
  return <figure className="bc-show">
    <figcaption>Example card · Try a topic or type a question</figcaption>
    <Preview card={example} label="Example profile card"/>
  </figure>;
}

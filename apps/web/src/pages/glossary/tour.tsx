import { Button, IconButton } from '@openheygen/ui-theme';
import { X } from 'lucide-react';
import { useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import { useDialog } from '../../shell/use-dialog.ts';

/** One stop. `at` is a selector for what to point at. When it finds several controls, the frame goes around all of them. */
interface Step { at: string; title: string; text: string }

const EMPTY: Step = { at: '.gt-note', title: 'Your terms', text: 'Terms are listed here from A to Z. Open one to write how it is said and how it is translated.' };
const FILLED: Step[] = [
  { at: '.gt-list button[aria-current]', title: 'Your terms', text: 'Terms are listed here from A to Z. Choose one to open its rules.' },
  { at: '.gd-tabs', title: 'Rules of a term', text: 'Write how the term is said, how it is translated, or that it stays as it is. Each rule can be for one language.' },
];
const steps = (hasOpenTerm: boolean): Step[] => [
  { at: '.gt-actions .btn-primary', title: 'Add a term', text: 'Start with a name or a word that should always be said or translated the same way.' },
  ...(hasOpenTerm ? FILLED : [EMPTY]),
  { at: '.gt-bar .pg-search, .gt-bar .pg-select', title: 'Find a term', text: 'Search for a word, or show only the terms with a certain rule or language.' },
  { at: '.gt-files', title: 'Import and export', text: 'Save your terms as a file, or add the terms from one. Videos and translations do not use the glossary yet.' },
];

/** Points at one part of the list after another. The page behind it cannot be pressed until the tour is closed. */
export function Tour({ open, hasOpenTerm, onClose }: { open: boolean; hasOpenTerm: boolean; onClose: () => void }) {
  const { ref } = useDialog(open, onClose); const title = useId();
  // This comes after useDialog, because nothing in a closed window can take the focus.
  useEffect(() => { if (open) ref.current?.querySelector<HTMLElement>('[data-focus]')?.focus({ preventScroll: true }); }, [open, ref]);
  return <dialog ref={ref} className="gt-tour" aria-labelledby={title} onClose={onClose} onClick={(e) => { if (!(e.target as Element).closest('.gt-tour-card')) onClose(); }}>
    {open ? <Stops titleId={title} steps={steps(hasOpenTerm)} onClose={onClose} /> : null}</dialog>;
}

const GAP = 12; const EDGE = 16; const RING = 6;
function Stops({ titleId, steps: list, onClose }: { titleId: string; steps: Step[]; onClose: () => void }) {
  const [at, setAt] = useState(0); const ring = useRef<HTMLDivElement>(null); const card = useRef<HTMLDivElement>(null); const next = useRef<HTMLButtonElement>(null);
  const step = list[Math.min(at, list.length - 1)]!; const last = at >= list.length - 1;
  useLayoutEffect(() => {
    const targets = [...document.querySelectorAll<HTMLElement>(step.at)];
    const place = () => {
      const r = ring.current; const c = card.current; if (!r || !c) return;
      const boxes = targets.map((t) => t.getBoundingClientRect());
      const top = Math.min(...boxes.map((b) => b.top)) - RING; const bottom = Math.max(...boxes.map((b) => b.bottom)) + RING;
      const left = Math.min(...boxes.map((b) => b.left)) - RING; const right = Math.max(...boxes.map((b) => b.right)) + RING;
      r.hidden = !boxes.length; if (!boxes.length) return;
      Object.assign(r.style, { top: `${top}px`, left: `${left}px`, width: `${right - left}px`, height: `${bottom - top}px` });
      const under = bottom + GAP; const fits = under + c.offsetHeight + EDGE <= innerHeight;
      const y = fits ? under : top - GAP - c.offsetHeight;
      c.style.top = `${Math.max(EDGE, Math.min(y, innerHeight - c.offsetHeight - EDGE))}px`;
      c.style.left = `${Math.max(EDGE, Math.min(left, document.documentElement.clientWidth - c.offsetWidth - EDGE))}px`;
    };
    targets[0]?.scrollIntoView({ block: 'center' }); place();
    const sizes = new ResizeObserver(place); for (const e of [...targets, card.current]) if (e) sizes.observe(e);
    addEventListener('resize', place); addEventListener('scroll', place, true);
    return () => { sizes.disconnect(); removeEventListener('resize', place); removeEventListener('scroll', place, true); };
  }, [step.at]);
  // The Back button goes away on the first step, so the focus moves on before it does.
  const back = () => { if (at === 1) next.current?.focus(); setAt(at - 1); };
  return <><div ref={ring} className="gt-tour-ring" aria-hidden="true" />
    <div ref={card} className="gt-tour-card"><div className="gt-tour-top"><span>Step {at + 1} of {list.length}</span><IconButton label="Close the tour" onClick={onClose}><X size={16} /></IconButton></div>
      <div aria-live="polite"><h2 id={titleId}>{step.title}</h2><p>{step.text}</p></div>
      <div className="gt-tour-foot">{at ? <Button variant="quiet" onClick={back}>Back</Button> : null}<button ref={next} type="button" data-focus className="btn btn-primary" onClick={() => (last ? onClose() : setAt(at + 1))}>{last ? 'Done' : 'Next'}</button></div></div></>;
}

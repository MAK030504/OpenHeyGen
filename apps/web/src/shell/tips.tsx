import { UserRound } from 'lucide-react';
import { useEffect, useRef } from 'react';

const GAP = 10; const NEAR = 3; const EDGE = 8;
/** One dark bubble for everything with data-tip, above it or on the side that data-side names. data-look='name' makes it a small name tag. It repeats words the element already has for a screen reader. */
export function Tips() {
  const tip = useRef<HTMLDivElement>(null);
  useEffect(() => {
    let on: Element | null = null;
    const hide = () => { on = null; if (tip.current) tip.current.dataset.on = ''; };
    const show = (e: Event) => {
      const next = e.target instanceof Element ? e.target.closest<HTMLElement>('[data-tip]') : null; const t = tip.current;
      if (next === on || !t) return; if (!next?.dataset.tip || (e.type === 'focusin' && !next.matches(':focus-visible'))) return hide();
      on = next; const right = next.dataset.side === 'right'; const small = next.dataset.look === 'name'; t.lastElementChild!.textContent = next.dataset.tip; t.dataset.look = next.dataset.look ?? ''; t.dataset.side = right ? 'right' : 'top';
      // Shown again each time, so that it lies above a window that opened in between.
      t.hidePopover(); t.showPopover(); const b = next.getBoundingClientRect(); const w = t.offsetWidth; const h = t.offsetHeight;
      const mid = b.left + b.width / 2; const left = right ? b.right + GAP + 7 : Math.max(EDGE, Math.min(mid - w / 2, innerWidth - w - EDGE));
      Object.assign(t.style, { left: `${left}px`, top: `${right ? b.top + b.height / 2 - h / 2 : b.top - h - (small ? NEAR : GAP)}px` }); t.style.setProperty('--at', `${mid - left}px`); t.dataset.on = 'yes';
    };
    const key = (e: KeyboardEvent) => { if (e.key === 'Escape') hide(); };
    addEventListener('pointerover', show); addEventListener('focusin', show); addEventListener('focusout', hide); addEventListener('pointerdown', hide); addEventListener('keydown', key); addEventListener('scroll', hide, true);
    return () => { removeEventListener('pointerover', show); removeEventListener('focusin', show); removeEventListener('focusout', hide); removeEventListener('pointerdown', hide); removeEventListener('keydown', key); removeEventListener('scroll', hide, true); };
  }, []);
  return <div ref={tip} popover="manual" className="sh-tip" data-on="" aria-hidden="true"><UserRound size={12} strokeWidth={2.4} /><span /></div>;
}

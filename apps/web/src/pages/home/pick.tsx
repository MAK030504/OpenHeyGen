import { Check } from 'lucide-react';
import { useEffect, useImperativeHandle, type Ref, useId, useRef, useState, type ReactNode } from 'react';
import { useLinger } from '../../shell/use-linger.ts';
import './pick.css';

const EDGE = 12; const LOW = 160;
/** A button with a small list under it, or above it: 'above' ends where the button ends, 'over' has the same middle. The browser's own popover layer handles Escape and outside clicks. */
export function Pick({ opener, label, className, trigger, width = 260, place: side = 'below', look = '', children }: { opener?:Ref<HTMLButtonElement>; label: string; className: string; trigger: ReactNode; width?: number; place?: 'below' | 'above' | 'over'; look?: string; children: (close: () => void) => ReactNode }) {
  const id = useId(); const button = useRef<HTMLButtonElement>(null); const panel = useRef<HTMLDivElement>(null); const [open, setOpen] = useState(false); const filled = useLinger(open);
  useImperativeHandle(opener,()=>button.current!,[]);
  const close = () => { panel.current?.hidePopover(); button.current?.focus(); };
  const place = () => {
    const b = button.current?.getBoundingClientRect(); const p = panel.current; if (!b || !p) return;
    const wide = Math.min(width, innerWidth - 2 * EDGE); const gap = side === 'over' ? 4 : 0;
    const up = side !== 'below' && b.top > LOW; p.style.setProperty('--way', up ? '1' : '-1');
    if (up) { const left = side === 'over' ? b.left + b.width / 2 - wide / 2 : b.right - wide; Object.assign(p.style, { width: `${wide}px`, left: `${Math.max(EDGE, Math.min(left, innerWidth - wide - EDGE))}px`, top: 'auto', bottom: `${innerHeight - b.top + gap}px`, maxHeight: `${b.top - gap - EDGE}px` }); return; }
    const room = innerHeight - b.bottom - 6 - EDGE;
    Object.assign(p.style, { width: `${wide}px`, left: `${Math.max(EDGE, Math.min(b.left, innerWidth - wide - EDGE))}px`, top: `${b.bottom + 6}px`, bottom: 'auto', maxHeight: `${Math.max(180, Math.min(340, room))}px` });
  };
  // A phone can finish scrolling the trigger into view after opening its menu.
  // Keep it anchored until the trigger leaves the viewport.
  useEffect(() => {
    if (!open) return;
    const reposition = (e:Event) => {
      if (panel.current?.contains(e.target as Node)) return;
      const bounds=button.current?.getBoundingClientRect();
      if (!bounds || bounds.bottom<=0 || bounds.top>=innerHeight || bounds.right<=0 || bounds.left>=innerWidth) {
        panel.current?.hidePopover();
      } else place();
    };
    addEventListener('scroll',reposition,true);
    addEventListener('resize',reposition);
    return ()=>{removeEventListener('scroll',reposition,true);removeEventListener('resize',reposition);};
  },[open,width,side]);
  return <><button ref={button} type="button" className={className} aria-label={label} title={label} aria-expanded={open} popoverTarget={id}>{trigger}</button>
    <div ref={panel} id={id} popover="auto" className={`menu hm-list ${look}`} role="group" aria-label={label} onBeforeToggle={(e) => { if (e.newState === 'open') { setOpen(true); place(); } }}
      onToggle={(e) => { if (e.newState === 'closed') setOpen(false); else panel.current?.querySelector<HTMLElement>('[aria-pressed=true], button, a')?.focus({ preventScroll: true }); }}>{filled ? children(close) : null}</div></>;
}
export function Row({ icon, title, text, on, tick, hint, disabled, onClick }: { icon?: ReactNode; /** Marks the current one, where the button does not show it. */ tick?: boolean; title: string; text?: string; on?: boolean; hint?: string; disabled?: boolean; onClick: () => void }) {
  return <button type="button" className="hm-row" aria-pressed={on} title={hint} disabled={disabled} onClick={onClick}>{icon}<span><b>{title}</b>{text ? <small>{text}</small> : null}</span>{on && tick ? <Check size={16} aria-hidden="true" /> : null}</button>;
}

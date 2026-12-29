import { Language, useT } from './language.ts';
import { BRAND, IconButton } from '@openheygen/ui-theme';
import { CodeXml, Menu, UserRoundPlus, WandSparkles, X } from 'lucide-react';
import { useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import { sections, type Section, type SectionId } from '../features.ts';
import { QuickFind } from './quick-find.tsx';
import { Assistant } from './assistant.tsx';
import { Bust, Fold } from './icons.tsx';
import { Mark, MarkColours } from './mark.tsx';
import { Panel, type Place } from './panel.tsx';
import { Preferences } from './preferences.tsx';
import { useDialog } from './use-dialog.ts';

/** On a phone the agent has the place of Brand, which moves to the menu at the bottom. */
const PHONE_SECTIONS = sections.map((s) => (s.id === 'brand' ? { ...s, label: 'Scene planner', icon: WandSparkles, page: 'agent', thin: undefined } : s));
interface RailProps { page: string; section: SectionId | undefined; /** Something has been made here before. */ settled: boolean; phone?: boolean; onNavigate?: () => void; /** Above the sections. */ top?: ReactNode; /** Moves the sections down. */ unfold?: ReactNode; /** Below the sections, which stay where they are. */ low?: ReactNode }
function Rail({ page, section, settled, phone = false, onNavigate, top, unfold, low }: RailProps) {
  const t = useT();
  const [menu, setMenu] = useState(false); const shown = phone ? PHONE_SECTIONS : sections;
  const current = phone && page === 'agent' ? 'brand' : phone && section === 'brand' ? undefined : section;
  return <div className="sh-rail"><MarkColours />{top}
    <nav aria-label={t('Main')}>{unfold}<ul>{shown.map((s, i) => <li key={s.id} className={i && s.group !== shown[i - 1]!.group ? 'sh-apart' : undefined}>
      <a className="sh-tile" data-section={s.id} href={`#/${s.page}`} aria-current={s.id !== current ? undefined : s.page === page ? 'page' : 'true'} onClick={!s.title || s.page === 'agent' ? onNavigate : undefined}><i>{s.id === 'home' ? <Mark size={28} /> : <s.icon size={24} strokeWidth={s.thin ? 1.85 : 2} aria-hidden="true" />}</i>{t(s.label)}</a></li>)}</ul></nav>{low}
    <div className="sh-foot">{!phone && <QuickFind/>}{settled && !phone ? <>
      <a href="#/projects?code=1" className="icon-btn" aria-label={t('Make videos from code')}><CodeXml size={22} aria-hidden="true" /></a>
      <a href="#/projects?invite=1" className="icon-btn" aria-label={t('Invite people')}><UserRoundPlus size={21} aria-hidden="true" /></a></> : null}
      <button type="button" className="sh-me" aria-haspopup="dialog" aria-label={t('Preferences')} data-tip={t('Preferences')} data-side="right" onClick={() => setMenu(true)}><Bust size={18} strokeWidth={2.1} aria-hidden="true" /></button></div>
    <dialog className="sh-menu" aria-label={t('Preferences')} {...useDialog(menu, () => setMenu(false))}>{menu ? <Preferences phone={phone} onNavigate={() => { setMenu(false); onNavigate?.(); }} /> : null}</dialog>
  </div>;
}
/** The icon rail, with the second panel of the current section joined to it. */
export function Sidebar({ page, id, section, settled, open, still, onToggle }: Place & { section: Section | undefined; settled: boolean; open: boolean; /** The rail alone is the normal state here, so the button that opens the panel may not move it. */ still: boolean; onToggle: () => void }) {
  const t = useT();
  const locale = useContext(Language);
  const panel = section?.title ? section : null;
  // The button that was pressed goes away with the panel, so the one that undoes it takes the focus.
  const side = useRef<HTMLElement>(null); const pressed = useRef(false);
  const toggle = () => { pressed.current = true; onToggle(); };
  useEffect(() => {
    if (!pressed.current) return;
    pressed.current = false;
    const target = side.current?.querySelector<HTMLElement>(open ? '.sh-panel-head .sh-toggle' : '.sh-unfold .sh-toggle');
    if (!target) return;
    target.focus({ preventScroll:true });
    // When expanding a previously hidden panel Chrome may still be applying its visibility transition.
    if (document.activeElement === target) return;
    const next = requestAnimationFrame(() => {
      if (document.activeElement === document.body || side.current?.contains(document.activeElement)) target.focus({ preventScroll:true });
    });
    return () => cancelAnimationFrame(next);
  }, [open]);
  const button = (label: string) => <button type="button" aria-label={locale === 'en' ? `${label} the ${panel?.title} menu` : `${t(label + ' menu')} · ${t(panel?.title ?? '')}`} className="icon-btn sh-toggle" onClick={toggle}><Fold size={18} strokeWidth={1.6} aria-hidden="true" /></button>;
  return <aside ref={side} className={`sh-side ${panel && open ? 'sh-open' : ''}`}>
    <Rail page={page} section={section?.id} settled={settled} {...panel && { [still ? 'low' : 'unfold']: <div className={`sh-unfold ${still ? 'sh-low' : ''}`} inert={open}>{button('Show')}</div> }} />
    {panel ? <Panel key={panel.id} section={panel} page={page} id={id} hidden={!open} head={<div className="sh-panel-head" inert={!open}><h2>{t(panel.title ?? '')}</h2>{button('Hide')}</div>} /> : null}
  </aside>;
}

/** Phones: a bar on top, and the rail with its panel in a drawer. */
export function TopBar({ onMenu, children }: { onMenu: () => void; children: ReactNode }) {
  const t = useT();
  return <header className="sh-top">
    <IconButton label={t('Open menu')} outlined aria-haspopup="dialog" onClick={onMenu}><Menu size={18} aria-hidden="true" /></IconButton>
    <a className="sh-home" href="#/home" aria-label={`${BRAND.name}, ${t('Home')}`}><Mark size={28} /></a>
    <QuickFind/>{children}
  </header>;
}
/** Choosing a section shows its panel and stays open, so its other pages are one tap away. */
export function Drawer({ open, onClose, page, id, section, settled }: Place & { section: Section | undefined; settled: boolean; open: boolean; onClose: () => void }) {
  const t = useT();
  return <dialog className="sh-drawer" aria-label={t('Menu')} {...useDialog(open, onClose)}>{open ? <div className="sh-drawer-in">
    <Rail page={page} section={section?.id} settled={settled} phone onNavigate={onClose} top={<IconButton label={t('Close menu')} onClick={onClose}><X size={16} aria-hidden="true" /></IconButton>} />
    {section ? <Panel section={section} page={page} id={id} phone onNavigate={onClose} head={<><Assistant onNavigate={onClose} /><div className="sh-panel-head"><h2>{t(section.phoneTitle ?? (section.id === 'home' ? 'Create' : section.title ?? ''))}</h2></div></>} /> : <div className="sh-panel"><Assistant onNavigate={onClose} /></div>}
  </div> : null}</dialog>;
}

import { useT } from '../../shell/language.ts';
import { ArrowRight, AudioLines, Check, CircleUserRound, LockKeyhole, Video, type LucideIcon } from 'lucide-react';
import { useProgress } from './progress.ts';

interface Step { title: string; short: string; hint: string; icon: LucideIcon; done: boolean; /** Where it is done. Without one it starts a video. */ href?: string; /** Where the result is, once done. */ result: { label: string; href: string }; /** Why it cannot be done yet. */ locked?: string | false }
/** The way to a first video. The next step to do is the wide card. */
export function Steps({ busy, onCreate }: { busy: boolean; onCreate: () => void }) {
  const t = useT();
  const progress = useProgress();
  if (!progress) return <div className="hm-steps hm-wait" aria-hidden="true" />;
  const steps: Step[] = [
    { title: 'Choose your presenter', short: 'Add a portrait', hint: 'Start with one photo', icon: CircleUserRound, done: progress.avatar, href: '#/avatars?new=1', result: { label: 'Avatars', href: '#/avatars' } },
    { title: 'Listen and pick a voice', short: 'Pick a voice', hint: 'Listen to a sample', icon: AudioLines, done: progress.voice, href: '#/voices', result: { label: 'Voices', href: '#/voices' } },
    { title: 'Open your first scene', short: 'New video', hint: 'Starts from a script', icon: Video, done: progress.video, result: { label: 'Projects', href: '#/projects' }, locked: !progress.avatar && 'Add an avatar first, then make a video' },
  ];
  const next = steps.findIndex((s) => !s.done);
  return <ol className="hm-steps" aria-label={t('Steps to your first video')} data-next={next + 1}>{steps.map((s, i) => i === next ? <li key={s.title} className="hm-wide" aria-current="step">
    <Petals /><span className="hm-emblem" aria-hidden="true"><s.icon size={96} strokeWidth={1.7} /><s.icon size={96} strokeWidth={1.1} /></span>
    <div><p>{t('Step')} {i + 1}</p><h2>{t(s.title)}</h2><span className="hm-hint">{t(s.hint)}</span></div>
    {s.href ? <a className="hm-glass" href={s.href}>{t('Continue')}</a> : <button type="button" className="hm-glass" disabled={busy} onClick={onCreate}>{t('Continue')}</button>}
  </li> : <li key={s.title} className="hm-step">{i === 1 ? <Listen /> : <s.icon className="hm-ghost" size={80} aria-hidden="true" />}<p>{t('Step')} {i + 1}{s.done ? <span className="sr-only"> ({t('done')})</span> : null}</p>
    {s.done ? <a className="hm-do" href={s.result.href}>{t(s.result.label)}<Check size={14} aria-hidden="true" /></a>
      : s.locked ? <span className="hm-do hm-locked" data-tip={t(s.locked)}>{t(s.short)}<LockKeyhole size={14} aria-hidden="true" /><span className="sr-only">. {t(s.locked)}</span></span>
        : s.href ? <a className="hm-do" href={s.href}>{t(s.short)}<ArrowRight size={14} aria-hidden="true" /></a>
          : <button type="button" className="hm-do" disabled={busy} onClick={onCreate}>{t(s.short)}<ArrowRight size={14} aria-hidden="true" /></button>}
  </li>)}</ol>;
}
/** Five blades around a middle, like a lens closing, thick enough to have a lit edge. They turn, tilt and drift behind the button, each at its own pace. */
const BLADE = 'M22-3 116-45 103 48Z';
const COLOURS = [['#fda1ff', '#97c5ff'], ['#4fdb5e', '#00cdc2'], ['#b78efa', '#97c5ff'], ['#3ce6ac', '#00e3ff'], ['#97c5ff', '#fda1ff']] as const;
const DEEP = 7;
function Petals() {
  return <div className="hm-petals" aria-hidden="true"><i><i><i>{Array.from({ length: DEEP }, (_, n) => { const top = n === DEEP - 1; return <svg key={n} viewBox="-118 -118 236 236" style={{ transform: `translateZ(${(n - DEEP + 1) * 1.17}px)` }} strokeLinejoin="round">
    {top ? <defs>{COLOURS.map(([a, b], c) => <linearGradient key={c} id={`hm-blade-${c}`} x1="0" y1="0" x2="1" y2="1"><stop offset=".1" stopColor={a} /><stop offset=".8" stopColor={b} /></linearGradient>)}</defs> : null}
    {COLOURS.map((_c, c) => { const paint = `url(#hm-blade-${c})`; return <g key={c} transform={`rotate(${c * 72 + 18})`}><path d={BLADE} fill="none" stroke={paint} strokeWidth="22" /><path d={BLADE} fill="none" stroke={top ? '#fff' : '#14142d'} strokeOpacity={top ? 0.45 : 0.22} strokeWidth="22" />{top ? <path d={BLADE} fill={paint} stroke={paint} strokeWidth="20" /> : null}</g>; })}</svg>; })}</i></i></i></div>;
}
/** A turning arrow of dashes around a play mark, for the step that is about listening. */
function Listen() { return <svg className="hm-ghost" width={80} height={80} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true"><path d="M12 2.5a9.5 9.5 0 0 0 0 19" /><path d="M16.2 3.500l.9.5M20.3 7.2l.5.9M21.5 11.5v1M20.8 15.9l-.5.9M17.100 20l-.9.5" /><path d="M10 8.5v7l5.5-3.5z" fill="currentColor" stroke="none" /></svg>; }

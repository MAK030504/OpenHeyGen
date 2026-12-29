/** A looping example: a row of cards, the page behind the middle one, then the call that starts from it. The person on them is a placeholder. */
import { Globe, Keyboard, Mic, Pause, Phone, Play, Share2, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useMedia } from '../../shell/use-media.ts';
import { Pic } from '../common/parts.tsx';

const LOOKS = ['cream', 'black', 'glow', 'navy', 'blue', 'sage'] as const; type Look = (typeof LOOKS)[number];
const PHASES = [['row', 2800], ['page', 5400], ['call', 5800]] as const;
const ANSWER = "Hi, I'm the avatar on this card. I can answer your questions about my work, or pass on your message to the person …";

function Card({ look }: { look: Look }) {
  return <div className="bc-card" data-look={look}><div className="bc-face"><Pic of="presenter" at="49% 26%" zoom={1.2} /></div><span className="bc-tag"><i />Personal Avatar</span>
    <b className="bc-name">Your Name</b><span className="bc-role">Your job · Your company</span><span className="bc-city">Your city</span><span className="bc-mail">you@example.com</span><span className="bc-links"><Globe size={17} /><Share2 size={17} /></span>
    <span className="bc-talk"><i />Talk to my Personal Avatar</span></div>;
}
function Call({ on }: { on: boolean }) {
  return <div className="bc-call"><span className="bc-live"><i />Live</span><span className="bc-x"><X size={12} /></span><div className="bc-glow" /><div className="bc-ring" /><div className="bc-talking"><Pic of="presenter" at="49% 26%" zoom={1.2} /></div>
    <b>Your Name</b><small>Personal Avatar · Your job</small><em>{on ? 'Speaking' : 'Listening'}</em><p>{ANSWER.split(' ').map((w, i) => <span key={i} style={{ animationDelay: `${.9 + i * .13}s` }}>{w} </span>)}</p>
    <div className="bc-keys"><i><Mic size={18} /></i><i><Keyboard size={18} /></i><i><Phone size={22} /></i></div></div>;
}
const Mark = ({ n, children }: { n: string; children: string }) => <span className="bc-mark">{n}<i />{children}</span>;
function Site({ look }: { look: Look }) {
  return <div className="bc-window"><div className="bc-bar"><i /><i /><i /><span>your-site.example/card/your-name</span></div><div className="bc-site" data-look={look}><div><Card look={look} />
    <div className="bc-about"><Mark n="01">About</Mark><h4>One clear line about what you do</h4><dl>{[['Your years', 'how long you have been doing this work'], ['Your places', 'the towns and people you work for'], ['Your start', 'where it all began']].map(([t, d]) => <div key={t}><dt>{t}</dt><dd>{d}</dd></div>)}</dl>
      <p>A few sentences in your own words. Say what you do every day, who comes to you and what you care about. The avatar reads this text too, and uses it when somebody asks a question.</p><small>Your Name, Your job, Your company</small><Mark n="02">Work</Mark><h5>A recent project</h5><div className="bc-work"><Pic of="coffee" /></div></div></div></div></div>;
}
export function Show() {
  const [now, setNow] = useState(0); const [phase, setPhase] = useState(0); const [stopped, setStopped] = useState(false); const still = useMedia('(prefers-reduced-motion: reduce)'); const run = !stopped && !still;
  useEffect(() => {
    if (!run) return;
    const t = setTimeout(() => { if (phase === PHASES.length - 1) setNow((n) => (n + 1) % LOOKS.length); setPhase((p) => (p + 1) % PHASES.length); }, PHASES[phase]![1]);
    return () => clearTimeout(t);
  }, [run, phase, now]);
  const name = PHASES[phase]![0]; const place = (i: number) => ['mid', 'right', 'back', 'back', 'back', 'left'][(i - now + LOOKS.length) % LOOKS.length];
  return <div className="bc-show" data-phase={name}><div className="bc-stage" role="img" aria-label="Example: three cards side by side. The middle one opens as a web page, then as a call with the avatar on it.">
    {LOOKS.map((look, i) => <div key={look} className="bc-spot" data-place={place(i)}><div className="bc-turn"><Card look={look} />{place(i) === 'mid' ? <Call key={name} on={name === 'call'} /> : null}</div></div>)}<Site look={LOOKS[now]!} /></div>
    {still ? null : <button type="button" className="icon-btn outlined bc-stop" aria-label={stopped ? 'Play the example' : 'Pause the example'} onClick={() => setStopped(!stopped)}>{stopped ? <Play size={16} aria-hidden="true" /> : <Pause size={16} aria-hidden="true" />}</button>}</div>;
}

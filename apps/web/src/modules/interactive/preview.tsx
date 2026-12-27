/** The same choices the downloaded page offers. The app's own rules do not let it run that page's script inside itself. */
import { Button } from '@openheygen/ui-theme';
import { useState } from 'react';
import type { Screen } from './page.ts';

export function Preview({ screens }: { screens: Screen[] }) {
  const [{ at, turn }, setAt] = useState({ at: 0, turn: 0 }); const [ended, setEnded] = useState(false);
  const show = (next: number) => { setEnded(false); setAt({ at: next, turn: turn + 1 }); };
  const screen = screens[at]!;
  return <div className="iv-preview">
    <video key={turn} src={screen.video} aria-label={screen.name} controls playsInline autoPlay={turn > 0} onPlay={() => setEnded(false)} onEnded={() => setEnded(true)} />
    <div>{ended ? <>{screen.choices.map((c, i) => <Button key={i} variant="primary" onClick={() => show(c.to)}>{c.label}</Button>)}
      <Button onClick={() => show(at)}>Watch again</Button>{at !== 0 ? <Button onClick={() => show(0)}>Start over</Button> : null}</> : <p className="small muted">The buttons appear when the video ends.</p>}</div>
  </div>;
}

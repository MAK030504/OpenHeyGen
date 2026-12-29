import { useState } from 'react';
import { useRoute } from '../../router.ts';
import { LiveAvatar } from './live.tsx';
import { CreateCard } from './create.tsx';
import { BackToApps, useTitle } from '../frame.tsx';
import { Show } from './show.tsx';
import './card.css';

export default function CardScreen() {
  if (useRoute().query.has('live')) return <LiveAvatar />;
  return <BusinessCard />;
}

function BusinessCard() {
  useTitle('AI Business Card');const [open,show]=useState(false);
  return <div className="af md bc"><BackToApps /><div className="bc-shapes" aria-hidden="true"><i /><i /><i /><i /></div>
    <h1>Your card, ready to&nbsp;answer&nbsp;people</h1><p className="bc-sub">Make a shareable card with a spoken greeting, your answers to common questions and optional email messages.</p>
    <a className="btn" href="#/card?live=1">Talk to a live avatar</a>
    <button onClick={()=>show(true)} className="md-dark bc-go">Build my profile card</button>{open?<CreateCard close={()=>show(false)}/>:null}
    <p className="bc-sub">Your card opens as an HTML file. Share or host it yourself when ready. No public page is created here.</p>
    <Show />
  </div>;
}

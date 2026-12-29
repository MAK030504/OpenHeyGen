/** One avatar, one described shot and a few choices for the camera. The original is closed to guests, so this follows the pattern of the other apps. */
import { Clapperboard, Ratio, Sun, Timer, UserRound, Video } from 'lucide-react';
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import type { Aspect } from '@openheygen/contracts';
import { ChooseAvatar } from '../../pages/batch/choose.tsx';
import { useApp, useAssetUrl, useCollection } from '../../services.tsx';
import { checkPermission, hasConsent, permitted } from '@openheygen/studio-core';
import { animatePortrait, animationReady } from '../../pages/avatars/animation.ts';
import { ReviewSharing } from '../../pages/avatars/permissions.tsx';
import {movie} from '../common/convert.ts';
import {useRender} from '../common/files.tsx';
import { Drop } from '../common/float.tsx';
import { Halo, Pic, type PicName } from '../common/parts.tsx';
import { AppPage } from '../frame.tsx';
import './cinematic.css';

const MOVES = ['Still camera', 'Slow push in', 'Slow pull back', 'Circular pan', 'Pan across', 'Handheld']; const LIGHTS = ['Natural light', 'Golden evening', 'Soft window', 'Neon night', 'Studio spot'];
const SHOTS: Array<{ name: string; pic: PicName; at: string; zoom: number; move: string; light: string; text: string }> = [
  { name: 'Quiet close-up', pic: 'presenter', at: '49% 30%', zoom: 1.7, move: 'Slow push in', light: 'Soft window', text: 'A close view of the face in a calm room, plants out of focus behind, looking straight into the camera.' },
  { name: 'Workshop walk', pic: 'maker', at: '50% 30%', zoom: 1.05, move: 'Handheld', light: 'Golden evening', text: 'Walking through a brick workshop with tall windows, pointing at the work on the bench while talking.' },
  { name: 'Deep blue', pic: 'ocean', at: '60% 50%', zoom: 1.1, move: 'Circular pan', light: 'Natural light', text: 'Under water beside a small submarine, large jellyfish drifting past, thin rays of light from above.' },
  { name: 'Morning table', pic: 'coffee', at: '40% 50%', zoom: 1.15, move: 'Pan across', light: 'Golden evening', text: 'At a wooden table in the morning sun, a cup of coffee in front, the camera glides from left to right.' },
  { name: 'Dark stage', pic: 'lens', at: '50% 50%', zoom: 1.1, move: 'Slow pull back', light: 'Studio spot', text: 'Alone on a dark stage in two beams of cold light, thin smoke in the air, the camera moves slowly away.' },
  { name: 'Wide loft', pic: 'maker', at: '80% 60%', zoom: 1.4, move: 'Still camera', light: 'Soft window', text: 'Small in a wide loft with old beams, light from the side, plenty of quiet space around the person.' },
];
const Chip = ({ icon, children }: { icon: ReactNode; children: ReactNode }) => <div className="cs-chip">{icon}{children}</div>;

export default function CinematicScreen() {
  const [text, setText] = useState(''); const [move, setMove] = useState(MOVES[1]!); const [light, setLight] = useState(LIGHTS[0]!); const [shape, setShape] = useState<Aspect>('16:9'); const field = useRef<HTMLTextAreaElement>(null);
  const [localLength, setLocalLength] = useState('5 sec');
  const [paidLength, setPaidLength] = useState('5 sec');
  const [link, setLink] = useState('');
  const avatars=useCollection('avatars')?.filter(hasConsent)??[],[id,setId]=useState(''),[choose,show]=useState(false);
  const person=avatars.find(a=>a.id===id),app=useApp(),[online,enable]=useState(false);
  const thumbnail = useAssetUrl(person?.photoAssetId);
  const length = online ? paidLength : localLength;
  const revision = useMemo(() => ({id, photo:person?.photoAssetId, permission:person?.consent.attestedAt, online, text, move, light, shape, length}),
    [id, person?.photoAssetId, person?.consent.attestedAt, online, text, move, light, shape, length]);
  const job = useRender('Last camera shot', revision);
  useEffect(() => { setLink(''); }, [revision]);
  const ready = animationReady(app);
  const canShare = !!person && permitted(person, 'share') && permitted(person, 'derive');
  const make=()=>job.render(async(signal,progress,report)=>{
    if (!person) throw Error('Choose an avatar with confirmed permission.');
    if (online) {
      if(!confirm('Confirm that this original character or authorized portrait can be animated and is not a public figure or protected character.'))throw Error('Permission required.');
      setLink('');
      return animatePortrait(app, person, {
        prompt: [text.trim(), move, light].join('. '), aspect: shape, seconds: parseInt(length),
      }, signal, report, setLink);
    }
    const photo = await app.store.assets.get(person.photoAssetId);
    if (!photo) throw Error('Choose another portrait. The original file is missing.');
    await checkPermission(app.store, person);
    signal.throwIfAborted();
    const pic=await createImageBitmap(photo.blob);
    const w=shape==='16:9'?1280:720,h=shape==='9:16'?1280:720;
    try{return await movie(w,h,parseInt(length),(g,t)=>{
      if (light !== LIGHTS[0] && !('filter' in g)) throw Error('Choose Natural light or open this tool in Chrome for lighting effects.');
      const m=MOVES.indexOf(move),k=Math.max(w/pic.width,h/pic.height)*(1+(m===1?t*.2:m===2?(1-t)*.2:m>=3?.24:0));
      const x=(w-pic.width*k)/2+(m===3?Math.sin(t*6.28)*w*.08:m===4?(t-.5)*w*.2:m===5?Math.sin(t*34)*w*.009:0);
      const y=(h-pic.height*k)/2+(m===3?Math.cos(t*6.28)*h*.07:m===5?Math.sin(t*21)*h*.009:0);
      g.filter=['none','sepia(.5) brightness(1.1)','brightness(1.1) contrast(.92)','hue-rotate(220deg) contrast(1.45)','contrast(1.3) saturate(.65)'][LIGHTS.indexOf(light)]!;
      g.fillStyle='#171717';g.fillRect(0,0,w,h);g.drawImage(pic,x,y,pic.width*k,pic.height*k);
    },signal,progress)}finally{pic.close()}
  });
  const use = (s: (typeof SHOTS)[number]) => { setText(s.text); setMove(s.move); setLight(s.light); scrollTo({ top: 0, behavior: 'smooth' }); field.current?.focus({ preventScroll: true }); };
  return <AppPage title="Camera moves" className="md"><p className="md-sub">Create a silent clip from a portrait with camera movement and lighting.</p><Halo y={300} turn={.3} />
    <section className="md-cardglass cs-card" aria-label="Your shot" inert={job.busy}>
      <div className="cs-top">
        <button onClick={()=>show(true)} className="cs-avatar">
          {thumbnail ? <img src={thumbnail} width={74} height={74} alt="" style={{objectFit:'cover',borderRadius:12}}/> : <i><UserRound size={14} aria-hidden="true" /></i>}
          {person?.name??'Add avatar'}
        </button>
        {choose && <ChooseAvatar open avatars={avatars} used={[]} initialPublic={!avatars.length} onPick={v=>{setId(v);show(false)}} onClose={()=>show(false)}/>}
        <div>
          <label><input type="checkbox" checked={online} onChange={e=>enable(e.target.checked)}/> Animate from a description with fal (paid)</label>
          {online ? <>
            <p className="mg-hint">fal receives your portrait and description after confirmation. Your account pays for each clip.</p>
            {!ready && <p><a href="#/settings?stage=image&advanced=1">Connect fal in AI Sources</a> to generate a shot.</p>}
            {person && !canShare && <ReviewSharing avatar={person} />}
            <textarea ref={field} aria-label="Describe the shot" maxLength={1950} placeholder="Describe the place and what the person does." value={text} onChange={(e) => setText(e.target.value)} />
          </> : <p className="mg-hint">Your portrait stays still. Choose a camera path and lighting filter, or use an example below to apply its settings. The clip is made on this device.</p>}
        </div>
      </div>
      <div className="cs-foot">
        <Chip icon={<Video size={14} aria-hidden="true" />}><Drop label="Camera" value={move} options={MOVES} onChange={setMove} /></Chip>
        <Chip icon={<Sun size={14} aria-hidden="true" />}><Drop label="Light" value={light} options={LIGHTS} onChange={setLight} /></Chip>
        <Chip icon={<Ratio size={14} aria-hidden="true" />}><Drop label="Shape" value={shape} options={['16:9', '9:16', '1:1']} onChange={value=>setShape(value as Aspect)} /></Chip>
        <Chip icon={<Timer size={14} aria-hidden="true" />}><Drop label="Length" value={length} options={online ? ['3 sec', '5 sec', '8 sec', '10 sec'] : ['5 sec', '10 sec', '15 sec']} onChange={online ? setPaidLength : setLocalLength} /></Chip>
        <button className="md-rim" disabled={job.busy || !person || (online && (!ready || !canShare || !text.trim()))} onClick={()=>void make()}>
          <span><Clapperboard size={16} aria-hidden="true" />{online ? 'Generate with fal' : 'Export clip'}</span>
        </button>
      </div>
    </section>
    {job.status}
    {link && <a href={link} target="_blank" rel="noreferrer">Open the last fal clip</a>}
    <h2 className="cs-head">Try a shot</h2>
    <div className="cs-shots" inert={job.busy}>{SHOTS.map((s) => <article key={s.name}><button type="button" aria-label={`Use ${s.name}`} onClick={() => use(s)}><Pic of={s.pic} at={s.at} zoom={s.zoom} /><small>{s.move}</small></button><footer><h3>{s.name}</h3><button type="button" className="md-btn" aria-label={`Use this shot: ${s.name}`} onClick={() => use(s)}>Use this shot</button></footer></article>)}</div>

  </AppPage>;
}

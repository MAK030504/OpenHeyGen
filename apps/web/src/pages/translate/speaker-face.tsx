import { Button, Modal, Notice } from '@openheygen/ui-theme';
import { useEffect, useRef, useState } from 'react';
import type { Media } from '../../modules/common/files.tsx';
import { withFrames } from '../../modules/common/media-input.ts';
import { useTask } from '../common/use-task.ts';
import type { DubCue } from './dubbing.ts';

/** This is a cue annotation for review, independent of any single-face animation service. */
export function SpeakerFace({ media, row, close, change }: {
  media: Media; row: DubCue; close: () => void; change: (point: DubCue['face']) => void;
}) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const [point, move] = useState(row.face);
  const {busy, run, error} = useTask();
  useEffect(() => {
    void run(({signal}) => withFrames(media, signal, async frame => {
      const element = await frame((row.start + row.end) / 2);
      const c = canvas.current;
      if (!c) return;
      const scale = Math.min(1, 900 / Math.max(media.width, media.height));
      c.width = Math.max(1,Math.round(media.width * scale));
      c.height = Math.max(1,Math.round(media.height * scale));
      c.getContext('2d')!.drawImage(element, 0, 0, c.width, c.height);
    }));
  }, [media, row, run]);
  return <Modal open title={'Face for ' + (row.speaker || 'this line')} onClose={close}>
    <div className="pg-stack">
      <p>Mark the speaker on this frame to help review the dub. Leave the frame unmarked for an offscreen voice.</p>
      <div style={{position:'relative',width:'100%',maxWidth: Math.min(540, 360 * media.width / media.height), alignSelf:'center'}}>
        <canvas ref={canvas} style={{display:'block',cursor:'crosshair',width:'100%'}}
          aria-label="Speaker frame" onClick={e=>{
            const box = e.currentTarget.getBoundingClientRect();
            move({x:(e.clientX - box.left)/box.width, y:(e.clientY - box.top)/box.height});
          }}/>
        {point && <i style={{position:'absolute',left:point.x*100+'%',top:point.y*100+'%',border:'3px solid white',
          pointerEvents:'none',borderRadius:'50%',width:25,height:25,boxShadow:'0 0 0 2px #151515',transform:'translate(-50%, -50%)'}}/>}
      </div>
      {(['x','y'] as const).map(key => <label key={key} className="pg-row">
        {key === 'x' ? 'Horizontal' : 'Vertical'}
        <input type="range" min={0} max={100} value={Math.round((point?.[key] ?? .5)*100)}
          onChange={e => move({...point ?? {x:.5,y:.5},[key]:Number(e.target.value)/100})}/>
      </label>)}
      {error && <Notice tone="danger">{error}</Notice>}
      <div className="pg-row">
        <Button onClick={() => change(undefined)}>Clear mark</Button>
        <Button variant="primary" disabled={!point || busy || !!error} onClick={() => change(point)}>Save face mark</Button>
      </div>
    </div>
  </Modal>;
}

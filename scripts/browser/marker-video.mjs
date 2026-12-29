import {readFile} from 'node:fs/promises';
import {addWebmDuration} from '../../packages/studio-core/src/webm.ts';
const wav=(await readFile(new URL('../../docs/local-runs/speech.wav',import.meta.url))).toString('base64');

// A square WebM with red handles, alternating green and blue frames, and local speech on green only.
// The source player is always muted. The exported waveform therefore comes from Studio's own mixer.
export async function sourceClip(page,withDuration=true){
  const raw=await page.evaluate(async wav=>{
    const canvas=document.createElement('canvas');
    canvas.width=canvas.height=256;
    const ctx=canvas.getContext('2d');
    const audio=new AudioContext();
    const scene=audio.createMediaStreamDestination();
    const src=audio.createBufferSource();
    src.buffer=await audio.decodeAudioData(Uint8Array.from(atob(wav),c=>c.charCodeAt(0)).buffer);
    src.connect(scene);
    const stream=canvas.captureStream(24);
    stream.addTrack(scene.stream.getAudioTracks()[0]);
    const capture=new MediaRecorder(stream,{mimeType:'video/webm;codecs=vp8,opus'});
    const chunks=[];
    capture.ondataavailable=e=>chunks.push(e.data);
    const done=new Promise(resolve=>{capture.onstop=resolve;});
    const start=performance.now();
    src.start(audio.currentTime+.5,.7,.55);
    capture.start();
    await new Promise(resolve=>{
      const next=()=>{
        const t=(performance.now()-start)/1000;
        ctx.fillStyle=t<.5 || t>1.7?'#e00000':t<1.1?'#00db00':'#0000e0';
        ctx.fillRect(0,0,256,256);
        if(t<2.2)requestAnimationFrame(next);
        else resolve();
      };
      next();
    });
    capture.stop();
    await done;
    stream.getTracks().forEach(t=>t.stop());
    await audio.close();
    const bytes=new Uint8Array(await new Blob(chunks).arrayBuffer());
    let binary='';
    for(let i=0;i<bytes.length;i+=24576)binary+=String.fromCharCode(...bytes.subarray(i,i+24576));
    return btoa(binary);
  },wav);
  const recording=new Blob([Buffer.from(raw,'base64')],{type:'video/webm'});
  const blob=withDuration?await addWebmDuration(recording,2.2):recording;
  return {name:'Markers.webm',mimeType:'video/webm',buffer:Buffer.from(await blob.arrayBuffer())};
}

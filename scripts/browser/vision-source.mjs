import {build} from 'vite';

export async function sampleClip(page) {
  const output=await build({
    configFile:false, logLevel:'error', define:{'process.env.NODE_ENV':JSON.stringify('production')},
    build:{write:false, lib:{entry:'scripts/browser/codec-exports.ts',name:'BrowserMedia',formats:['iife']}},
  });
  const code=output[0].output.find(chunk=>chunk.type==='chunk' && chunk.isEntry).code;
  await page.route('**/sample-codecs.js',route=>route.fulfill({contentType:'text/javascript',body:code}));
  await page.addScriptTag({url:'./sample-codecs.js'});
  const bytes=await page.evaluate(async()=>{
    const {inspect,convert}=window.BrowserMedia;
    const media=await inspect(await (await fetch('./showcase/postcard.mp4')).blob(),'Postcard');
    const clip=await convert(media,{width:160,height:96,start:.6,end:1.1,rate:8},new AbortController().signal,()=>{});
    return [...new Uint8Array(await clip.arrayBuffer())];
  });
  return {name:'Short postcard.webm',mimeType:'video/webm',buffer:Buffer.from(bytes)};
}

export async function verifyMovie(el) {
  const {inspect,inputTracks}=window.BrowserMedia;
  const media=await inspect(await (await fetch(el.src)).blob(),'Output');
  const {audio,frames}=await inputTracks(media,new AbortController().signal);
  return {width:media.width,height:media.height,seconds:media.seconds,frames:frames.length,
    audio:audio?.duration,speech:audio?.getChannelData(0).some(s=>Math.abs(s)>.01)};
}

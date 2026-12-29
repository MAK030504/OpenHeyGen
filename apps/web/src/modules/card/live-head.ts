import { estimateWords } from '@openheygen/studio-core';
import type { LiveSettings } from './live-context.ts';
import type { VideoSession } from './live-video.ts';

const exampleUrl = 'https://raw.githubusercontent.com/met4citizen/TalkingHead/46b32ee539c41eb7c6b41fcfc74ae030d1b800a7/avatars/mpfb.glb';
const exampleSize = 36_815_920;

// Fetch only on an explicit request. The example can then be saved with the room for offline use.
export async function downloadHead(signal: AbortSignal, report: (line: string) => void) {
  const response = await fetch(exampleUrl, {signal, credentials:'omit', referrerPolicy:'no-referrer'});
  if (!response.ok || !response.body) throw Error('Could not download the example. Check your connection or choose your own avatar.');
  const reader = response.body.getReader();
  const bytes = new Uint8Array(exampleSize);
  let size = 0;
  while (true) {
    const {value,done} = await reader.read();
    if (done) break;
    if (value.length + size > exampleSize) {
      await reader.cancel();
      throw Error('The example file has changed. Choose your own avatar.');
    }
    bytes.set(value,size);
    size += value.length;
    report('Downloading the example · ' + Math.floor(size * 100 / exampleSize) + '%');
  }
  const object = new Blob(['blob ' + size + '\0', bytes]);
  const hash = new Uint8Array(await crypto.subtle.digest('SHA-1', await object.arrayBuffer()));
  if (size !== exampleSize || Array.from(hash, x=>x.toString(16).padStart(2,'0')).join('') !== 'cd2ebbe1fe8bcbf3d5b2dfbf1262a7f76814e68f')
    throw Error('The example did not match its published file. Download it again.');
  return new File([bytes], 'Workshop.glb', {type:'model/gltf-binary'});
}

// A GLB can still reference external textures or buffers. Allow only embedded media.
export async function inspectHead(file: File) {
  if (file.size < 20 || file.size > 100 * 1024 * 1024) throw Error('Choose a 3D avatar under 100 MB.');
  const header = new DataView(await file.slice(0,20).arrayBuffer());
  const length = header.getUint32(12,true);
  if (header.getUint32(0,true) !== 0x46546c67 || header.getUint32(4,true) !== 2 ||
    header.getUint32(8,true) !== file.size || header.getUint32(16,true) !== 0x4e4f534a ||
    length > Math.min(file.size-20, 8*1024*1024)) throw Error('Choose a binary glTF 2 avatar with a .glb extension.');
  const json = await file.slice(20,20+length).text();
  let external = false;
  try {
    JSON.parse(json, (key,value: unknown) => {
      if (key === 'uri' && (typeof value !== 'string' || !value.startsWith('data:'))) external = true;
      return value;
    });
  } catch { throw Error('The 3D avatar could not be read. Export it again.'); }
  if (external) throw Error('Export your avatar with all textures and geometry inside the same file.');
  if (!json.includes('viseme_aa') || !json.includes('viseme_PP'))
    throw Error('This avatar has no supported mouth shapes. Choose a TalkingHead-compatible avatar.');
}

export async function connectHead(settings: LiveSettings, mount: HTMLElement, ctx: AudioContext,
  signal: AbortSignal, lost: () => void): Promise<VideoSession> {
  if (!settings.head) throw Error('Choose a 3D avatar first.');
  const [{TalkingHead}, {LipsyncEn}] = await Promise.all([
    import('@met4citizen/talkinghead'),
    import('@met4citizen/talkinghead/modules/lipsync-en.mjs'),
    inspectHead(settings.head),
  ]);
  signal.throwIfAborted();
  const root = document.createElement('div');
  mount.replaceChildren(root);
  let head: InstanceType<typeof TalkingHead>;
  try {
    head = new TalkingHead(root, {
      audioCtx: ctx, cameraView:settings.camera ?? 'upper', modelPixelRatio:Math.min(1,2/devicePixelRatio),
      lipsyncLang:'en', lipsyncModules:[], dracoEnabled:false,
    });
    // The library's default dynamic import would resolve relative to the built chunk.
    head.lipsync.en = new LipsyncEn();
  } catch {
    root.remove();
    throw Error('Could not start 3D graphics. Enable hardware acceleration or choose an illustration.');
  }
  const url = URL.createObjectURL(settings.head);
  const canvas = root.querySelector('canvas')!;
  let closed = false;
  const close = () => {
    if (closed) return;
    closed = true;
    canvas.removeEventListener('webglcontextlost', lost);
    head.dispose();
    root.remove();
  };
  try {
    await head.showAvatar({url,body:settings.body ?? 'F',avatarMood:settings.mood ?? 'happy'});
    signal.throwIfAborted();
    canvas.addEventListener('webglcontextlost',lost);
  } catch {
    close();
    throw Error('This avatar could not be animated. Choose a compatible full-body avatar or use the example.');
  } finally {
    URL.revokeObjectURL(url);
  }
  return {
    close,
    capture() {
      const stream = canvas.captureStream(30);
      const output = ctx.createMediaStreamDestination();
      head.audioSpeechGainNode.connect(output);
      stream.addTrack(output.stream.getAudioTracks()[0]!);
      return stream;
    },
    async speak(blob, turn, started, text) {
      const audio = await ctx.decodeAudioData(await blob.arrayBuffer());
      turn.throwIfAborted();
      if (closed || ctx.state !== 'running') throw Error('Sound paused. Reconnect to continue.');
      const words = estimateWords(text, audio.duration);
      await new Promise<void>((resolve,reject) => {
        const clean = () => turn.removeEventListener('abort',stop);
        const stop = () => { clean(); head.stopSpeaking(); reject(turn.reason); };
        head.speakAudio({audio, words:words.map(w=>w.text),
          wtimes:words.map(w=>w.start*1000), wdurations:words.map(w=>(w.end-w.start)*1000)}, {isRaw:true});
        turn.addEventListener('abort',stop,{once:true});
        started();
        void head.speakMarker(() => { clean(); resolve(); }).catch(error=>{clean();reject(error);});
      });
    },
  };
}

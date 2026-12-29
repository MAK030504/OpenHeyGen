import { encodeWav } from '@openheygen/studio-core';
import { runModule } from '../../lib/local-module.tsx';
import type { VideoSession } from './live-video.ts';

// Send complete 20 ms frames so LiveTalking can attach both playback markers.
async function prepareReply(blob: Blob) {
  const sampleRate = 16000;
  const decoded = await new OfflineAudioContext(1, 1, sampleRate).decodeAudioData(await blob.arrayBuffer());
  const samples = new Float32Array(Math.max(640, Math.ceil(decoded.length / 320) * 320));
  samples.set(decoded.getChannelData(0));
  const wav = encodeWav({ samples, sampleRate, durationSec: decoded.duration });
  if (wav.size > 8_000_000) throw Error('This answer is too long. Shorten it in your notes.');
  return { bytes: await wav.arrayBuffer(), seconds: decoded.duration };
}

function playReply(channel: RTCDataChannel, gain: GainNode, turn: string, signal: AbortSignal,
  started: () => void, { bytes, seconds }: Awaited<ReturnType<typeof prepareReply>>) {
  return new Promise<void>((resolve, reject) => {
    signal.throwIfAborted();
    let speaking = false;
    const clear = () => {
      clearTimeout(timeout);
      channel.removeEventListener('message', receive);
      channel.removeEventListener('close', interrupt);
      signal.removeEventListener('abort', interrupt);
    };
    const interrupt = () => {
      clear();
      // The peer can already have buffered some frames. Silence them immediately.
      gain.gain.value = 0;
      if (channel.readyState === 'open') {
        try { channel.send('stop'); } catch { channel.close(); }
      }
      reject(signal.reason ?? Error('The presenter stopped answering. Reconnect or try a shorter reply.'));
    };
    const receive = ({ data }: MessageEvent) => {
      if (typeof data !== 'string' || !data.startsWith('{')) return;
      let message;
      try { message = JSON.parse(data); } catch { return; }
      if (message?.turn !== turn) return;
      if (message.status === 'start' && !speaking) {
        speaking = true;
        gain.gain.value = 1;
        started();
      } else if (message.status === 'end') {
        clear();
        resolve();
      } else if (message.status === 'error') interrupt();
    };
    const timeout = setTimeout(interrupt, 45_000 + seconds * 4000);
    signal.addEventListener('abort', interrupt, { once: true });
    channel.addEventListener('close', interrupt, { once: true });
    channel.addEventListener('message', receive);
    try {
      for (let i = 0; i < bytes.byteLength; i += 16_000) channel.send(bytes.slice(i, i + 16_000));
      channel.send('play:' + turn);
    } catch { interrupt(); }
  });
}

export async function connectPhoto(photo: File, video: HTMLVideoElement, context: AudioContext,
  signal: AbortSignal, lost: (reason?: string) => void, report: (stage: string) => void): Promise<VideoSession> {
  signal.throwIfAborted();
  if (!window.RTCPeerConnection || !video.requestVideoFrameCallback)
    throw Error('Live photos need a recent browser. Try a 3D or illustrated presenter.');

  const peer = new RTCPeerConnection({ iceServers: [], bundlePolicy: 'max-bundle' });
  peer.addTransceiver('audio', { direction: 'recvonly' });
  peer.addTransceiver('video', { direction: 'recvonly' });
  const replies = peer.createDataChannel('replies', { ordered: true });
  const gain = context.createGain();
  gain.connect(context.destination);
  const controller = new AbortController();
  let heartbeat: number | undefined;
  let deadline: number | undefined;
  let firstFrame: number | undefined;
  let player: MediaStreamAudioSourceNode | undefined;
  let picture: MediaStreamTrack | undefined;
  let ready = false, turn = 0;

  return new Promise<VideoSession>((resolve, reject) => {
    const close = () => {
      if (controller.signal.aborted) return;
      controller.abort();
      signal.removeEventListener('abort', close);
      window.clearInterval(heartbeat);
      window.clearTimeout(deadline);
      if (firstFrame !== undefined) video.cancelVideoFrameCallback(firstFrame);
      player?.disconnect();
      gain.disconnect();
      replies.close();
      peer.close();
      video.pause();
      video.srcObject = null;
      if (!ready && signal.aborted) reject(signal.reason);
    };
    const fail = (reason = 'Live video disconnected. Check the connection to this computer and reconnect.') => {
      if (controller.signal.aborted) return;
      close();
      if (ready) lost(reason);
      else reject(Error(reason));
    };
    const waitFor = (ms: number, reason: string) => {
      window.clearTimeout(deadline);
      deadline = window.setTimeout(() => fail(reason), ms);
    };
    const connected = () => {
      if (controller.signal.aborted || ready || !player || !picture || firstFrame !== undefined || replies.readyState !== 'open') return;
      const track = picture;
      ready = true;
      window.clearTimeout(deadline);
      heartbeat = window.setInterval(() => {
        try { replies.send('ping'); } catch { fail(); }
      }, 20_000);
      resolve({
        close,
        capture() {
          const output = context.createMediaStreamDestination();
          gain.connect(output);
          output.stream.addTrack(track.clone());
          return output.stream;
        },
        async speak(blob, request, onSpeech) {
          const reply = await prepareReply(blob);
          controller.signal.throwIfAborted();
          await playReply(replies, gain, String(++turn), request, onSpeech, reply);
        },
      });
    };
    signal.addEventListener('abort', close, { once: true });
    replies.onopen = connected;
    replies.onclose = replies.onerror = () => fail();
    peer.onconnectionstatechange = () => {
      if (['failed', 'disconnected', 'closed'].includes(peer.connectionState)) fail();
    };
    peer.ontrack = ({ track }) => {
      if (controller.signal.aborted) return;
      track.onended = () => fail();
      const stream = new MediaStream([track]);
      if (track.kind === 'audio') {
        player = context.createMediaStreamSource(stream);
        player.connect(gain);
        connected();
      } else {
        picture = track;
        video.srcObject = stream;
        firstFrame = video.requestVideoFrameCallback(() => { firstFrame = undefined; connected(); });
        void video.play().catch(() => fail('Allow video playback in your browser and reconnect.'));
      }
    };

    // One non-trickled offer goes through the paired runner. The job stays alive
    // until the room closes so cancellation also releases its model and portrait.
    const submit = () => {
      if (controller.signal.aborted || peer.iceGatheringState !== 'complete') return;
      peer.onicegatheringstatechange = null;
      const offer = peer.localDescription?.sdp;
      if (!offer) return fail();
      waitFor(240_000, 'The presenter took too long to load. Close other apps and reconnect.');
      void runModule('livetalking', { offer, rights: true }, {
        files: { portrait: photo }, signal: controller.signal,
        progress: stage => { if (!ready && !controller.signal.aborted) report(stage); },
        onMeta: ({ answer }) => {
          if (controller.signal.aborted || typeof answer !== 'string') return;
          waitFor(45_000, 'The video did not start. Use the same network as your runner and reconnect.');
          void peer.setRemoteDescription({ type: 'answer', sdp: answer }).catch(() => fail());
        },
      }).then(() => fail(), error => fail(error instanceof Error ? error.message : undefined));
    };
    waitFor(15_000, 'The browser could not prepare a local video connection. Check your network and retry.');
    void peer.createOffer().then(offer => peer.setLocalDescription(offer)).then(() => {
      peer.onicegatheringstatechange = submit;
      submit();
    }).catch(() => fail());
  });
}

import { Logger, LogLevel } from '../../lib/vendor/simli/Logger.ts';
import { P2PTransport } from '../../lib/vendor/simli/transports/P2PTransport.ts';
import { pairedRequest } from '../../lib/media.ts';

type Session = { session_token: string; iceServers: RTCIceServer[] };
export interface VideoSession {
  speak(audio: Blob, signal: AbortSignal, onSpeech: () => void, text: string): Promise<void>;
  capture?(): MediaStream;
  close(): void;
}

export async function liveRequest(input: object, signal: AbortSignal) {
  const response = await pairedRequest('/live-session', input, signal);
  const body = await response.json();
  if (!response.ok || body.error) throw Error(body.error || 'Check the connection to this computer in AI Sources.');
  return body;
}

// Simli expects little-endian mono PCM at 16 kHz, without a WAV header.
export function pcm16(data: Float32Array) {
  const buffer = new ArrayBuffer(data.length * 2);
  const view = new DataView(buffer);
  data.forEach((x, i) => view.setInt16(i * 2, Math.max(-32768, Math.min(32767, Math.round(x * 32767))), true));
  return new Uint8Array(buffer);
}

export async function connectVideo(
  faceId: string, video: HTMLVideoElement, audio: HTMLAudioElement, signal: AbortSignal,
  onLost: () => void,
): Promise<VideoSession> {
  if (!window.RTCPeerConnection || !video.requestVideoFrameCallback)
    throw Error('Live video needs a recent browser. Try the illustrated presenter instead.');
  const session: Session = await liveRequest({ action: 'start', faceId, confirmed: true, rights: true }, signal);
  signal.throwIfAborted();
  if (!session.session_token || !session.iceServers?.length) throw Error('Check your live video setup and try again.');
  return new Promise((resolve, reject) => {
    let started = false, closed = false;
    const lost = () => {
      if (closed) return;
      close();
      if (started) onLost();
      else reject(Error('Live video could not connect. Check your network and available minutes, then reconnect.'));
    };
    const peer = new P2PTransport('wss://api.simli.ai', session.session_token, true, session.iceServers,
      video, audio, new Logger(LogLevel.CRITICAL), lost);
    const timeout = setTimeout(lost, 30_000);
    const close = () => {
      if (closed) return;
      closed = true;
      clearTimeout(timeout);
      signal.removeEventListener('abort', cancel);
      void peer.disconnect();
      for (const media of [video, audio]) {
        media.pause();
        media.srcObject = null;
      }
    };
    const cancel = () => { close(); reject(signal.reason); };
    signal.addEventListener('abort', cancel, { once: true });
    peer.signalingConnection.wsConnection.addEventListener('close', lost);
    peer.pc.addEventListener('connectionstatechange', () => {
      if (['failed', 'closed', 'disconnected'].includes(peer.pc.connectionState)) lost();
    });
    peer.on('error', lost);
    peer.on('stop', lost);
    peer.on('start', () => {
      if (closed || started) return;
      started = true;
      clearTimeout(timeout);
      resolve({ close, async speak(blob, turn, onSpeech) {
        const decoded = await new OfflineAudioContext(1, 1, 16000).decodeAudioData(await blob.arrayBuffer());
        turn.throwIfAborted();
        if (!audio.srcObject || closed) throw Error('Audio disconnected. End the session and connect again.');
        await audio.play().catch(() => { throw Error('Allow audio for this site, then send your question again.'); });
        turn.throwIfAborted();
        const bytes = pcm16(decoded.getChannelData(0));
        await new Promise<void>((done, fail) => {
          let speaking = false;
          const start = () => { if (!speaking) { speaking = true; onSpeech(); } };
          const stop = () => { if (speaking) { clear(); done(); } };
          const cancelTurn = () => {
            clear();
            try { peer.signalingConnection.sendSignal('SKIP'); } catch { lost(); }
            fail(turn.reason ?? Error('The avatar did not answer. Try reconnecting.'));
          };
          const timer = setTimeout(cancelTurn, decoded.duration * 1000 + 20_000);
          const clear = () => {
            clearTimeout(timer);
            turn.removeEventListener('abort', cancelTurn);
            peer.off('speaking', start);
            peer.off('silent', stop);
          };
          turn.addEventListener('abort', cancelTurn, { once: true });
          peer.on('speaking', start);
          peer.on('silent', stop);
          try {
            for (let i = 0; i < bytes.length; i += 16_000)
              peer.signalingConnection.sendAudioData(bytes.subarray(i, i + 16_000));
          } catch {
            clear();
            lost();
            fail(Error('Video disconnected. Reconnect to continue.'));
          }
        });
      }});
    });
    void peer.connect().catch(lost);
  });
}

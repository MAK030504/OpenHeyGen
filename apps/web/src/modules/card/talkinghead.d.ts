declare module '@met4citizen/talkinghead/modules/lipsync-en.mjs' {
  export class LipsyncEn {}
}
declare module '@met4citizen/talkinghead' {
  import type { LipsyncEn } from '@met4citizen/talkinghead/modules/lipsync-en.mjs';
  export class TalkingHead {
    constructor(node: HTMLElement, options: {
      audioCtx: AudioContext; lipsyncLang: string; lipsyncModules: string[];
      cameraView: string; modelPixelRatio: number; dracoEnabled: boolean;
    });
    lipsync: Record<string, LipsyncEn>;
    audioSpeechGainNode: GainNode;
    showAvatar(avatar: {url: string; body: string; avatarMood: string}): Promise<void>;
    speakAudio(audio: {audio: AudioBuffer; words: string[]; wtimes: number[]; wdurations: number[]},
      options: {isRaw: boolean}): void;
    speakMarker(callback: () => void): Promise<void>;
    stopSpeaking(): void;
    dispose(): void;
  }
}

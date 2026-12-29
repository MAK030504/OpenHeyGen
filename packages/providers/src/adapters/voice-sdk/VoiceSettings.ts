// Wire format from elevenlabs/elevenlabs-js, MIT. See apps/web/public/licenses/voice-lab.txt.
// https://github.com/elevenlabs/elevenlabs-js/blob/cfba5ca6583732b45c6ead07b4ba9496765a53d7/src/serialization/types/VoiceSettings.ts
import type { VoiceTuning } from '@openheygen/contracts';

interface VoiceSettings {
    stability?: number | null;
    use_speaker_boost?: boolean | null;
    similarity_boost?: number | null;
    style?: number | null;
    speed?: number | null;
    clone_strength?: number | null;
}

export function settings(speed: number, tuning?: VoiceTuning): VoiceSettings {
  return {
    ...(speed !== 1 && { speed }),
    ...(tuning && {
      stability: tuning.stability,
      use_speaker_boost: tuning.useSpeakerBoost,
      similarity_boost: tuning.similarityBoost,
      style: tuning.style,
    }),
  };
}

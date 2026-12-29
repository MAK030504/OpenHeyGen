import { decodeAudio } from '@openheygen/studio-core';

const MAX_MB = 100;
export async function checkAudio(file: File): Promise<void> {
  if (file.size > MAX_MB * 1024 * 1024) throw new Error(`${file.name} is over ${MAX_MB} MB. Choose a shorter or smaller file.`);
  const ok = await decodeAudio(file).then((a) => a.durationSec > 0, () => false);
  if (!ok) throw new Error(`${file.name} could not be read as audio. Use an MP3, WAV or M4A file.`);
}


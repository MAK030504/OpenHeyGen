/** Every AI source the app knows. Adding one = one file in adapters/ and one line here. */
import type { ProviderAdapter, Stage } from '@openheygen/contracts';
import { elevenlabs } from './adapters/elevenlabs.ts';
import { fal } from './adapters/fal.ts';
import { imagineart } from './adapters/imagineart.ts';
import { imageRunners } from './adapters/image-runner.ts';
import { localRunner } from './adapters/local-runner.ts';
import { openaiCompatible } from './adapters/openai-compatible.ts';
import { stillPhoto } from './adapters/still-photo.ts';

export { STILL_PHOTO_ID } from './adapters/still-photo.ts';
export const providers: ProviderAdapter[] = [stillPhoto, imagineart, localRunner, elevenlabs, openaiCompatible, fal, ...imageRunners];
export const getProvider = (id: string): ProviderAdapter | undefined => providers.find((p) => p.manifest.id === id);
export const providersFor = (stage: Stage): ProviderAdapter[] => providers.filter((p) => p.manifest.stages.includes(stage));

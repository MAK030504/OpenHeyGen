// Exercise the same browser modules without exposing test hooks on the deployed application.
export { movie, convert } from '../../apps/web/src/modules/common/convert.ts';
export { encodeFrames } from '../../apps/web/src/modules/common/media-export.ts';
export { inputTracks, withFrames } from '../../apps/web/src/modules/common/media-input.ts';
export { inspect } from '../../apps/web/src/modules/common/files.tsx';
export { extractSpeech } from '../../apps/web/src/pages/common/transcribe.ts';
export { dub } from '../../apps/web/src/pages/translate/timed.ts';

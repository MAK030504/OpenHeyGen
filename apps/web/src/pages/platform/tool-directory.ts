import Fuse from 'fuse.js';

export const categories = ['All', 'Create a video', 'Edit a recording', 'Faces and voices', 'Publish'] as const;
type Category = typeof categories[number];
interface Entry { name: string; href: string; picture: string; description: string; category: Category; keywords: string }

const entries: Entry[] = [];
function group(category: Category, items: Array<[string, string, string, string, string?]>) {
  for (const [name, href, picture, description, keywords = ''] of items) {
    entries.push({ name, href: '#/' + href, picture, description, category, keywords });
  }
}
group('Create a video', [
  ['Scripted scenes', 'tool/text-to-video', 'hero-ocean', 'Turn paragraphs into a captioned movie you can edit in Studio.', 'text to video'],
  ['Photo in motion', 'tool/image-to-video', 'hero-commercial', 'Start with a picture and add camera movement or generate motion.', 'image to video'],
  ['Generate a video', 'tool/ai-video-generator', 'show-cinematic', 'Describe a shot for a video model on your computer or a connected service.', 'prompt text ai'],
  ['Scene editor', 'platform/ai-studio', 'hero-studio', 'Arrange pictures, clips, speech and titles on a timeline.', 'studio'],
  ['Scene planner', 'platform/video-agent', 'hero-commercial', 'Turn a brief into an editable storyboard.', 'video agent'],
  ['Slide presentation', 'tool/powerpoint-to-video', 'show-slides', 'Import PowerPoint or PDF pages and choose which slides to keep.', 'pptx slides to video'],
  ['Animate a scene', 'tool/ai-animation-generator', 'show-cinematic', 'Choose a style and describe the movement for a video model.', 'ai animation'],
  ['Narrated picture', 'tool/audio-to-video-converter', 'show-captions', 'Add a waveform, cover and title to a recording.', 'audio to video'],
  ['Video podcast', 'tool/ai-podcast-generator', 'show-podcast', 'Write a conversation and cast both speakers.', 'podcast'],
  ['Project layouts', 'templates?tab=recommended', 'show-batch', 'Adapt a ready-made set of scenes for your video.', 'templates'],
]);
group('Edit a recording', [
  ['Subtitle editor', 'tool/ai-captions', 'show-captions', 'Transcribe a video or import subtitles, then adjust the words and timing.', 'captions srt vtt'],
  ['Extract clips', 'clipping', 'hero-commercial', 'Choose moments to crop, caption and download.', 'shorts trim'],
  ['Recording cleanup', 'tool/recording-cleanup', 'show-cleanup', 'Trim pauses and reduce noise in speech.', 'audio filler words'],
  ['Translate a recording', 'platform/video-translate', 'show-translate', 'Review the original speech and prepare a second language.', 'translation'],
  ['Dub a script', 'translate/ai-dubbing', 'avatar-presenter', 'Replace dialogue with recordings in another language.', 'dubbing'],
]);
group('Faces and voices', [
  ['Choose a presenter', 'platform/avatars', 'avatar-presenter', 'Start with a photo presenter, an illustration or your own portrait.', 'avatar photo'],
  ['Talking Avatar', 'tool/talking-avatar', 'hero-studio', 'Animate an illustrated presenter with your recording.', 'cartoon'],
  ['Match lips to speech', 'tool/create-ai-lip-sync-videos', 'model-cinema', 'Use a new recording to animate speech in a video with permission.', 'lip sync'],
  ['Replace a face', 'tool/face-swap-video', 'avatar-presenter', 'Recast a video with a portrait and permission from everyone involved.', 'face swap'],
  ['Make a voiceover', 'tool/ai-voice-generator', 'show-podcast', 'Choose a voice and have it read your script.', 'voice generator speech tts'],
  ['Clone your voice', 'tool/ai-voice-cloning', 'hero-ocean', 'Record or upload your voice with a compatible service.', 'cloning'],
]);
group('Publish', [
  ['Viewer choices', 'interactive', 'show-interactive', 'Add clickable choices and export an interactive lesson.', 'quiz course'],
  ['Integrations', 'platform/integrations', 'show-batch', 'Bring in files or send a finished video to another app.', 'csv spreadsheet'],
]);

const index = new Fuse(entries, { keys: ['name', 'description', 'keywords'], threshold: .27, ignoreLocation: true });
export function findTools(query: string, category: Category) {
  const results = query.trim() ? index.search(query.trim()).map(hit => hit.item) : entries;
  return results.filter(t => category === 'All' || category === t.category);
}

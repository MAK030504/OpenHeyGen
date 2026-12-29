/** Tool forms and standalone workspaces share links on desktop and mobile. */
const tools = {
  'recording-cleanup': 'Recording cleanup',
  'talking-avatar': 'Talking Avatar',
  'audio-to-video-converter': 'Make a clip from a recording',
  'image-to-video': 'Photo in motion',
  'ai-animation-generator': 'Animate a scene',
  'ai-video-generator': 'Generate a video',
  'ai-captions': 'Subtitle editor',
  'text-to-video': 'Scripted scenes',
  'ai-voice-cloning': 'Clone your voice',
  'ai-voice-generator': 'Make a voiceover',
  'create-ai-lip-sync-videos': 'Match lips to speech',
  'face-swap-video': 'Replace a face in a clip',
} as const;
export const screens = {
  'ai-studio': 'Scene editor',
  'video-agent': 'Scene planner',
  'video-translate': 'Translate a recording',
  avatars: 'Presenter gallery',
  integrations: 'Integrations',
  permissions: 'Portrait permissions',
  mcp: 'Studio for agents',
  tools: 'Video tools',
  ...tools,
} as const;
export type Screen = keyof typeof screens;
export function publicScreen(page: string, id: string | null): Screen | undefined {
  // Existing bookmarks still open the workspace controls.
  if (page === 'apps' && id === 'ai-speech-cleanup') return 'recording-cleanup';
  if (page === 'platform' && id === 'identity-vault') return 'permissions';
  const name = page === 'tool' ? (id ?? 'tools') : page === 'platform' ? id :
    ['ai-studio', 'video-agent', 'video-translate', 'mcp'].includes(page) ? page : null;
  return name && Object.hasOwn(screens, name) ? name as Screen : undefined;
}
export function screenPath(screen: string) {
  if (screen === 'tools') return '#/tool';
  return (Object.hasOwn(tools, screen) ? '#/tool/' : '#/platform/') + screen;
}

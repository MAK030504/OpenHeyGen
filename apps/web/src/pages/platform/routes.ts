/** Public routes have their own namespace because several tools share the same name. */
export const screens = {
  'ai-studio': 'Scene editor',
  'video-agent': 'Scene planner',
  'video-translate': 'Translate a recording',
  avatars: 'Presenter gallery',
  integrations: 'Integrations',
  templates: 'Project layouts',
  enterprise: 'Enterprise',
  pricing: 'Pricing',
  'identity-vault': 'Portrait permissions',
  mcp: 'Agent tools',
  research: 'Research',
  tools: 'Video tools',
  'ai-speech-cleanup': 'Recording cleanup',
  'talking-avatar': 'Talking Avatar',
  'audio-to-video-converter': 'Make a clip from a recording',
  'image-to-video': 'Photo in motion',
  'ai-captions': 'Subtitle editor',
  'text-to-video': 'Scripted scenes',
} as const;
export type Screen = keyof typeof screens;
export function publicScreen(page: string, id: string | null): Screen | undefined {
  if (page === 'apps' && id === 'ai-speech-cleanup') return id;
  const name =
    page === 'tool'
      ? (id ?? 'tools')
      : page === 'platform'
        ? id
        : ['ai-studio', 'video-agent', 'video-translate', 'enterprise', 'pricing', 'identity-vault', 'research'].includes(page)
          ? page
          : null;
  return name && Object.hasOwn(screens, name) ? (name as Screen) : undefined;
}

export function screenPath(screen: string) {
  if (screen === 'mcp') return '#/mcp';
  if (screen === 'ai-speech-cleanup') return '#/apps/ai-speech-cleanup';
  if (screen === 'tools') return '#/tool';
  return (
    (['talking-avatar', 'audio-to-video-converter', 'image-to-video', 'text-to-video', 'ai-captions'].includes(screen)
      ? '#/tool/'
      : '#/platform/') + screen
  );
}

/** Public routes have their own namespace because several tools share the same name. */
export const screens = {
  'ai-studio': 'AI Studio',
  'video-agent': 'Video Agent',
  'video-translate': 'AI Video Translator',
  avatars: 'AI Avatar Generator',
  integrations: 'Integrations',
  templates: 'Video Templates',
  enterprise: 'Enterprise',
  pricing: 'Pricing',
  'identity-vault': 'Identity Vault',
  mcp: 'Studio for agents',
  research: 'Research',
  tools: 'Video tools',
  'ai-speech-cleanup': 'Speech Cleanup',
  'talking-avatar': 'Talking Avatar',
  'audio-to-video-converter': 'Audio to Video Converter',
  'image-to-video': 'Image to Video',
  'ai-captions': 'AI Caption Generator',
  'text-to-video': 'Text to Video',
} as const;
export type Screen = keyof typeof screens;
export function publicScreen(page: string, id: string | null): Screen | undefined {
  if (page === 'apps' && id === 'ai-speech-cleanup') return id;
  const name =
    page === 'tool'
      ? (id ?? 'tools')
      : page === 'platform'
        ? id
        : ['ai-studio', 'video-agent', 'video-translate', 'enterprise', 'pricing', 'identity-vault', 'mcp', 'research'].includes(page)
          ? page
          : null;
  return name && Object.hasOwn(screens, name) ? (name as Screen) : undefined;
}

export function screenPath(screen: string) {
  if (screen === 'ai-speech-cleanup') return '#/apps/ai-speech-cleanup';
  if (screen === 'tools') return '#/tool';
  return (
    (['talking-avatar', 'audio-to-video-converter', 'image-to-video', 'text-to-video', 'ai-captions'].includes(screen)
      ? '#/tool/'
      : '#/platform/') + screen
  );
}

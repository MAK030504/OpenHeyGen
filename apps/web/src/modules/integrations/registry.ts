import {
  Blocks, Bot, Braces, CalendarDays, Cloud, FileText, MessageSquare, Presentation,
  Send, Sheet, Webhook, Workflow, type LucideIcon,
} from 'lucide-react';

export const channels = ['All', 'Files and apps', 'AI assistants', 'Workflows', 'Developer tools'] as const;
export const KINDS = ['All', 'Start a video', 'Send it on', 'Code and APIs'] as const;
type Tool = {
  name: string;
  text: string;
  kind: Exclude<typeof KINDS[number], 'All'>;
  channel: Exclude<typeof channels[number], 'All'>;
  keywords?: string;
  Icon: LucideIcon;
  tint: string;
  href?: string;
};
export const TOOLS: Tool[] = [
  {
    name: 'Spreadsheets', kind: 'Start a video', channel: 'Files and apps',
    text: 'Turn CSV or Excel rows into individual scripts or fill a video template from your columns.',
    keywords: 'xlsx sheets template variables batch', Icon: Sheet, tint: '#4fdb5e',
  },
  {
    name: 'Documents', kind: 'Start a video', channel: 'Files and apps',
    text: 'Turn text, Markdown or subtitle files into editable scenes.',
    keywords: 'txt srt vtt captions', Icon: FileText, tint: '#97c5ff',
  },
  {
    name: 'Slides', kind: 'Start a video', channel: 'Files and apps',
    text: 'Bring in presentation pages and speaker notes from PowerPoint or PDF.',
    keywords: 'pptx deck', Icon: Presentation, tint: '#ffb36b', href: '#/slides',
  },
  {
    name: 'Calendar', kind: 'Start a video', channel: 'Files and apps',
    text: 'Import a calendar file to prepare a greeting for each meeting.',
    keywords: 'ics iCalendar events', Icon: CalendarDays, tint: '#f3a6ff',
  },
  {
    name: 'Dropbox', kind: 'Send it on', channel: 'Files and apps',
    text: 'Schedule uploads to your app folder. Requires the local delivery service and a Dropbox app key.',
    Icon: Cloud, tint: '#88bcff',
  },
  {
    name: 'Cloud Storage', kind: 'Send it on', channel: 'Files and apps',
    text: 'Download a finished video to save in a synced folder.',
    Icon: Cloud, tint: '#66eeff',
  },
  {
    name: 'Team Chat', kind: 'Send it on', channel: 'Files and apps',
    text: 'Use your device’s share menu or download a video to attach in chat.',
    Icon: MessageSquare, tint: '#b78efa',
  },
  {
    name: 'Email', kind: 'Send it on', channel: 'Files and apps',
    text: 'Download a video to attach or choose a mail app in your share menu.',
    Icon: Send, tint: '#ffc4cf',
  },
  {
    name: 'Automation Tools', kind: 'Send it on', channel: 'Workflows',
    text: 'Make videos from a spreadsheet, calendar or document and notify another service when they finish.',
    Icon: Workflow, tint: '#ffe6a2',
  },
  {
    name: 'AI Assistants', kind: 'Start a video', channel: 'AI assistants',
    text: 'Bring storyboards from ChatGPT, Claude, Cursor or Codex into Studio. Local MCP setup is available.',
    Icon: Bot, tint: '#b6e7fc', href: '#/platform/mcp',
  },
  {
    name: 'AI Sources', kind: 'Code and APIs', channel: 'AI assistants',
    text: 'Choose services and local models for writing, voices, pictures and movement.',
    Icon: Blocks, tint: '#00c4ff', href: '#/settings',
  },
  {
    name: 'Web Interface', kind: 'Code and APIs', channel: 'Developer tools',
    text: 'Render completed projects from trusted code in this tab.',
    Icon: Braces, tint: '#a1eed5', href: '#/projects?code=1',
  },
  {
    name: 'Webhooks', kind: 'Code and APIs', channel: 'Workflows',
    text: 'Send a notice, receive signed requests or schedule delivery after you close this tab.',
    Icon: Webhook, tint: '#8b93ff',
  },
];

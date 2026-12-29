import type { Aspect, Project } from '@openheygen/contracts';
import type { StudioStore } from '@openheygen/studio-core';
import { openWithFiles, type Attachment } from '../common/attachments.tsx';
import type { Draft } from '../common/projects.ts';
import { examplePicture } from '../../modules/common/example-picture.ts';

interface Example {
  id: string;
  image: string;
  aspect: Aspect;
  category: string;
  label: string;
  prompt: string;
  scenes: [heading: string, narration: string][];
}
export const SHOWCASE: Example[] = [
  {
    id: 'presenter-loft', image: './showcase/hero-studio.avif', aspect: '16:9', category: 'Presenter', label: 'Studio keynote',
    prompt: 'Founder keynote: welcome viewers to our open-source presenter video studio in 30 seconds.',
    scenes: [
      ['Welcome to the studio', 'Welcome to OpenHeyGen. We built this studio so you can make a presenter video on your own computer.'],
      ['Start with a script', 'Paste your script, leave a blank line between scenes and pick a presenter. Record narration when you are ready.'],
      ['Make it yours', 'Change the titles, check the captions and play it through. Your project stays in this browser until you decide to share it.'],
    ],
  },
  {
    id: 'commercial-ad', image: './showcase/hero-commercial.avif', aspect: '16:9', category: 'Promotions', label: 'Cinematic product ad',
    prompt: 'Cinematic ad: introduce a new espresso machine in a sunlit kitchen.',
    scenes: [
      ['A quieter morning', 'The kitchen is still. A ribbon of sunlight crosses the counter. Time for the first espresso of the day.'],
      ['From bean to cup', 'Meet our compact espresso machine. Fill the basket, press the grounds and lock the handle into place.'],
      ['Take a moment', 'Watch the first drops turn into a silky stream. Pull up a chair. This cup is yours.'],
    ],
  },
  {
    id: 'ocean-doc', image: './showcase/hero-ocean.avif', aspect: '16:9', category: 'Storytelling', label: 'Visual explainer',
    prompt: 'Short explainer: narrate a deep-sea exploration story with word-highlighted subtitles.',
    scenes: [
      ['Into the midnight zone', 'A kilometre beneath the waves, the last trace of sunlight has disappeared. We switch off our submersible’s lamps.'],
      ['A flash in the dark', 'Tiny blue lights blink into view. Some deep-sea animals make their own light to attract prey or find a mate.'],
      ['Our next discovery', 'A translucent jelly drifts past the window. We mark its depth and turn our camera toward the next flash.'],
    ],
  },
  {
    id: 'avatar-office', image: './showcase/avatar-presenter.avif', aspect: '16:9', category: 'Photo Avatar', label: 'Team onboarding',
    prompt: 'Welcome aboard: greet a new teammate and walk through their first week in 45 seconds.',
    scenes: [
      ['Welcome aboard', 'Welcome to the team. Today is for getting comfortable. Open your welcome email and follow the link to set up your workspace.'],
      ['Meet your teammate', 'Your onboarding partner has put a short call on the calendar. Bring a question or two, and ask for a tour of a recent project.'],
      ['Your first Friday', 'Before the week ends, share one thing you learned and one thing you would like to try next. We are glad you are here.'],
    ],
  },
  {
    id: 'cinema-models', image: './showcase/model-cinema.avif', aspect: '16:9', category: 'Reporting', label: 'Quarterly recap',
    prompt: 'Quarterly recap: highlight key milestones with bold title cards.',
    scenes: [
      ['A quarter in focus', 'Three months ago, our production team set a goal. We wanted to spend less time searching for footage and more time telling stories.'],
      ['One shared library', 'We brought our interviews and location shots into one library. Editors can now find a clip by speaker or scene.'],
      ['Next quarter', 'Next we will bring the same system to our archive. If you have an older project in mind, send it to the editing team.'],
    ],
  },
  {
    id: 'quick-tip', image: './showcase/hero-ocean.avif', aspect: '9:16', category: 'Social', label: 'One quick tip',
    prompt: 'Write a vertical video about reducing plastic waste on a beach trip.',
    scenes: [
      ['Pack for the beach', 'Here is a simple way to cut plastic waste on your next beach trip.'],
      ['Bring a reusable bag', 'Put a small reusable bag in your beach tote. Use it to carry empty wrappers and bottles home.'],
      ['Leave a clean shore', 'Check the sand before you go. A quick look under the towel can catch what the wind missed.'],
    ],
  },
  {
    id: 'event', image: './showcase/hero-studio.avif', aspect: '1:1', category: 'Events', label: 'Square invitation',
    prompt: 'Create a square invitation for an open studio evening.',
    scenes: [
      ['Open studio evening', 'Join us this Friday for an evening behind the scenes at the studio.'],
      ['Doors open at six', 'Come by at six for a tour of the set. Bring your favourite prop and try a lighting setup with the crew.'],
      ['Bring a friend', 'There is room for a few more guests. Reply with your name and a friend’s name to save your places.'],
    ],
  },
  {
    id: 'three-reasons', image: './showcase/hero-commercial.avif', aspect: '9:16', category: 'Product', label: 'Three reasons',
    prompt: 'List three reasons to make espresso at home in a short vertical video.',
    scenes: [
      ['1 · Your favourite beans', 'Three reasons to make espresso at home. First, you choose the beans, from a bright light roast to something rich and chocolatey.'],
      ['2 · Your own recipe', 'Second, you can fine-tune the grind and the pour until the cup tastes just right.'],
      ['3 · No queue', 'Third, there is no queue. Just the morning light, the sound of the machine and a few minutes to yourself.'],
    ],
  },
];

export interface StoryRow { id: string; text: string; picture?: Blob; example?: string; heading?: string }
export function showcase(id?: string) { return SHOWCASE.find(item => item.id === id); }
export function exampleRows(item: Example): StoryRow[] {
  return item.scenes.map(([heading, text]) => ({ id: crypto.randomUUID(), heading, text, example: item.id }));
}

/** Resolve only bundled names. Keep the artwork as a project asset so it survives app updates and backups. */
export async function openStoryboard(
  store: StudioStore, draft: Draft & {brandKitId?: string | null}, rows: StoryRow[],
  files: Attachment[], signal: AbortSignal, style: (project: Project) => void,
  onReady?: (store: StudioStore, project: Project) => Promise<void>,
) {
  const pictures = files.filter(file => 'picture' in file);
  const backgrounds: Attachment[] = [];
  const loaded = new Map<string, Blob>();
  for (const [sceneIndex, entry] of rows.entries()) {
    signal.throwIfAborted();
    const slot = { id: entry.id, name: 'Scene ' + (sceneIndex + 1), sceneIndex };
    if (entry.picture) { backgrounds.push({ ...slot, picture: entry.picture }); continue; }
    const supplied = pictures[sceneIndex];
    if (supplied) { backgrounds.push({ ...supplied, sceneIndex }); continue; }
    const item = showcase(entry.example);
    if (!item) continue;
    let picture = loaded.get(item.image);
    if (!picture) {
      picture = await examplePicture(item.image, signal).catch(() => {
        signal.throwIfAborted();
        throw Error('Could not load the example picture. Reload the page or remove the picture and try again.');
      });
      loaded.set(item.image, picture);
    }
    backgrounds.push({ ...slot, name: item.label + '.jpg', picture });
  }
  pictures.slice(rows.length).forEach((picture, i) => backgrounds.push({ ...picture, sceneIndex: rows.length + i }));
  await openWithFiles(store, { ...draft, scripts: rows.map(r => r.text.trim()) }, backgrounds, signal, project => {
    rows.forEach((entry, index) => {
      const heading = entry.heading?.trim();
      if (!heading) return;
      const scene = project.scenes[index]!;
      const wide = project.aspect === '16:9';
      scene.elements.push({
        id: crypto.randomUUID(), type: 'text', name: 'Scene title', text: heading,
        x: .055, y: .12, w: wide ? .56 : .89, h: .16, size: wide ? 50 : 48, align: 'center',
        weight: 800, color: '#ffffff', background: '#172031', from: 0, to: .75, exit: 'fade', transitionMs: 350,
      });
      if (showcase(entry.example)?.id === 'ocean-doc') project.captions.styleId = 'coral';
    });
    style(project);
  }, onReady);
}

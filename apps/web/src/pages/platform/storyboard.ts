import type { Aspect, Project } from '@openheygen/contracts';
import { draftProject } from '../common/projects.ts';

export const samplePlan = {
  title: 'The midnight ocean',
  aspect: '16:9',
  scenes: [
    {
      heading: 'Below the surface',
      script: 'Dive below the last glimmer of daylight. Here, a pulse of blue appears in the dark.',
    },
    {
      heading: 'A living lantern',
      script: 'Some deep-sea creatures make light using a chemical reaction called bioluminescence.',
    },
    {
      heading: 'Messages in the dark',
      script: 'Those flashes can attract prey, startle predators, or signal to a mate.',
    },
  ],
};
interface Plan {
  title: string;
  aspect: Aspect;
  scenes: { heading: string; script: string }[];
}
function line(value: unknown, max: number, field: string) {
  if (typeof value !== 'string' || !value.trim() || value.length > max)
    throw Error(`Use 1–${max} characters for ${field}.`);
  return value.trim();
}
/** Accept only plain text and one of the Studio frame sizes. Ignore any supplied project or asset IDs. */
export function readStoryboard(raw: string): Plan {
  if (raw.length > 1_000_000) throw Error('Choose a storyboard under 1 MB.');
  let data;
  try {
    data = JSON.parse(
      raw
        .trim()
        .replace(/^\x60{3}(?:json)?\s*/i, '')
        .replace(/\s*\x60{3}$/, ''),
    );
  } catch {
    throw Error('Paste the JSON storyboard or load the example.');
  }
  if (!['16:9', '9:16', '1:1'].includes(data?.aspect)) throw Error('Choose an aspect of 16:9, 9:16 or 1:1.');
  if (!Array.isArray(data.scenes) || !data.scenes.length || data.scenes.length > 60)
    throw Error('Include between 1 and 60 scenes.');
  const scenes = data.scenes.map((s: Record<string, unknown>, i: number) => ({
    heading: line(s?.heading, 100, `scene ${i + 1} heading`),
    script: line(s?.script, 4000, `scene ${i + 1} script`),
  }));
  return { title: line(data.title, 120, 'the title'), aspect: data.aspect, scenes };
}
export function storyboardProject(plan: Plan, avatarId: string | null = null): Project {
  const project = draftProject({
    title: plan.title,
    aspect: plan.aspect,
    avatarId,
    scripts: plan.scenes.map((s) => s.script),
  });
  project.scenes.forEach((scene, index) => {
    const heading = plan.scenes[index]!.heading;
    const tall = plan.aspect === '9:16';
    scene.background = { kind: 'color', color: ['#042c39', '#172041', '#0a4748'][index % 3]! };
    scene.layout = { mode: 'circle', x: tall ? 0.5 : 0.76, y: tall ? 0.56 : 0.42, scale: tall ? 0.86 : 1, radius: 0 };
    scene.elements = [
      {
        id: crypto.randomUUID(),
        name: 'Accent',
        type: 'shape',
        shape: 'rect',
        x: 0.08,
        y: tall ? 0.1 : 0.23,
        w: 0.12,
        h: 0.012,
        color: '#3de6ed',
        from: 0,
        to: 1,
      },
      {
        id: crypto.randomUUID(),
        name: 'Heading',
        type: 'text',
        text: heading,
        x: 0.08,
        y: tall ? 0.13 : 0.28,
        w: tall || !avatarId ? 0.84 : 0.46,
        h: tall ? 0.24 : 0.39,
        color: '#ffffff',
        size: 72,
        weight: 800,
        align: 'left',
        from: 0,
        to: 1,
      },
    ];
  });
  return project;
}

/** An idea becomes scripts from the script source, and each script becomes one slide. */
import type { Project, RunContext, Scene, SceneElement } from '@openheygen/contracts';
import type { BoundProvider } from '@openheygen/studio-core';
import { draftProject } from '../common/projects.ts';
import { titleFrom } from '../common/script-text.ts';

/** The source only returns words to be spoken, so the title and points are read from its sentences. */
const INSTRUCTION = 'Write slides for a short video presentation. Return one scene per slide. Start each scene with a short opening sentence that works as the slide title. Follow it with two to four short sentences.';

export async function writeScripts(idea: string, source: BoundProvider | null, ctx: Omit<RunContext, 'credentials'>): Promise<string[]> {
  const writer = source?.adapter.script;
  if (!writer) throw new Error('Choose a script source first.');
  const { scenes } = await writer.write({ instruction: `${INSTRUCTION}\nIdea or pasted text:\n${idea.trim()}` }, { credentials: source.credentials, ...ctx });
  const written = scenes.map((s) => s.trim()).filter(Boolean);
  if (!written.length) throw new Error('No slides came back. Add more detail, then try again.');
  return written;
}

/** A title or short form, an initial or dotted letters. Their full stop does not end the sentence. */
const ABBREVIATION = /(?<![\p{L}\p{M}\p{N}])(?:Dr|Mr|Mrs|Ms|Prof|St|vs|\p{Lu}|(?:\p{L}\.)+\p{L})\.[^\S\r\n]*$/u;
/** "No." can be a whole answer, so it only counts before a number. */
const NUMBER_SIGN = /(?<![\p{L}\p{M}\p{N}])No\.[^\S\r\n]*$/u;

function splitSentences(script: string): string[] {
  const segmenter = new Intl.Segmenter(undefined, { granularity: 'sentence' });
  const sentences: string[] = [];
  let open = '';
  for (const { segment } of segmenter.segment(script)) {
    if (NUMBER_SIGN.test(open) && !/^\p{N}/u.test(segment)) {
      sentences.push(open);
      open = '';
    }
    open += segment;
    if (ABBREVIATION.test(open) || NUMBER_SIGN.test(open)) continue;
    sentences.push(open);
    open = '';
  }
  return [...sentences, open].map((s) => s.trim()).filter(Boolean);
}

function slideText(script: string): { title: string; points: string[] } {
  const [first = '', ...rest] = splitSentences(script);
  return { title: first.replace(/[\p{Sentence_Terminal}…]+$/u, '') || script, points: rest.slice(0, 4) };
}

type Box = [x: number, y: number, w: number, h: number];
const INK = '#1a2753'; const ACCENT = '#3d5be0';
const block = ([x, y, w, h]: Box) => ({ id: crypto.randomUUID(), x, y, w, h, from: 0, to: 1 });
const text = (content: string, box: Box, size: number, weight: 400 | 800): SceneElement =>
  ({ ...block(box), type: 'text', name: content.slice(0, 30), text: content, size, weight, color: INK, align: 'left' });

/** Text stays left of the round avatar, below the AI label and above the captions. */
function slide(scene: Scene): Scene {
  const { title, points } = slideText(scene.script);
  return {
    ...scene,
    background: { kind: 'color', color: '#e4ebff' },
    layout: { mode: 'circle', radius: 0, x: 0.84, y: 0.4, scale: 0.75 },
    elements: [
      { ...block([0, 0, 0.02, 1]), type: 'shape', name: 'Block', shape: 'rect', color: ACCENT },
      text(title, [0.07, 0.12, 0.62, 0.22], 54, 800),
      ...points.map((point, i) => text(`• ${point}`, [0.07, 0.38 + i * 0.095, 0.62, 0.085], 30, 400)),
    ],
  };
}

export function slidesProject(idea: string, scripts: string[]): Project {
  const project = draftProject({ title: titleFrom(idea), aspect: '16:9', scripts });
  return { ...project, scenes: project.scenes.map(slide) };
}

import { Graph, alg } from '@dagrejs/graphlib';
import player from './course/player.js?raw';
import type { Project } from '@openheygen/contracts';
import { buildTimeline } from '@openheygen/studio-core';

function webLink(raw: string, at: string) {
  try {
    const url = new URL(raw);
    if (url.protocol === 'https:' && /^https:\/\//i.test(raw) && !url.username && !url.password) return url.href;
  } catch { /* report the scene below */ }
  throw Error(at + 'needs a valid HTTPS link without account information.');
}

export function branches(project: Project) {
  const { sceneStarts, duration } = buildTimeline(project);
  const indices = new Map(project.scenes.map((scene, i) => [scene.id, i]));
  return project.scenes.map((scene, i) => {
    const at = 'Scene ' + (i + 1) + ' ';
    const quiz = scene.quiz;
    if (quiz) {
      if (!quiz.question.trim() || quiz.answers.length < 2 || quiz.answers.some(a => !a.label.trim()))
        throw Error(at + 'needs a question and at least two complete answers.');
      if (!quiz.answers.some(a => a.correct)) throw Error(at + 'needs at least one correct answer.');
    }
    const actions = (scene.interactions ?? []).map(action => {
      if (!action.label.trim()) throw Error(at + 'has a blank button.');
      const url = action.url === undefined ? null : webLink(action.url.trim(), at);
      const destination = url ? i : indices.get(action.target);
      if (destination === undefined)
        throw Error(at + 'has a missing destination. Choose another scene or delete the button.');
      return { label: action.label, question: action.question, url, destination, seek: sceneStarts[destination]! };
    });
    return {
      start: sceneStarts[i]!,
      end: sceneStarts[i + 1] ?? duration,
      style: scene.interactionStyle,
      quiz,
      actions,
      wait: actions.some(a => !a.url) || (!!(actions.length || quiz) && scene.waitForClick !== false),
    };
  });
}

/** Model automatic playback only where a decision does not override the next scene. */
export function sceneMap(project: Project) {
  const graph = new Graph();
  const ids = new Map(project.scenes.map(({ id }, i) => [id, String(i)]));
  for (const index of ids.values()) graph.setNode(index);
  const paths = project.scenes.map((scene, i) => {
    const targets = (scene.interactions ?? []).filter(a => a.url === undefined).map(a => ids.get(a.target));
    if (!targets.length && i + 1 < ids.size) targets.push(String(i + 1));
    for (const target of targets) if (target !== undefined) graph.setEdge(String(i), target);
    return targets;
  });
  const reachable = new Set(alg.preorder(graph, '0'));
  const cyclic = new Set(alg.findCycles(graph).flat());
  return paths.map((targets, i) => ({
    targets, loop: cyclic.has(String(i)), skipped: !reachable.has(String(i)),
  }));
}

export const defaultStyle = { accent: '#88e2ff', font: 'system-ui', position: 'bottom' } as const;

/** Author input lives only in the JSON payload. No project scripts or source media are included. */
export function playerPage(payload: unknown, course = false) {
  const data = JSON.stringify(payload).replaceAll('<', '\\u003c');
  return `<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
 <title>Viewer choices</title><style>
 body{margin:0;background:#111216;color:white;font:16px system-ui;display:grid;place-items:center;min-height:100dvh}
 main{width:min(100%,1040px);text-align:center}article{position:relative}video{width:100%;max-height:78dvh;display:block}
 section{padding:12px;overflow-wrap:anywhere;background:#111216ec;max-height:45dvh;overflow:auto}
 section:empty{display:none}section.bottom{position:absolute;inset:auto 0 52px}section.right{position:absolute;inset:0 0 52px auto;width:min(350px,50%);max-height:none}
 button,a{display:inline-block;background:var(--accent);color:var(--ink);border:none;border-radius:30px;padding:10px 20px;margin:5px;font:inherit;cursor:pointer;text-decoration:none}
 :focus-visible{outline:3px solid white;outline-offset:2px}button:hover,a:hover{filter:brightness(110%)}button:disabled{opacity:.6}
 label{display:flex;gap:10px;align-items:center;text-align:left;background:#272930;padding:12px;border-radius:12px;margin:6px auto;max-width:520px}
 input{accent-color:var(--accent)}h2{font-size:20px;margin:4px 0 14px}p{margin:8px}
 @media(max-width:650px),(max-height:480px){section.bottom,section.right{position:static;width:auto}video{max-height:45dvh}}
 </style>
 <main><article><video controls playsinline></video><section aria-live="polite"></section></article><p role="status"></p></main>
 ${course ? '<script src="pipwerks.js"></script><script src="lms.js"></script>' : ''}
 <script type="application/json" id="lesson">${data}</script>
 <script>${player}</script></html>`;
}

export function interactivePage(project: Project, video: string) {
  if (!/^data:video\/(webm|mp4);base64,[A-Za-z0-9+/=]+$/.test(video)) throw Error('Unsupported video format.');
  return playerPage({ scenes: branches(project), video });
}

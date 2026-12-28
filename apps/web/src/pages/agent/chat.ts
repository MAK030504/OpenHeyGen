/** Chat planning over the existing script stage: message history, clarifying questions, and storyboard refinement. */
import type { RunContext } from '@openheygen/contracts';
import type { BoundProvider } from '@openheygen/studio-core';
import { plural } from '../common/format.ts';
import { titleFrom } from '../common/script-text.ts';
import { STYLES, type PlanRequest } from './brief.ts';

export type AgentMode = 'storyboard' | 'chat';

export interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  /** Scene count when this assistant turn updated the storyboard. */
  sceneCount?: number;
}

export const MAX_CHAT_MESSAGES = 24;
export const MAX_PROMPT_HISTORY = 12;
export const MAX_MESSAGE_CHARS = 4_000;
const MAX_HISTORY_CHARS = 8_000;
const MAX_SCENES_CHARS = 10_000;

export function chatMessage(role: ChatMessage['role'], text: string, sceneCount?: number): ChatMessage {
  return sceneCount === undefined ? { id: crypto.randomUUID(), role, text } : { id: crypto.randomUUID(), role, text, sceneCount };
}

export function appendMessages(existing: readonly ChatMessage[], added: readonly ChatMessage[]): ChatMessage[] {
  return [...existing, ...added].slice(-MAX_CHAT_MESSAGES);
}

/** Strict validator for sessionStorage tab drafts. */
export function validChatMessages(value: unknown): value is ChatMessage[] {
  return Array.isArray(value) && value.length <= MAX_CHAT_MESSAGES && value.every((m) =>
    Boolean(m) && typeof m === 'object'
    && typeof (m as ChatMessage).id === 'string' && (m as ChatMessage).id.length > 0
    && ((m as ChatMessage).role === 'user' || (m as ChatMessage).role === 'assistant')
    && typeof (m as ChatMessage).text === 'string' && (m as ChatMessage).text.trim().length > 0
    && ((m as ChatMessage).sceneCount === undefined
      || (typeof (m as ChatMessage).sceneCount === 'number' && Number.isInteger((m as ChatMessage).sceneCount) && (m as ChatMessage).sceneCount! > 0)),
  );
}

/** Local, deterministic check for missing details before spending a script-provider turn. */
export function clarifyingQuestions(brief: string, history: readonly ChatMessage[] = []): string[] {
  const combined = [brief, ...history.filter((m) => m.role === 'user').map((m) => m.text)]
    .map((s) => s.trim()).filter(Boolean).join(' ');
  const questions: string[] = [];
  if (!combined) {
    return [
      'What topic or product should this video cover?',
      'Who is watching it, and what should they remember or do next?',
      'What tone or key points should each scene include?',
    ];
  }
  const words = combined.split(/\s+/).filter(Boolean);
  const hasAudience = /\b(for|audience|team|customers?|students?|users?|beginners?|developers?|founders?|clients?|viewers?|new hires?|members?|people)\b/i.test(combined);
  const hasAction = /\b(cta|call to action|sign up|try|visit|download|learn|buy|join|subscribe|contact|book|start|remember|ask|question|steps?|points?)\b/i.test(combined);
  if (!hasAudience) questions.push('Who is this video for?');
  if (!hasAction) questions.push('What should viewers take away or do at the end?');
  if (words.length < 15) questions.push('Are there specific points, facts, or steps you want included?');
  return questions;
}

export function formatQuestionsReply(questions: readonly string[]): string {
  if (!questions.length) return 'Your brief already has clear details. Send a message to draft or refine the storyboard.';
  return `Before drafting, a few quick questions:\n${questions.map((q, i) => `${i + 1}. ${q}`).join('\n')}`;
}

function clip(text: string, limit: number): string {
  return text.length <= limit ? text : `${text.slice(0, limit - 1).trimEnd()}…`;
}

export interface ChatPromptInput {
  brief: string;
  style: PlanRequest['style'];
  scenes: readonly string[];
  history: readonly ChatMessage[];
  message: string;
}

/** Builds a bounded prompt for ScriptStage.write using the brief, current scenes, and recent conversation. */
export function buildChatInstruction({ brief, style, scenes, history, message }: ChatPromptInput): string {
  const { name, guide } = STYLES.find((s) => s.id === style) ?? STYLES[0];
  const parts: string[] = [`Style: ${name} (${guide})`];
  const trimmedBrief = brief.trim();
  if (trimmedBrief) parts.push(`Initial brief:\n${clip(trimmedBrief, 4_000)}`);

  const nonEmptyScenes = scenes.map((s) => s.trim()).filter(Boolean);
  if (nonEmptyScenes.length) {
    const listed = nonEmptyScenes.map((s, i) => `Scene ${i + 1}: ${s}`).join('\n');
    parts.push(`Current storyboard:\n${clip(listed, MAX_SCENES_CHARS)}`);
  }

  const recent = history.slice(-MAX_PROMPT_HISTORY);
  if (recent.length) {
    const lines: string[] = [];
    let used = 0;
    for (let i = recent.length - 1; i >= 0; i--) {
      const m = recent[i]!;
      const line = `${m.role === 'user' ? 'User' : 'Agent'}: ${m.text.trim()}`;
      if (lines.length && used + line.length > MAX_HISTORY_CHARS) break;
      lines.unshift(clip(line, MAX_HISTORY_CHARS));
      used += line.length;
    }
    if (lines.length) parts.push(`Earlier messages:\n${lines.join('\n')}`);
  }

  parts.push(`Latest request:\n${clip(message.trim(), MAX_MESSAGE_CHARS)}`);
  parts.push(
    nonEmptyScenes.length
      ? 'Revise the storyboard to follow the latest request while keeping unchanged scenes intact unless asked otherwise. Return the full updated list of spoken scenes.'
      : 'Write the storyboard scenes based on the brief and conversation so far.',
  );
  return parts.join('\n\n');
}

export interface ChatTurnRequest extends ChatPromptInput {
  seconds: number;
}

export interface ChatTurnResult {
  scenes: string[];
  reply: string;
  /** Suggested title only when starting from an empty storyboard; null preserves an existing title. */
  nextTitle: string | null;
}

/** Sends one chat turn to the configured script stage and validates the returned scenes. */
export async function runChatTurn(
  req: ChatTurnRequest,
  source: BoundProvider | null,
  ctx: Omit<RunContext, 'credentials'>,
): Promise<ChatTurnResult> {
  const cleanMessage = req.message.trim();
  if (!cleanMessage) throw new Error('Write a message first.');
  const writer = source?.adapter.script;
  if (!source || !writer) throw new Error('Choose a script source in AI sources to talk through the plan.');

  const instruction = buildChatInstruction({ ...req, message: cleanMessage });
  const raw = await writer.write({ instruction, targetSeconds: req.seconds }, { credentials: source.credentials, ...ctx });
  if (!raw || !Array.isArray(raw.scenes)) {
    throw new Error('The script source sent an invalid reply. Try again.');
  }
  const written = raw.scenes
    .filter((s): s is string => typeof s === 'string')
    .map((s) => s.trim())
    .filter(Boolean);
  if (!written.length) {
    throw new Error('No scenes came back. Add more detail, then try again.');
  }

  const prevScenes = req.scenes.map((s) => s.trim()).filter(Boolean);
  const unchanged = prevScenes.length === written.length && prevScenes.every((s, i) => s === written[i]);
  const reply = !prevScenes.length
    ? `Drafted ${plural(written.length, 'scene')}. Ask for changes here or edit any scene below.`
    : unchanged
      ? `The script source kept the same ${plural(written.length, 'scene')}. Ask for a more specific change or edit them below.`
      : `Updated the storyboard to ${plural(written.length, 'scene')}. You can ask for more changes or undo.`;

  return {
    scenes: written,
    reply,
    nextTitle: prevScenes.length ? null : titleFrom(req.brief.trim() || cleanMessage),
  };
}

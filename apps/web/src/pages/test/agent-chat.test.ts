import { ProviderError } from '@openheygen/contracts';
import type { BoundProvider } from '@openheygen/studio-core';
import { describe, expect, it, vi } from 'vitest';
import {
  appendMessages,
  buildChatInstruction,
  chatMessage,
  clarifyingQuestions,
  formatQuestionsReply,
  MAX_CHAT_MESSAGES,
  MAX_PROMPT_HISTORY,
  runChatTurn,
  validChatMessages,
  type ChatMessage,
} from '../agent/chat.ts';
import { readDraft } from '../common/tab-draft.ts';

function fakeScriptSource(write: NonNullable<BoundProvider['adapter']['script']>['write']): BoundProvider {
  return {
    credentials: { apiKey: 'test-key' },
    adapter: {
      manifest: {
        id: 'fake-script',
        name: 'Fake script',
        tagline: 'Test script source.',
        location: 'remote',
        stages: ['script'],
        worksInBrowser: true,
        dataSent: 'Prompt text.',
        credentials: [],
      },
      check: async () => ({ ok: true, message: 'OK' }),
      script: { write },
    },
  };
}

const ctx = () => ({ signal: new AbortController().signal, onProgress: () => undefined });

describe('agent chat message history and draft validation', () => {
  it('caps stored messages and validates tab draft payloads strictly', () => {
    const many = Array.from({ length: MAX_CHAT_MESSAGES + 5 }, (_, i) => chatMessage('user', `Turn ${i}`));
    const trimmed = appendMessages([], many);
    expect(trimmed).toHaveLength(MAX_CHAT_MESSAGES);
    expect(trimmed[0]!.text).toBe('Turn 5');
    expect(validChatMessages(trimmed)).toBe(true);

    const initial = { mode: 'storyboard' as 'storyboard' | 'chat', messages: [] as ChatMessage[] };
    const valid = (d: typeof initial) => (d.mode === 'storyboard' || d.mode === 'chat') && validChatMessages(d.messages);
    const saved = { mode: 'chat' as const, messages: [chatMessage('user', 'Shorter'), chatMessage('assistant', 'Updated', 2)] };
    expect(readDraft(saved, initial, valid)).toEqual(saved);

    const badPayloads: unknown[] = [
      [{ id: '', role: 'user', text: 'Hi' }],
      [{ id: '1', role: 'system', text: 'Hi' }],
      [{ id: '1', role: 'user', text: '   ' }],
      [{ id: '1', role: 'assistant', text: 'Ok', sceneCount: 0 }],
      [{ id: '1', role: 'assistant', text: 'Ok', sceneCount: 1.5 }],
      Array.from({ length: MAX_CHAT_MESSAGES + 1 }, (_, i) => chatMessage('user', `Msg ${i}`)),
    ];
    for (const bad of badPayloads) {
      expect(validChatMessages(bad)).toBe(false);
      expect(readDraft({ mode: 'chat', messages: bad }, initial, valid)).toBe(initial);
    }
  });

  it('includes brief, numbered current scenes, and only the most recent history in the prompt', () => {
    const history = Array.from({ length: MAX_PROMPT_HISTORY + 4 }, (_, i) =>
      chatMessage(i % 2 === 0 ? 'user' : 'assistant', `Message ${i}`),
    );
    const instruction = buildChatInstruction({
      brief: 'Launch our calendar app.',
      style: 'product',
      scenes: ['Scene one.', 'Scene two.'],
      history,
      message: 'Make scene two punchier.',
    });
    expect(instruction).toContain('Style: Product launch');
    expect(instruction).toContain('Initial brief:\nLaunch our calendar app.');
    expect(instruction).toContain('Scene 1: Scene one.\nScene 2: Scene two.');
    expect(instruction).not.toContain('Message 0');
    expect(instruction).toContain(`Message ${MAX_PROMPT_HISTORY + 3}`);
    expect(instruction).toContain('Latest request:\nMake scene two punchier.');
  });
});

describe('clarifying questions', () => {
  it('asks targeted questions when details are missing and stays quiet when the brief is specific', () => {
    expect(clarifyingQuestions('')).toHaveLength(3);
    const shortQ = clarifyingQuestions('Coffee app');
    expect(shortQ.length).toBeGreaterThanOrEqual(2);
    expect(formatQuestionsReply(shortQ)).toContain('1.');

    const specific = 'Create a product walkthrough for new customers showing three setup steps so they sign up and try the calendar today.';
    expect(clarifyingQuestions(specific)).toEqual([]);
    expect(formatQuestionsReply([])).toContain('already has clear details');
  });
});

describe('runChatTurn', () => {
  it('drafts an initial storyboard with a derived title, then refines scenes while preserving existing title', async () => {
    const calls: Array<{ instruction: string; targetSeconds?: number }> = [];
    const source = fakeScriptSource(async (req) => {
      calls.push(req);
      if (calls.length === 1) return { scenes: ['  Welcome to Acme.  ', 'Here is step one.'] };
      return { scenes: ['Welcome to Acme.', 'Step one is quick and easy.', 'Try it today.'] };
    });

    const first = await runChatTurn({
      brief: 'Introduce Acme.', style: 'explainer', seconds: 60, scenes: [], history: [], message: 'Write a two-scene intro.',
    }, source, ctx());
    expect(first.scenes).toEqual(['Welcome to Acme.', 'Here is step one.']);
    expect(first.nextTitle).toBe('Introduce Acme');
    expect(first.reply).toContain('Drafted 2 scenes');
    expect(calls[0]!.targetSeconds).toBe(60);

    const second = await runChatTurn({
      brief: 'Introduce Acme.',
      style: 'explainer',
      seconds: 60,
      scenes: first.scenes,
      history: [chatMessage('user', 'Write a two-scene intro.'), chatMessage('assistant', first.reply, 2)],
      message: 'Add a closing call to action.',
    }, source, ctx());
    expect(second.scenes).toEqual(['Welcome to Acme.', 'Step one is quick and easy.', 'Try it today.']);
    expect(second.nextTitle).toBeNull();
    expect(second.reply).toContain('Updated the storyboard to 3 scenes');
    expect(calls[1]!.instruction).toContain('Scene 1: Welcome to Acme.');
    expect(calls[1]!.instruction).toContain('User: Write a two-scene intro.');
  });

  it('notes honestly when the script source returns unchanged scenes', async () => {
    const source = fakeScriptSource(async () => ({ scenes: ['Hello.', 'Goodbye.'] }));
    const res = await runChatTurn({
      brief: '', style: 'explainer', seconds: 30, scenes: ['Hello.', 'Goodbye.'], history: [], message: 'Tighten this.',
    }, source, ctx());
    expect(res.reply).toContain('kept the same 2 scenes');
  });

  it('handles blank messages, missing sources, provider errors, and empty or invalid replies safely', async () => {
    const okSource = fakeScriptSource(async () => ({ scenes: ['Hi.'] }));
    await expect(runChatTurn({
      brief: '', style: 'explainer', seconds: 30, scenes: [], history: [], message: '   ',
    }, okSource, ctx())).rejects.toThrow('Write a message first.');

    await expect(runChatTurn({
      brief: '', style: 'explainer', seconds: 30, scenes: [], history: [], message: 'Hello',
    }, null, ctx())).rejects.toThrow('Choose a script source');

    const failSource = fakeScriptSource(async () => {
      throw new ProviderError('fake-script', 'rate-limit', 'Too many requests. Wait a moment.');
    });
    await expect(runChatTurn({
      brief: '', style: 'explainer', seconds: 30, scenes: [], history: [], message: 'Hello',
    }, failSource, ctx())).rejects.toThrow('Too many requests.');

    const emptySource = fakeScriptSource(async () => ({ scenes: ['   ', '\n'] }));
    await expect(runChatTurn({
      brief: '', style: 'explainer', seconds: 30, scenes: [], history: [], message: 'Hello',
    }, emptySource, ctx())).rejects.toThrow('No scenes came back.');

    const malformedSource = fakeScriptSource(async () => ({ scenes: null as unknown as string[] }));
    await expect(runChatTurn({
      brief: '', style: 'explainer', seconds: 30, scenes: [], history: [], message: 'Hello',
    }, malformedSource, ctx())).rejects.toThrow('invalid reply');

    const mixedSource = fakeScriptSource(vi.fn(async () => ({ scenes: [42 as unknown as string, 'Valid scene.'] })));
    const cleaned = await runChatTurn({
      brief: '', style: 'explainer', seconds: 30, scenes: [], history: [], message: 'Draft it.',
    }, mixedSource, ctx());
    expect(cleaned.scenes).toEqual(['Valid scene.']);
  });
});

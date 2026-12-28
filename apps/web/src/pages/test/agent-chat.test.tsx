// @vitest-environment jsdom
/** End-to-end Video Agent chat panel tests with real storage and a stand-in script provider. */
import 'fake-indexeddb/auto';
import { ProviderError, type ProviderAdapter } from '@openheygen/contracts';
import { openStore, type StudioStore } from '@openheygen/studio-core';
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { AppProvider } from '../../services.tsx';
import { StubProvider } from '../../stubs/ui.tsx';
import { setUpBrowser } from '../../test/browser.ts';
import VideoAgent from '../agent.tsx';

const scriptCalls: Array<{ instruction: string; targetSeconds?: number }> = [];
let nextReply: (() => Promise<{ scenes: string[] }>) | null = null;

vi.mock('@openheygen/providers', async (load) => {
  const real = await load<typeof import('@openheygen/providers')>();
  const writer: ProviderAdapter = {
    manifest: {
      id: 'mock-writer',
      name: 'Mock writer',
      tagline: 'Test script source.',
      location: 'remote',
      stages: ['script'],
      worksInBrowser: true,
      dataSent: 'Prompts go to the test writer.',
      credentials: [{ key: 'apiKey', label: 'API key', secret: true, required: true }],
    },
    check: async () => ({ ok: true, message: 'OK' }),
    script: {
      write: async (req) => {
        scriptCalls.push(req);
        if (nextReply) return nextReply();
        return { scenes: ['Default scene.'] };
      },
    },
  };
  const providers = [...real.providers, writer];
  return { ...real, providers, getProvider: (id: string) => providers.find((p) => p.manifest.id === id) };
});

let store: StudioStore; let root: Root; let n = 0;
beforeEach(async () => {
  setUpBrowser();
  localStorage.clear();
  sessionStorage.clear();
  scriptCalls.length = 0;
  nextReply = null;
  document.body.innerHTML = '<div id="root"></div>';
  store = await openStore(`agent-chat-${n++}`);
});
afterEach(async () => { await act(async () => root.unmount()); });

async function openAgent(): Promise<void> {
  location.hash = '#/agent';
  root = createRoot(document.getElementById('root')!);
  await act(async () => root.render(<AppProvider store={store}><StubProvider><VideoAgent /></StubProvider></AppProvider>));
  await until('agent heading', () => document.querySelector('h1'));
}

async function until<T>(what: string, find: () => T | null | undefined | false): Promise<T> {
  for (let i = 0; i < 300; i++) {
    const hit = find();
    if (hit) return hit;
    await act(async () => { await new Promise((r) => { setTimeout(r, 10); }); });
  }
  throw new Error(`Never found: ${what}. On screen: ${document.body.textContent?.slice(0, 1500)}`);
}

const click = async (e: HTMLElement) => {
  await until('button enabled', () => !(e as HTMLButtonElement).disabled);
  await act(async () => { e.focus(); e.click(); });
};

const namedButton = (label: string) =>
  until(`button ${label}`, () => [...document.querySelectorAll<HTMLButtonElement>('button')].find((b) => (b.getAttribute('aria-label') ?? b.textContent ?? '').trim().startsWith(label)));

const type = (e: HTMLInputElement | HTMLTextAreaElement, text: string) => act(async () => {
  Object.getOwnPropertyDescriptor(Object.getPrototypeOf(e), 'value')!.set!.call(e, text);
  e.dispatchEvent(new Event('input', { bubbles: true }));
});

const storyboardDraft = {
  text: 'Introduce the workshop.', title: 'Welcome', aspect: '9:16', seconds: 30, style: 'training', split: 'sentence',
  rows: [{ id: 'first', text: 'Meet the team.' }, { id: 'second', text: 'Bring a notebook.' }],
  avatarId: 'presenter', kitId: 'brand', voice: null,
};

test('restores a draft saved before chat without losing the brief, edited scenes or settings', async () => {
  sessionStorage.setItem('ov.draft.agent', JSON.stringify(storyboardDraft));
  await openAgent();

  expect(document.querySelector<HTMLTextAreaElement>('#agent-idea')?.value).toBe(storyboardDraft.text);
  expect([...document.querySelectorAll<HTMLTextAreaElement>('.ag-plan textarea')].map((row) => row.value))
    .toEqual(storyboardDraft.rows.map((row) => row.text));
  expect(JSON.parse(sessionStorage.getItem('ov.draft.agent') ?? 'null'))
    .toEqual({ ...storyboardDraft, mode: 'storyboard', messages: [] });
  expect(scriptCalls).toHaveLength(0);
});

test('does not treat an incomplete chat draft as a pre-chat storyboard', async () => {
  sessionStorage.setItem('ov.draft.agent', JSON.stringify({ ...storyboardDraft, mode: 'chat' }));
  await openAgent();

  expect(sessionStorage.getItem('ov.draft.agent')).toBeNull();
});

test('chat mode shows an honest setup notice without a script source and never nests forms', async () => {
  await openAgent();
  await click(await namedButton('Way of working: storyboard'));
  await click(await namedButton('Chat'));
  await until('chat section', () => document.querySelector('.ag-chat'));

  expect(document.querySelector('form form')).toBeNull();
  expect(document.body.textContent).toContain('Chatting with the agent needs an AI source.');
  const send = await namedButton('Draft scenes');
  expect(send.disabled).toBe(true);

  // Local clarifying check still works with zero remote calls.
  await click(await namedButton('Check what is unclear'));
  await until('questions reply', () => document.querySelector('.ag-chat-msg[data-role="assistant"]'));
  expect(document.querySelector('.ag-chat-msg')?.textContent).toContain('Before drafting');
  expect(scriptCalls).toHaveLength(0);
}, 15_000);

test('opening the scene picture stub explains the cost check without submitting a chat message', async () => {
  localStorage.setItem('ov.settings', JSON.stringify({ sources: { script: 'mock-writer' } }));
  sessionStorage.setItem('ov.keys.mock-writer', '{"apiKey":"k"}');
  await openAgent();
  await click(await namedButton('Way of working: storyboard'));
  await click(await namedButton('Chat'));
  const input = document.querySelector<HTMLTextAreaElement>('#agent-chat-input')!;
  await type(input, 'Keep the opening scene.');
  await click(await namedButton('Scene pictures'));

  const dialog = document.querySelector('dialog[open][aria-label="Not built yet"]');
  expect(dialog?.textContent).toContain('before each paid request');
  expect(input.value).toBe('Keep the opening scene.');
  expect(scriptCalls).toHaveLength(0);
});

test('multi-turn chat refines scenes, keeps tab draft, supports undo, and preserves input on errors', async () => {
  localStorage.setItem('ov.settings', JSON.stringify({ sources: { script: 'mock-writer' } }));
  sessionStorage.setItem('ov.keys.mock-writer', '{"apiKey":"k"}');

  await openAgent();
  await click(await namedButton('Way of working: storyboard'));
  await click(await namedButton('Chat'));
  const chatInput = await until('chat input', () => document.querySelector<HTMLTextAreaElement>('#agent-chat-input'));

  // Turn 1: draft initial storyboard.
  nextReply = async () => ({ scenes: ['Hello team.', 'Here is our weekly update.'] });
  await type(chatInput, 'Draft a short team update.');
  await click(await namedButton('Draft scenes'));
  await until('storyboard scenes', () => document.querySelectorAll('.ag-plan textarea').length === 2);
  expect([...document.querySelectorAll<HTMLTextAreaElement>('.ag-plan textarea')].map((t) => t.value))
    .toEqual(['Hello team.', 'Here is our weekly update.']);
  expect(chatInput.value).toBe('');

  // Tab draft persists mode + chat messages.
  const saved = JSON.parse(sessionStorage.getItem('ov.draft.agent') ?? '{}');
  expect(saved.mode).toBe('chat');
  expect(saved.messages).toHaveLength(2);

  // Turn 2: refine scenes with conversation history.
  nextReply = async () => ({ scenes: ['Quick hello team!', 'Two wins this week.', 'See you Monday.'] });
  await type(chatInput, 'Make it punchier and add a sign-off.');
  await click(await namedButton('Refine scenes'));
  await until('three refined scenes', () => document.querySelectorAll('.ag-plan textarea').length === 3);
  expect(scriptCalls[1]!.instruction).toContain('Scene 1: Hello team.');
  expect(scriptCalls[1]!.instruction).toContain('User: Draft a short team update.');
  expect(scriptCalls[1]!.instruction).toContain('Make it punchier and add a sign-off.');

  // Undo restores Turn 1 storyboard safely.
  await click(await namedButton('Undo last storyboard change'));
  await until('two restored scenes', () => document.querySelectorAll('.ag-plan textarea').length === 2);
  expect([...document.querySelectorAll<HTMLTextAreaElement>('.ag-plan textarea')].map((t) => t.value))
    .toEqual(['Hello team.', 'Here is our weekly update.']);

  // Provider error keeps storyboard intact and preserves the user's message in the input.
  nextReply = async () => { throw new ProviderError('mock-writer', 'network', 'Writer is offline.'); };
  await type(chatInput, 'Add a question at the end.');
  await click(await namedButton('Refine scenes'));
  await until('error notice', () => document.body.textContent?.includes('Writer is offline.'));
  expect([...document.querySelectorAll<HTMLTextAreaElement>('.ag-plan textarea')].map((t) => t.value))
    .toEqual(['Hello team.', 'Here is our weekly update.']);
  expect(chatInput.value).toBe('Add a question at the end.');

  // Empty reply also shows an error and leaves storyboard intact.
  nextReply = async () => ({ scenes: [] });
  await click(await namedButton('Refine scenes'));
  await until('empty reply error', () => document.body.textContent?.includes('No scenes came back.'));
  expect(document.querySelectorAll('.ag-plan textarea')).toHaveLength(2);

  // Clear chat removes messages without touching the storyboard.
  await click(await namedButton('Clear chat'));
  await until('empty chat', () => document.querySelectorAll('.ag-chat-msg').length === 0);
  expect(document.querySelectorAll('.ag-plan textarea')).toHaveLength(2);
}, 15_000);

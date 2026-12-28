/** Compact chat panel for talking through and refining the Video Agent storyboard. */
import { Button, IconButton } from '@openheygen/ui-theme';
import { HelpCircle, Send, Trash2, Undo2 } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { StubButton } from '../../stubs/ui.tsx';
import { plural } from '../common/format.ts';
import { SetupNotice } from '../common/sources.tsx';
import { MAX_MESSAGE_CHARS, type ChatMessage } from './chat.ts';
import './chat.css';

const REFINE_PROMPTS = [
  'Make each scene shorter and punchier.',
  'Start with a stronger opening hook.',
  'Add a clear closing call to action.',
];

const START_PROMPTS = [
  'Draft a three-scene overview from my idea.',
  'Make the tone friendly and beginner-friendly.',
  'Focus on the problem, solution, and next step.',
];

export interface AgentChatProps {
  messages: ChatMessage[];
  hasPlan: boolean;
  canUndo: boolean;
  writes: boolean;
  busy: boolean;
  onSend: (message: string) => Promise<boolean>;
  onAskUnclear: () => void;
  onUndo: () => void;
  onClear: () => void;
}

export function AgentChat({
  messages, hasPlan, canUndo, writes, busy, onSend, onAskUnclear, onUndo, onClear,
}: AgentChatProps) {
  const [input, setInput] = useState('');
  const logRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    const el = logRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [messages.length]);

  const submit = async () => {
    const text = input.trim();
    if (!text || !writes || busy) return;
    const ok = await onSend(text);
    if (ok) {
      setInput('');
      inputRef.current?.focus();
    }
  };

  const prompts = hasPlan ? REFINE_PROMPTS : START_PROMPTS;

  return (
    <section className="ag-chat" aria-labelledby="ag-chat-title">
      <header className="ag-chat-head">
        <h2 id="ag-chat-title">Plan chat</h2>
        <span>{messages.length ? plural(messages.length, 'message') : 'Stays in this tab'}</span>
        <div className="ag-chat-actions">
          <IconButton label="Undo last storyboard change" disabled={!canUndo || busy} onClick={onUndo}>
            <Undo2 size={16} aria-hidden="true" />
          </IconButton>
          <Button variant="quiet" disabled={!messages.length || busy} onClick={onClear}>
            <Trash2 size={15} aria-hidden="true" />Clear chat
          </Button>
        </div>
      </header>

      {!writes ? (
        <SetupNotice stage="script" purpose="Chatting with the agent">
          You can still use Storyboard mode to split text in this browser.
        </SetupNotice>
      ) : null}

      <div ref={logRef} className="ag-chat-log" role="log" aria-live="polite" aria-label="Conversation with the video agent">
        {messages.length ? messages.map((m) => (
          <article key={m.id} className="ag-chat-msg" data-role={m.role}>
            <div className="ag-chat-meta">
              <b>{m.role === 'user' ? 'You' : 'Agent'}</b>
              {m.sceneCount ? <span className="chip chip-ok">{plural(m.sceneCount, 'scene')}</span> : null}
            </div>
            <p dir="auto">{m.text}</p>
          </article>
        )) : (
          <div className="ag-chat-empty">
            <p>
              {hasPlan
                ? 'Ask for changes to the storyboard below in plain words. Earlier messages stay in this tab, and every update can be undone.'
                : 'Describe what you want or check what is unclear first. Earlier messages stay in this tab while you shape the plan.'}
            </p>
            <div className="ag-chat-prompts" role="group" aria-label="Suggested follow-ups">
              {prompts.map((prompt) => (
                <button
                  key={prompt}
                  type="button"
                  disabled={busy}
                  onClick={() => { setInput(prompt); inputRef.current?.focus(); }}
                >
                  {prompt}
                </button>
              ))}
            </div>
          </div>
        )}
      </div>

      <form
        className="ag-chat-form"
        onSubmit={(e) => {
          e.preventDefault();
          void submit();
        }}
      >
        <label className="sr-only" htmlFor="agent-chat-input">Message for the video agent</label>
        <textarea
          id="agent-chat-input"
          ref={inputRef}
          dir="auto"
          className="input"
          rows={2}
          maxLength={MAX_MESSAGE_CHARS}
          disabled={busy || !writes}
          placeholder={
            !writes
              ? 'Choose a script source in AI sources to chat.'
              : hasPlan
                ? 'Ask to shorten a scene, change the tone, or add a closing question...'
                : 'Tell the agent what to write, or answer its questions...'
          }
          value={input}
          onChange={(e) => setInput(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
              e.preventDefault();
              void submit();
            }
          }}
        />
        <div className="ag-chat-foot">
          <div className="ag-chat-foot-left">
            <Button type="button" variant="quiet" disabled={busy} onClick={onAskUnclear}>
              <HelpCircle size={15} aria-hidden="true" />Check what is unclear
            </Button>
            <StubButton stub="agent-scene-images" className="btn btn-quiet" disabled={busy}>
              Scene pictures (planned)
            </StubButton>
          </div>
          <Button type="submit" variant="primary" disabled={!writes || !input.trim() || busy}>
            <Send size={15} aria-hidden="true" />{hasPlan ? 'Refine scenes' : 'Draft scenes'}
          </Button>
        </div>
        {writes ? (
          <p className="small muted">
            Your script source receives your brief, current scenes and recent messages. It may charge you. No price is available in advance.
          </p>
        ) : null}
      </form>
    </section>
  );
}

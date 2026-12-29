import { expect, test, vi } from 'vitest';
import { example, knowledge, transcript } from './live-context.ts';
import { pcm16 } from './live-video.ts';
import { WebSocketSignaling } from '../../lib/vendor/simli/signaling/WebSocketSignaling.ts';
import { Logger, LogLevel } from '../../lib/vendor/simli/Logger.ts';

test('finds a topic in local notes and does not volunteer an unrelated answer', () => {
  const notes = knowledge(example.notes);
  expect(notes.match('What are your hours?')?.topic).toBe('Opening hours');
  expect(notes.match('Can you provide ink?')?.topic).toBe('Supplies');
  expect(notes.match('Tell me your salary')).toBeUndefined();
  expect(notes.match('can you tell me?')).toBeUndefined();
  expect(knowledge('When | This Friday.').match('when')?.answer).toBe('This Friday.');
  expect(() => knowledge('Where | Paris\nwhere | London')).toThrow(/different topic/);
  expect(() => knowledge('Hours')).toThrow(/Separate/);
  expect(() => knowledge('topic | ' + 'a'.repeat(501))).toThrow(/500/);
});

test('transcript keeps latency and interruptions and excludes credentials', () => {
  const file = transcript([{speaker:'You',text:'Hours?'},{speaker:'Avatar',text:'Until five.',latency:342,interrupted:true}]);
  expect(file).toBe('You\nHours?\n\nAvatar (342 ms) [interrupted]\nUntil five.');
});

test('sends signed 16-bit little-endian speech and the SDK skip and hang-up commands', () => {
  const sent: unknown[] = [];
  class Socket extends EventTarget {
    static OPEN = 1;
    readyState = Socket.OPEN;
    close() { this.readyState = 3; }
    send(data: unknown) { sent.push(data); }
  }
  vi.stubGlobal('WebSocket',Socket);
  try {
    const channel = new WebSocketSignaling('wss://example.invalid',new Logger(LogLevel.CRITICAL));
    channel.sendAudioData(pcm16(Float32Array.of(-2,0,.5,1)));
    channel.sendSignal('SKIP');
    channel.sendSignal('DONE');
    channel.disconnect();
    expect(sent).toEqual([Uint8Array.of(0,128,0,0,0,64,255,127),'SKIP','DONE']);
    expect(() => channel.sendSignal('SKIP')).toThrow(/Invalid State/);
  } finally { vi.unstubAllGlobals(); }
});

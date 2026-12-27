import { expect, test } from 'vitest';
import { podcastProject } from './build.ts';
import { parseTalk } from './turns.ts';

test('turns follow the names, and a line without one goes on', () => {
  const talk = parseTalk('Host: Welcome.\nMore of it.\n\n**Dr. Lee:** Thanks. Here is the thing: it works.\nhost：Great.\nSee https://example.com now.');
  expect(talk.names).toEqual(['Host', 'Dr. Lee']);
  expect(talk.turns).toEqual([
    { speaker: 0, text: 'Welcome. More of it.' }, { speaker: 1, text: 'Thanks. Here is the thing: it works.' }, { speaker: 0, text: 'Great. See https://example.com now.' },
  ]);
});

test('says what is wrong with a script', () => {
  expect(parseTalk('Hello there.').error).toMatch(/Start the first line/);
  expect(parseTalk('A: Hi.\nA: Again.').error).toMatch(/second speaker/);
  expect(parseTalk('A: 1\nB: 2\nC: 3').error).toMatch(/more than two/);
});

test('each turn becomes a scene with its own avatar, voice and name tag', () => {
  const voice = (voiceId: string) => ({ providerId: 'p', voiceId, name: voiceId, speed: 1, volume: 1 });
  const project = podcastProject('Show', '16:9', parseTalk('A: Hi.\nB: Hello.\nA: Bye.'), [{ avatarId: 'x', voice: voice('one') }, { avatarId: 'y', voice: voice('two') }], true);
  expect(project.scenes.map((s) => [s.avatarId, s.voice?.voiceId, s.script])).toEqual([['x', 'one', 'Hi.'], ['y', 'two', 'Hello.'], ['x', 'one', 'Bye.']]);
  expect(project.scenes[1]!.elements).toMatchObject([{ type: 'text', text: 'B' }]);
});

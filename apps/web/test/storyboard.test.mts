import { execFileSync } from 'node:child_process';
import { test, expect } from 'vitest';
import { readStoryboard, samplePlan, storyboardProject } from '../src/pages/platform/storyboard.ts';
const server = (args: unknown) => {
  const input = [
    { id: 1, method: 'initialize', params: { protocolVersion: '2025-06-18' } },
    { method: 'notifications/initialized' },
    { id: 2, method: 'tools/list' },
    { id: 3, method: 'tools/call', params: { name: 'make_storyboard', arguments: args } },
  ]
    .map((req) => JSON.stringify({ ...req, jsonrpc: '2.0' }))
    .join('\n');
  return execFileSync(process.execPath, ['apps/web/public/openheygen-mcp.mjs'], { input, encoding: 'utf8' })
    .trim()
    .split('\n')
    .map((line) => JSON.parse(line));
};
test('a stdio MCP session advertises the tool and hands an editable scene list to Studio', () => {
  const messages = server({ ...samplePlan, token: 'ignored' });
  expect(messages).toHaveLength(3);
  expect(messages[0].result.protocolVersion).toBe('2025-06-18');
  expect(messages[1].result.tools[0].name).toBe('make_storyboard');
  const content = messages[2].result.content[0].text;
  expect(content).not.toContain('ignored');
  expect(readStoryboard(content)).toEqual(samplePlan);
});
test('the local tool returns a tool error for an empty storyboard', () => {
  expect(server({ ...samplePlan, scenes: [] })[2].result.isError).toBe(true);
});
test('scene validation rejects blank narration and oversized imports', () => {
  expect(() => readStoryboard(JSON.stringify({ ...samplePlan, scenes: [{ heading: 'Hello', script: '  ' }] }))).toThrow(
    'script',
  );
  expect(() => readStoryboard('0'.repeat(1_000_001))).toThrow('1 MB');
});
test('pasted code blocks supply text only and new layer identifiers', () => {
  const plan = readStoryboard(
    '\x60\x60\x60json\n' + JSON.stringify({ ...samplePlan, avatarId: 'unverified' }) + '\n\x60\x60\x60',
  );
  const a = storyboardProject(plan),
    b = storyboardProject(plan);
  expect(a.scenes[0]!.avatarId).toBe(null);
  expect(a.scenes[0]!.elements[0]!.id).not.toBe(b.scenes[0]!.elements[0]!.id);
});

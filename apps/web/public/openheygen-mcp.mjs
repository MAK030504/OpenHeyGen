// OpenHeyGen local MCP server. No network, filesystem access, credentials or rendering.
// Run with node openheygen-mcp.mjs in an MCP client using stdio.
import { createInterface } from 'node:readline';
import { pathToFileURL } from 'node:url';
export const tool = {
  name: 'make_storyboard',
  annotations: { readOnlyHint: true, destructiveHint: false, openWorldHint: false },
  description:
    'Check a narrated video plan and return the JSON to paste into OpenHeyGen. Provide the full JSON to the user. Does not render or save a file.',
  inputSchema: {
    type: 'object',
    additionalProperties: false,
    required: ['title', 'aspect', 'scenes'],
    properties: {
      title: { type: 'string', minLength: 1, maxLength: 120 },
      aspect: { type: 'string', enum: ['16:9', '9:16', '1:1'] },
      scenes: {
        type: 'array',
        minItems: 1,
        maxItems: 60,
        items: {
          type: 'object',
          additionalProperties: false,
          required: ['heading', 'script'],
          properties: {
            heading: { type: 'string', minLength: 1, maxLength: 100 },
            script: { type: 'string', minLength: 1, maxLength: 4000 },
          },
        },
      },
    },
  },
};
const valid = (s, limit) => typeof s === 'string' && s.trim().length && s.length <= limit;
export function storyboard(input) {
  if (
    !valid(input?.title, 120) ||
    !tool.inputSchema.properties.aspect.enum.includes(input.aspect) ||
    !Array.isArray(input.scenes) ||
    input.scenes.length < 1 ||
    input.scenes.length > 60 ||
    !input.scenes.every((s) => valid(s?.heading, 100) && valid(s.script, 4000))
  ) {
    return {
      isError: true,
      content: [
        {
          type: 'text',
          text: 'Use a title of 1–120 characters, aspect 16:9, 9:16 or 1:1 and 1–60 scenes. Each needs a heading of 1–100 characters and a script of 1–4000 characters.',
        },
      ],
    };
  }
  const scenes = input.scenes.map((s) => ({ heading: s.heading.trim(), script: s.script.trim() }));
  const text = JSON.stringify({ title: input.title.trim(), aspect: input.aspect, scenes });
  return { content: [{ type: 'text', text }] };
}
const send = (id, data) => process.stdout.write(JSON.stringify({ jsonrpc: '2.0', id, ...data }) + '\n');
const fail = (id, code, message) => send(id, { error: { code, message } });
let initialized = false;
// Some Node releases between 22.18 and 24.2 lack import.meta.main.
const standalone = import.meta.main ?? (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url);
const versions = ['2025-11-25', '2025-06-18', '2025-03-26', '2024-11-05'];
if (standalone) for await (const line of createInterface({ input: process.stdin, crlfDelay: Infinity })) {
  let req;
  try {
    req = JSON.parse(line);
  } catch {
    fail(null, -32700, 'Invalid JSON');
    continue;
  }
  if (req?.jsonrpc !== '2.0' || typeof req.method !== 'string') {
    fail(null, -32600, 'Invalid request');
    continue;
  }
  const { id, method, params } = req;
  if (id === undefined) continue;
  if (method === 'initialize') {
    initialized = true;
    send(id, {
      result: {
        protocolVersion: versions.includes(params?.protocolVersion) ? params.protocolVersion : versions[0],
        capabilities: { tools: {} },
        serverInfo: { name: 'openheygen-storyboard', version: '1.0.0' },
      },
    });
  } else if (method === 'ping') send(id, { result: {} });
  else if (!initialized) fail(id, -32600, 'Initialize the session first');
  else if (method === 'tools/list') send(id, { result: { tools: [tool] } });
  else if (method === 'tools/call') {
    if (params?.name !== tool.name) fail(id, -32602, 'Unknown tool');
    else send(id, { result: storyboard(params.arguments) });
  } else fail(id, -32601, 'Method not found');
}

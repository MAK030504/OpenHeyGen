import test from 'node:test';
import assert from 'node:assert/strict';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { InMemoryTransport } from '@modelcontextprotocol/sdk/inMemory.js';
import { connector } from './main.mjs';

test('official SDK negotiates an isolated storyboard-only session', async()=>{
  const [a,b]=InMemoryTransport.createLinkedPair();
  const server=connector(['storyboard:write']);
  const client=new Client({name:'studio-test',version:'1.0.0'});
  try {
    await server.connect(a);
    await client.connect(b);
    const {tools}=await client.listTools();
    assert.deepEqual(tools.map(t=>t.name),['make_storyboard']);
    const plan={title:'Sky',aspect:'16:9',scenes:[{heading:'Night',script:'Watch the stars.'}]};
    const result=await client.callTool({name:'make_storyboard',arguments:plan});
    assert.deepEqual(JSON.parse(result.content[0].text),plan);
    const denied=await client.callTool({name:'render_project',arguments:{}});
    assert.equal(denied.isError,true);
  } finally { await client.close(); await server.close(); }
});

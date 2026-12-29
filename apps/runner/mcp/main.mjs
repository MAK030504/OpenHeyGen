import { createServer } from 'node:http';
import { pathToFileURL } from 'node:url';
import { Server } from '@modelcontextprotocol/sdk/server/index.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { StreamableHTTPServerTransport } from '@modelcontextprotocol/sdk/server/streamableHttp.js';
import { CallToolRequestSchema, ListToolsRequestSchema } from '@modelcontextprotocol/sdk/types.js';
import { createTools, required } from './tools.mjs';
import { protect } from './oauth.mjs';

export function connector(scopes, {streamable=false}={}) {
  const api=createTools({
    token:process.env.OPENHEYGEN_API_TOKEN,
    port:Number(process.env.OPENHEYGEN_API_PORT || 5278),
    scopes,
    // A dropped HTTP stream is not a cancel request. Hosted clients use cancel_job.
    cancelOnAbort:!streamable,
  });
  const server=new Server({name:'openheygen',version:'1.0.0'}, {capabilities:{tools:{}}});
  server.setRequestHandler(ListToolsRequestSchema,async (_request,context)=>({
    tools:(await api.available(context.signal)).tools,
  }));
  server.setRequestHandler(CallToolRequestSchema,({params},context)=>api.authorizedCall(params,context));
  return server;
}

function hosted() {
  // Hosted project actions require an explicit grant in addition to a Studio key.
  const auth=protect({...process.env,MCP_SCOPES:process.env.MCP_SCOPES || 'storyboard:write'});
  const port=Number(process.env.MCP_PORT || 5279);
  if (!Number.isInteger(port) || port<1024 || port>65535) throw Error('Choose a valid MCP port.');
  // Serve only through an HTTPS reverse proxy that preserves the canonical Host.
  createServer(async (req,res)=>{
    const fail=(status,message,challenge)=>{
      if(res.headersSent) return res.destroy();
      if(challenge)res.setHeader('WWW-Authenticate',challenge);
      res.writeHead(status,{'Content-Type':'application/json'});
      res.end(JSON.stringify({error:message}));
    };
    try {
      res.setHeader('Cache-Control','no-store');
      if (req.headers.host!==auth.endpoint.host) return fail(403,'Unexpected host');
      if (req.method==='GET' && [auth.path,'/.well-known/oauth-protected-resource'].includes(req.url)) {
        res.writeHead(200,{'Content-Type':'application/json','Access-Control-Allow-Origin':'*'});
        res.end(JSON.stringify(auth.metadata));
        return;
      }
      if(req.url!=='/mcp') return fail(404,'Unknown endpoint');
      const origin=req.headers.origin;
      if(origin!==undefined) {
        if(origin!==auth.endpoint.origin && origin!==auth.origin) return fail(403,'Unexpected origin');
        res.setHeader('Access-Control-Allow-Origin',origin);
        res.setHeader('Access-Control-Expose-Headers','WWW-Authenticate, MCP-Protocol-Version');
        res.setHeader('Vary','Origin');
        if(req.method==='OPTIONS') {
          res.setHeader('Access-Control-Allow-Methods','POST, GET');
          res.setHeader('Access-Control-Allow-Headers','Authorization, Content-Type, MCP-Protocol-Version, Last-Event-ID');
          res.writeHead(204);
          res.end();
          return;
        }
      }
      const scopes=await auth.authorize(req.headers.authorization);
      if (!scopes) return fail(401,'Sign in to connect.',auth.challenge());
      if (req.method!=='POST') {
        res.setHeader('Allow','POST');
        return fail(405,'Use POST.');
      }
      if (!/^application\/json\b/i.test(req.headers['content-type']??'')) return fail(415,'Use JSON.');
      let size=0;
      const parts=[];
      for await (const chunk of req.iterator({destroyOnReturn:false})) {
        if ((size+=chunk.length)>1_000_000) { req.resume(); return fail(413,'Request too large.'); }
        parts.push(chunk);
      }
      let body;
      try {body=JSON.parse(Buffer.concat(parts));} catch {return fail(400,'Invalid JSON.');}
      const needed=new Set(['storyboard:write']);
      if (body?.method==='tools/call') for(const scope of required(body.params?.name)) needed.add(scope);
      if (![...needed].every(scope=>auth.metadata.scopes_supported.includes(scope)))
        return fail(403,'This operation is disabled on this connector.');
      if (![...needed].every(scope=>scopes.includes(scope)))
        return fail(403,'Missing permission.',auth.challenge([...new Set([...scopes,...needed])],'insufficient_scope'));
      const server=connector(scopes,{streamable:true});
      const transport=new StreamableHTTPServerTransport({sessionIdGenerator:undefined});
      res.once('close',()=>void server.close().catch(()=>{}));
      await server.connect(transport);
      await transport.handleRequest(req,res,body);
    } catch {fail(500,'The connector could not complete this request.');}
  }).listen(port,'127.0.0.1');
}

if (import.meta.main ?? (process.argv[1] && pathToFileURL(process.argv[1]).href===import.meta.url)) {
  if (process.argv.includes('--http')) hosted();
  else await connector().connect(new StdioServerTransport());
}

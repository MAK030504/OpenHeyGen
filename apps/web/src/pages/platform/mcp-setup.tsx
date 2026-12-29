import { Copy, Download } from 'lucide-react';
import { useState } from 'react';

function ClientConfig({ client, projects }: { client: string; projects: boolean }) {
  const [path, enter] = useState('');
  const [status, report] = useState('');
  const file = projects ? 'main.mjs' : 'openheygen-mcp.mjs';
  const valid = /^(?:\/|[A-Za-z]:[\\/])/.test(path) &&
    path.split(/[\\/]/).at(-1) === file && !/[\u0000-\u001f]/.test(path);
  // Pass a file name to Node. Never ask the browser or the chat for the private key.
  const args = projects ? ['--env-file=' + path.slice(0, -file.length) + '.env.studio', path] : [path];
  const toml = client === 'Codex';
  const config = toml
    ? '[mcp_servers.openheygen]\ncommand = "node"\nargs = ' + JSON.stringify(args)
    : JSON.stringify({ mcpServers: { openheygen: {
        ...(client === 'Cursor' && { type: 'stdio' }), command: 'node', args,
      } } }, null, 2);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(config);
      report('Configuration copied.');
    } catch {
      report('Clipboard access is blocked. Select and copy the configuration above.');
    }
  };
  return (
    <div className="pg-stack">
      <label className="field">
        <span>Full path to {file}</span>
        <input
          className="input"
          autoComplete="off"
          value={path}
          placeholder={'/path/to/' + file}
          onChange={(e) => { enter(e.target.value); report(''); }}
        />
      </label>
      {valid ? <>
        <p>Add this entry to {client === 'Codex' ? 'config.toml' : client === 'Cursor' ? 'mcp.json' : 'your client’s MCP settings'} and restart the client.</p>
        <pre className="card pg-panel" style={{ margin: 0, whiteSpace: 'pre-wrap' }}>{config}</pre>
        <div className="pg-row">
          <button type="button" className="btn" onClick={() => void copy()}>
            <Copy size={16} />Copy configuration
          </button>
          <span role="status">{status}</span>
        </div>
        <p>{projects
          ? 'Ask your agent to list shared projects. If it can only check storyboards, check the service and the key permissions.'
          : 'Ask your agent to run make_storyboard on a scene plan, then paste the full reply into Studio.'}</p>
      </> : path && <p role="alert">Enter the absolute path ending in {file}.</p>}
    </div>
  );
}

function HostedSetup({ projects }: { projects: boolean }) {
  return <>
    <p>Use your own HTTPS host and OAuth provider. Keep the Studio service private on the same machine as the connector.</p>
    <ol className="pg-stack" style={{ listStyle: 'decimal', paddingInlineStart: 24 }}>
      <li>Register the client and its exact redirect address with an OAuth issuer that supports discovery and PKCE.</li>
      <li>Set <code>MCP_RESOURCE</code> to your public HTTPS address ending in <code>/mcp</code>. Set <code>MCP_ISSUER</code>, <code>MCP_JWKS</code>, <code>MCP_CLIENT_ID</code> and <code>MCP_SUBJECT</code> to the issuer URL, key set URL, client ID and authorized user ID.</li>
      <li>Use that resource as the audience. The issuer must sign <code>at+jwt</code> access tokens with RS256 or ES256. Include issuer, subject, client_id, issue time, expiry and a space-separated scope claim.</li>
      <li>Grant <code>storyboard:write</code>{projects && <> and the same read or export scopes as the Studio key</>}. For a browser client, set <code>MCP_ORIGIN</code> to its exact HTTPS origin.</li>
      {projects && <li>Set <code>OPENHEYGEN_API_TOKEN</code> in the connector’s private environment. Keep it separate from OAuth tokens. Set <code>MCP_SCOPES</code> to the space-separated list of granted permissions, including <code>storyboard:write</code>. Without it the hosted connector only checks storyboards.</li>}
      <li>Run <code>npm run hosted</code>. Forward <code>/mcp</code> and <code>/.well-known/oauth-protected-resource/mcp</code> through HTTPS to <code>127.0.0.1:5279</code>. Preserve the public Host header and allow streaming responses.</li>
      <li>Add your resource address as a Streamable HTTP server in the client. Sign in as the configured user and confirm that only the permitted tools appear.</li>
    </ol>
  </>;
}

export function McpSetup({ client }: { client: string }) {
  const [projects, includeProjects] = useState(false);
  const [remote, setRemote] = useState(false);
  const hosted = client === 'ChatGPT' || remote;
  const archive = projects || hosted;
  return (
    <details className="card" style={{ padding: 18, overflowWrap: 'anywhere' }}>
      <summary style={{ cursor: 'pointer', fontWeight: 600 }}>Advanced · connect an agent with MCP</summary>
      <div className="pg-stack" style={{ marginTop: 14 }}>
        <p>Use Node.js 22.18 or later. You can always paste a storyboard without connecting an agent.</p>
        {client === 'ChatGPT' ? <p>For ChatGPT on the web, use a hosted connector. Choose a desktop client above for local setup.</p> :
          <label className="pg-choice">
            <input type="checkbox" checked={remote} onChange={(e) => setRemote(e.target.checked)} />
            Use a hosted connector with OAuth
          </label>}
        <label className="pg-choice">
          <input type="checkbox" checked={projects} onChange={(e) => includeProjects(e.target.checked)} />
          Connect to project copies and exports
        </label>
        <div className="pg-row">
          {archive
            ? <a className="btn" href="./studio-mcp.zip" download="studio-mcp.zip"><Download size={16} />Download connector</a>
            : <a className="btn" href="./openheygen-mcp.mjs" download="openheygen-mcp.mjs"><Download size={16} />Download local tool</a>}
        </div>
        {archive
          ? <p>Extract the ZIP into a private folder. In that folder run <code>npm install --ignore-scripts</code>.</p>
          : <p>The single file checks storyboards offline. It cannot open projects or use the network.</p>}
        {projects && <>
          <p>The agent can access all copies you send to the local service. A key with export permission can start exports. Only share copies you want the agent to see.</p>
          <ol className="pg-stack" style={{ listStyle: 'decimal', paddingInlineStart: 24 }}>
            <li>Open <a href="#/projects?code=1" target="_blank" rel="noopener noreferrer">local app access</a>, pair the service and send a copy. For exports, send a copy marked ready to export and keep the service open.</li>
            <li>Under Access, issue a key with <code>projects:read</code> to list copies and read storyboards. For exports add <code>jobs:read</code> and <code>jobs:run</code>. Never use the private session code or paste a key into chat.</li>
            {!hosted && <li>Beside <code>main.mjs</code>, create a private <code>.env.studio</code> file with one line, <code>OPENHEYGEN_API_TOKEN=YOUR_KEY</code>. Replace YOUR_KEY with the scoped key. Keep the file out of shared folders.</li>}
            <li>If you changed the local service port, set <code>OPENHEYGEN_API_PORT</code> {hosted ? 'in the connector environment' : 'on a second line in .env.studio'}.</li>
          </ol>
        </>}
        {hosted ? <HostedSetup projects={projects} /> : <ClientConfig key={client + projects} client={client} projects={projects} />}
        {projects && <p>Ask for the storyboard from a shared copy and paste the reply above to edit a new project. For an export, confirm the revision and format. Ask for progress or cancel by job ID. Download the file in Exports and results. Revoke the key under Access to disconnect.</p>}
      </div>
    </details>
  );
}

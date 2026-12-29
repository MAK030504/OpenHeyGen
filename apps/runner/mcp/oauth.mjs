import { createRemoteJWKSet, jwtVerify } from 'jose';
import { allScopes } from './tools.mjs';

function https(input) {
  const url=URL.parse(input);
  if (!url || url.protocol!=='https:' || url.username || url.password || url.hash || url.search)
    throw Error('Use HTTPS addresses without credentials, query strings or fragments.');
  return url;
}

/** This connector belongs to one Studio workspace. Do not grant every user of the same issuer access. */
export function protect(config,resolveKey) {
  const {MCP_RESOURCE:resource,MCP_ISSUER:issuer,MCP_SUBJECT:subject,MCP_CLIENT_ID:client} = config;
  const endpoint=https(resource);
  https(issuer);
  const origin=config.MCP_ORIGIN && https(config.MCP_ORIGIN);
  if (origin && origin.origin!==config.MCP_ORIGIN)
    throw Error('Set MCP_ORIGIN to an exact HTTPS origin without a path.');
  if (endpoint.pathname!=='/mcp' || endpoint.href!==resource || !subject || !client)
    throw Error('Set the canonical /mcp address, authorized subject and client ID.');
  const keys=resolveKey ?? createRemoteJWKSet(https(config.MCP_JWKS));
  const supported=config.MCP_SCOPES?.trim().split(/\s+/) ?? allScopes;
  if (!supported.includes('storyboard:write') || !supported.every(scope=>allScopes.includes(scope)))
    throw Error('Include storyboard:write and only supported permissions in MCP_SCOPES.');
  const path='/.well-known/oauth-protected-resource/mcp';
  const metadata={resource,authorization_servers:[issuer],scopes_supported:supported,bearer_methods_supported:['header']};
  const challenge=(scopes=supported,error='')=>
    'Bearer resource_metadata="'+endpoint.origin+path+'", scope="'+scopes.join(' ')+'"'+(error?', error="'+error+'"':'');
  async function authorize(value) {
    const token=/^Bearer (\S+)$/i.exec(value??'')?.[1];
    if (!token) return null;
    try {
      const {payload}=await jwtVerify(token,keys,{
        issuer,audience:resource,subject,typ:'at+jwt',algorithms:['RS256','ES256'],
        requiredClaims:['exp','iat','scope','client_id'],
      });
      if(payload.client_id!==client || typeof payload.scope!=='string' ||
          payload.iat>Math.floor(Date.now()/1000)+30 || payload.iat>=payload.exp)return null;
      return payload.scope.split(/\s+/).filter(s=>supported.includes(s));
    } catch {return null;}
  }
  return {endpoint,metadata,path,challenge,authorize,origin:origin?.origin};
}

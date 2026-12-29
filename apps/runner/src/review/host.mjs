/** Optional single-publisher review service. A public host needs a dedicated
 * HTTPS reverse proxy preserving Host. Keep this separate from the runner API. */
import { serve } from '@hono/node-server';
import { join } from 'node:path';
import { homedir } from 'node:os';
import { parseArgs } from 'node:util';
import { loadToken } from '../config.mjs';
import { createReview, originOf } from './http.mjs';

const {values} = parseArgs({options:{
  studio:{type:'string'}, public:{type:'string'}, port:{type:'string',default:'7732'}, rotate:{type:'boolean'},
}});
const port = Number(values.port);
if (!Number.isInteger(port) || port < 1024 || port > 65535) throw Error('Choose a port between 1024 and 65535.');
const origin = originOf(values.public || 'http://127.0.0.1:' + port);
const studio = originOf(values.studio);
if (!studio || !origin || origin === studio) throw Error('Supply --studio with the exact Studio origin and a separate HTTPS or loopback review address.');
const directory = join(process.env.OPENHEYGEN_HOME || join(homedir(),'.openheygen'),'reviews');
const {token} = loadToken(directory,values.rotate);
const {app,close} = createReview({origin,studio,token,directory});
const server = serve({fetch:app.fetch,hostname:'127.0.0.1',port}, () => {
  console.log('Review address', origin);
  console.log('Paste this private publishing code in Share → Review link. Keep it out of public links.');
  console.log(token);
});
for (const signal of ['SIGINT','SIGTERM']) process.once(signal, () => server.close(close));

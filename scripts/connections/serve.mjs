#!/usr/bin/env node
import { randomBytes } from 'node:crypto';
import { chmodSync, mkdirSync } from 'node:fs';
import { serve } from '@hono/node-server';
import { routes } from './http.mjs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { parseArgs } from 'node:util';
import { check, queue } from './queue.mjs';
import { connector } from './transport.mjs';

const {values:{origin}} = parseArgs({options:{origin:{type:'string',default:'http://localhost:5183'}}});
const app = new URL(origin);
check(app.origin === origin && (app.protocol === 'https:' || (['localhost','127.0.0.1'].includes(app.hostname) && app.protocol === 'http:')),
  'Pass just the trusted studio origin after --origin.');
const home = join(homedir(),'.openheygen','connections');
process.umask(0o077);
mkdirSync(home,{recursive:true,mode:0o700});
chmodSync(home,0o700);
const token = randomBytes(32).toString('base64url');
const db = new DatabaseSync(join(home,'queue.sqlite'));
const conn = connector(db,{clientId:process.env.DROPBOX_APP_KEY,
  receiver:process.env.STUDIO_WEBHOOK_URL,apiToken:process.env.STUDIO_DEV_TOKEN});
const jobs = queue(db,conn);

const delivery = routes({origin, token, jobs, conn});
serve({port:5279,hostname:'127.0.0.1',fetch:delivery.fetch},() => {
  console.log('Open Integrations in '+origin+'. Paste this code in Advanced to pair this browser:',token);
  console.log('Leave this window open to run deliveries. Press Ctrl+C to stop.');
  setInterval(() => void jobs.tick().catch(() => console.error('Check local storage for the delivery queue.')),1000);
});

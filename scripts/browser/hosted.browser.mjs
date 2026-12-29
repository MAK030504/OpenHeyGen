import {once} from 'node:events';
import {randomUUID} from 'node:crypto';
import {runner} from '../../runtime/server.mjs';
import {button,expect,test} from './fixtures.mjs';

// Serve the production files under a simulated HTTPS Pages origin, still offline.
// The actual runner handles origin checks and receives the browser's bearer token.
// A random port leaves any user-runner on the fixed address untouched.
const web='https://imagine-art.github.io';
async function hosted({page,baseURL}) {
  await page.route(web+'/**',async route=>{
    const target=route.request().url().slice(web.length);
    const response=await page.request.get(new URL(target,baseURL).toString(),{maxRedirects:0});
    return route.fulfill({response});
  });
  await page.addInitScript(()=>{window.__OPEN_STUDIO__={origin:'http://127.0.0.1:11111',token:'ignore-on-web'};});
}
function local(token) {
  return runner(token,{
    env:{},checkpointDir:async()=>undefined,
    hardware:async()=>({gpu:'Test GPU',memoryGB:24,vramGB:0,unified:true,diskGB:20}),
    inventory:async()=>({comfy:true,models:['Z-Image Turbo']}),
    configured:()=>['fal'],preferredProvider:'fal',
  });
}
for(const width of [390,1440])test('hosted setup handles permission denial, unpair and token expiry at '+width,async({page,baseURL})=>{
  const token=randomUUID();
  const server=local(token);
  server.listen(0,'127.0.0.1');
  await once(server,'listening');
  try {
    const endpoint='http://127.0.0.1:'+server.address().port+'/status';
    const preflight=await fetch(endpoint,{method:'OPTIONS',headers:{origin:web,'access-control-request-method':'GET','access-control-request-headers':'authorization'}});
    expect(preflight.ok).toBe(true);
    expect(preflight.headers.get('access-control-allow-origin')).toBe(web);
    expect(preflight.headers.get('access-control-allow-headers')).toMatch(/authorization/i);
    const blocked=await fetch(endpoint,{method:'OPTIONS',headers:{origin:'https://untrusted.invalid'}});
    expect(blocked.status).toBe(403);
    expect(blocked.headers.get('access-control-allow-origin')).toBeNull();
    await hosted({page,baseURL});
    await page.setViewportSize({width,height:860});
    const requests=[];
    let deny=true,expired=false;
    await page.route('http://127.0.0.1:8789/**',async route=>{
      const request=route.request();
      const {origin,authorization}=await request.allHeaders();
      expect(request.method()).toBe('GET');
      expect(request.url()).toBe('http://127.0.0.1:8789/status');
      expect(origin).toBe(web);
      requests.push(request.method());
      if(deny)return route.abort('blockedbyclient');
      const result=await fetch(endpoint,{headers:{origin,authorization:expired?'Bearer expired-session':authorization}});
      return route.fulfill({status:result.status,headers:{'access-control-allow-origin':result.headers.get('access-control-allow-origin'),'content-type':'application/json'},body:await result.text()});
    });
    const settings=web+'/OpenHeyGen/#/settings?stage=image';
    await page.goto(settings);
    await expect(page.getByText('In your browser',{exact:true})).toBeVisible();
    await expect(page.getByRole('link',{name:/Make pixel art/})).toBeVisible();
    await expect(page.getByRole('link',{name:/Turn a photo into a video/})).toBeVisible();
    expect(requests).toEqual([]);
    await button(page,'Advanced').click();
    const section=page.locator('#stage-image');
    await section.getByRole('radio',{name:/^ComfyUI/}).check();
    const entry=section.locator('input[type=password]');
    const connect=button(section,'Connect image runner');
    await expect(section.getByText(/Allow local network access/)).toBeVisible();
    await section.getByText('Start the runner manually').click();
    await expect(section.getByText('node runtime/server.mjs')).toBeVisible();
    await section.getByText('Start the runner manually').click();
    await entry.fill(token);
    await connect.click();
    await expect(section.getByText(/Could not reach the local app/)).toBeVisible();
    expect(requests).toHaveLength(1);
    await expect(entry).toHaveValue(token);
    await connect.scrollIntoViewIfNeeded();
    await expect(section.getByText(/Could not reach the local app/)).toBeInViewport();
    if(process.env.RECORD_HOSTED==='yes')await page.screenshot({path:'docs/screens/hosted-denied-'+width+'.jpg',quality:88});
    deny=false;
    await entry.fill('old-session');
    await connect.click();
    await expect(section.getByText(/rejected this pairing token/)).toBeVisible();
    await expect(entry).toHaveValue('');
    await entry.fill(token);
    await connect.click();
    await expect(section.getByRole('combobox')).toHaveValue('Z-Image Turbo');
    await expect(section.getByRole('radio',{name:/^ComfyUI/})).toBeChecked();
    await expect(section.getByRole('radio',{name:/^fal via/})).not.toBeChecked();
    const saved=()=>page.evaluate(()=>JSON.stringify([sessionStorage,localStorage,location.href,document.body.innerHTML]));
    expect(await saved()).not.toContain(token);
    expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBe(width);
    const disconnect=button(section,'Disconnect');
    await disconnect.scrollIntoViewIfNeeded();
    if(process.env.RECORD_HOSTED==='yes')await page.screenshot({path:'docs/screens/hosted-paired-'+width+'.jpg',quality:88});
    await disconnect.click();
    await expect(entry).toHaveValue('');
    await expect(section.getByRole('combobox')).toHaveCount(0);
    await expect(section.getByRole('link',{name:'Create an image'})).toHaveCount(0);
    await entry.fill(token);
    await connect.click();
    await expect(disconnect).toBeVisible();
    expired=true;
    await button(section,'Refresh status').click();
    await expect(section.getByText(/rejected this pairing token/)).toBeVisible();
    await expect(entry).toHaveValue('');
    await expect(disconnect).toHaveCount(0);
    expired=false;
    await entry.fill(token);
    await connect.click();
    await expect(disconnect).toBeVisible();
    expect(await saved()).not.toContain(token);
    await page.reload();
    await button(page,'Advanced').click();
    await expect(entry).toHaveValue('');
    await expect(disconnect).toHaveCount(0);
    expect(requests).toHaveLength(6);
  } finally {
    server.closeAllConnections();
    await new Promise(resolve=>server.close(resolve));
  }
});

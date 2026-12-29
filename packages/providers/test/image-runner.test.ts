import { expect, it } from 'vitest';
import { imageRunners } from '../src/adapters/image-runner.ts';
import { context, json, server } from './helpers.ts';

const base = 'http://127.0.0.1:8789';
const local = imageRunners.find((p) => p.imageRunner?.provider === 'comfyui')!;
const keys = { token: 'test-only', model: 'user.safetensors' };

it('only the local adapter can ask the launcher to open the separate desktop program', async () => {
  const origin = 'http://127.0.0.1:58912';
  const s = server({ ['POST ' + origin + '/start-comfy']: json({ desktop:'opening' },202) });
  await local.imageRunner!.startDesktop!(context(s.fetch,{...keys,origin}).ctx);
  expect(s.calls).toHaveLength(1);
  expect(s.calls[0]?.body).toEqual({});
  expect(s.calls[0]?.headers.get('Authorization')).toBe('Bearer test-only');
  for (const source of imageRunners.filter(p=>p!==local)) expect(source.imageRunner!.startDesktop).toBeUndefined();
  const failed = server({ 'POST ': json({ desktop:'manual' }) });
  await expect(local.imageRunner!.startDesktop!(context(failed.fetch,keys).ctx)).rejects.toMatchObject({code:'unknown'});
});

it('downloads the free image model by id without claiming acceptance of terms', async () => {
  const s = server({ ['POST ' + base + '/install']: json({ installing: true }, 202) });
  const { ctx } = context(s.fetch, keys);
  await local.imageRunner!.install('z-image', false, ctx);
  expect(s.calls[0]?.body).toEqual({ id: 'z-image' });
  for (const source of imageRunners.filter(p => p !== local)) {
    await expect(source.imageRunner!.install('z-image', false, ctx)).rejects.toMatchObject({ code: 'invalid-input' });
  }
  expect(s.calls).toHaveLength(1);
});

it('validates manual options before exposing a download or licence link', async () => {
  const manual = {id:'sdxl',name:'manual',gb:6.9,license:'Restricted',url:'https://example.org',installed:false};
  const status = {
    gpu:'GPU',memoryGB:24,vramGB:0,diskGB:20,comfy:true,models:[],providers:[],reason:'',
    installing:false,progress:0,recommendation:null,manualOptions:[manual],
  };
  for (const bad of [null,{...manual,gb:-1},{...manual,url:'javascript:void(0)'}]) {
    const s = server({ 'GET ': json({ ...status, manualOptions:[bad] }) });
    await expect(local.imageRunner!.status(context(s.fetch,keys).ctx)).rejects.toMatchObject({code:'unknown'});
  }
  const s = server({ 'GET ': json(status) });
  expect((await local.imageRunner!.status(context(s.fetch,keys).ctx)).manualOptions).toEqual([manual]);
  const unexpected = server({ 'GET ': json({...status,desktop:'run'}) });
  await expect(local.imageRunner!.status(context(unexpected.fetch,keys).ctx)).rejects.toMatchObject({code:'unknown'});
});

it('limits install to the local adapter after license acceptance', async () => {
  const s = server({ ['POST ' + base + '/install']: json({ ok: true }, 202) });
  const { ctx } = context(s.fetch, keys);
  await expect(local.imageRunner!.install('demo', false, ctx)).rejects.toMatchObject({ code: 'invalid-input' });
  expect(s.calls).toHaveLength(0);
  await local.imageRunner!.install('demo', true, ctx);
  expect(s.calls[0]!.body).toEqual({ id: 'demo', acceptLicense: true });
  expect(s.calls[0]!.headers.get('Authorization')).toEqual('Bearer test-only');
  for (const id of ['sdxl','sd15']) {
    await expect(local.imageRunner!.install(id,false,ctx)).rejects.toMatchObject({code:'invalid-input'});
    await local.imageRunner!.install(id,true,ctx);
    expect(s.calls.at(-1)?.body).toEqual({id,manual:true,acceptLicense:true});
  }
});

it.each(imageRunners.map((source) => [source.manifest.name, source] as const))('%s sends one image request with explicit routing', async (_, source) => {
  const s = server({ ['POST ' + base + '/generate']: json({ image: 'data:image/png;base64,aW1hZ2U=' }) });
  const { ctx } = context(s.fetch, keys);
  if (source !== local) {
    await expect(source.image!.create({ prompt: 'A lake', aspect: '9:16' }, ctx)).rejects.toMatchObject({ code: 'invalid-input' });
    expect(s.calls).toHaveLength(0);
  }
  const { image } = await source.image!.create({ prompt: '  A lake ', aspect: '9:16', approved: true }, ctx);
  expect(image.type).toBe('image/png');
  expect(await image.text()).toBe('image');
  expect(s.calls).toHaveLength(1);
  expect(s.calls[0]!.body).toEqual({
    provider: source.imageRunner!.provider, prompt: 'A lake', width: 576, height: 1024,
    ...(source === local ? { model: keys.model } : { confirmed: true, rights: true }),
  });
});

it('rejects invalid status and non-image data without fetching a second URL', async () => {
  const s = server({ 'GET ': json({ error: 'test-only' }), 'POST ': json({ image: 'https://example.invalid/not-a-result' }) });
  const { ctx } = context(s.fetch, keys);
  await expect(local.imageRunner!.status(ctx)).rejects.toMatchObject({ code: 'unknown' });
  await expect(local.image!.create({ prompt: 'A lake', aspect: '1:1' }, ctx)).rejects.toMatchObject({ code: 'unknown' });
  expect(s.calls).toHaveLength(2);
});

it('requests full settings only for the selected local Z-Image model', async()=>{
  const s=server({['POST '+base+'/generate']:json({image:'data:image/png;base64,aW1hZ2U='})});
  const model='Z-Image Turbo';
  const request={prompt:'Quiet studio',aspect:'1:1',quality:'full'} as const;
  await local.image!.create(request,context(s.fetch,{...keys, model}).ctx);
  expect(s.calls[0]?.body).toEqual({provider:'comfyui',prompt:'Quiet studio',width:768,height:768,quality:'full',model});
  await expect(local.image!.create(request,context(s.fetch,keys).ctx)).rejects.toMatchObject({code:'invalid-input'});
  for (const source of imageRunners.filter(p=>p!==local))
    await expect(source.image!.create(request,context(s.fetch,{...keys,model}).ctx)).rejects.toMatchObject({code:'invalid-input'});
  expect(s.calls).toHaveLength(1);
});

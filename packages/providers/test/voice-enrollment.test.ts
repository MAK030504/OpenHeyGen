import { expect, it } from 'vitest';
import { elevenlabs } from '../src/adapters/elevenlabs.ts';
import { server, context, json, bytes } from './helpers.ts';

const lab = elevenlabs.voice!.lab!;
const pro = lab.professional!;
const base = 'https://api.elevenlabs.io/v1/';
const sample = new File(['voice'], 'clear.wav', { type:'audio/wav' });
const user = {apiKey:'test'};
const status = (verified = true, state = 'not_started') => json({
  voice_id:'p', name:'My voice', is_owner:true, category:'professional', samples:[{sample_id:'s', file_name:'clear.wav',duration_secs:128.44}],
  voice_verification: {is_verified: verified}, fine_tuning:{ state:{eleven_multilingual_v2:state}, is_allowed_to_fine_tune:true },
});
it('requires own-voice consent at every enrollment and conversion upload', async () => {
  const mock = server({});
  const {ctx} = context(mock.fetch,user);
  for (const request of [
    pro.create({name:'My voice',language:'en',confirmedOwnVoice:false},ctx),
    pro.upload('p',[sample],false,ctx),pro.verify('p',sample,false,ctx),pro.train('p',false,ctx),
    lab.stream!('p',{file:sample,confirmedOwnVoice:false},()=>{},ctx),
  ]) await expect(request).rejects.toMatchObject({code:'invalid-input'});
  expect(mock.calls).toHaveLength(0);
});
it('submits professional voice files, a verification reading and training only after verification', async () => {
  const mock = server({
    ['POST '+base+'voices/pvc']: json({voice_id:'p'}),
    ['GET '+base+'voices/p']: (_, n) => status(n >= 6, n === 7 ? 'fine_tuning' : 'not_started'),
    ['POST '+base+'voices/pvc/p/samples']: json([{sample_id:'s'}]),
    ['GET '+base+'voices/pvc/p/captcha']: new Response(btoa('\x89PNG')),
    ['POST '+base+'voices/pvc/p/captcha']: json({status:'ok'}),
    ['POST '+base+'voices/pvc/p/train']: json({status:'ok'}),
    ['DELETE '+base+'voices/pvc/p/samples/s']: json({status:'ok'}),
  });
  const {ctx} = context(mock.fetch,user);
  const id = await pro.create({name:'My voice',language:'en',confirmedOwnVoice:true},ctx);
  expect(id).toBe('p');
  expect(mock.calls[0]?.body).toEqual({name:'My voice', language:'en'});
  await pro.upload(id,[sample,sample],true,ctx);
  expect((mock.calls.at(-1)?.body as FormData).getAll('files')).toHaveLength(2);
  expect((await pro.challenge(id,ctx)).type).toBe('image/png');
  await expect(pro.train(id,true,ctx)).rejects.toMatchObject({code:'rejected'});
  await pro.verify(id,sample,true,ctx);
  expect((mock.calls.at(-1)?.body as FormData).get('recording')).toBeInstanceOf(File);
  expect((await pro.inspect(id,ctx)).canTrain).toBe(false);
  await pro.train(id,true,ctx);
  expect(mock.calls.at(-1)?.body).toEqual({model_id:'eleven_multilingual_v2'});
  expect(await pro.inspect(id,ctx)).toMatchObject({training:'fine_tuning',canTrain:false,verified:true});
  await pro.removeSample(id,'s',ctx);
  expect(mock.calls.at(-1)?.method).toBe('DELETE');
});
it('refuses deletion of shared voices, and prevents reuse after confirmed withdrawal', async () => {
  const mock = server({
    ['GET '+base+'voices/shared']:json({voice_id:'shared',is_owner:false}),
    ['GET '+base+'voices/mine']:json({voice_id:'mine',is_owner:true}),
    ['DELETE '+base+'voices/mine']:json({status:'ok'}),
  });
  const {ctx}=context(mock.fetch,user);
  await expect(lab.revoke!('shared',ctx)).rejects.toMatchObject({code:'auth'});
  await lab.revoke!('mine',ctx);
  expect(lab.isRevoked!('mine')).toBe(true);
  await expect(lab.convert({voiceId:'mine',file:sample,confirmedOwnVoice:true},ctx)).rejects.toMatchObject({code:'invalid-input'});
  await expect(elevenlabs.voice!.speak({voiceId:'mine',text:'hi',speed:1},ctx)).rejects.toMatchObject({code:'invalid-input'});
  expect(mock.calls.map(c=>c.method)).toEqual(['GET','GET','DELETE']);
});
it('streams raw samples including a split frame, and cancels an in-flight request', async () => {
  const stream = () => new Response(new ReadableStream({
    start(controller) {
      for(const part of [[0],[128,0,0],[0,64]]) controller.enqueue(Uint8Array.from(part));
      controller.close();
    },
  }));
  const mock = server({
    ['POST '+base+'voice-changer/id/stream?output_format=pcm_16000']: stream(),
    ['POST '+base+'text-to-speech/id/stream?output_format=pcm_16000']: stream(),
  });
  const {ctx,stop}=context(mock.fetch,user);
  const heard:number[]=[];
  await lab.stream!('id',{file:sample,confirmedOwnVoice:true},(samples,hz)=>{expect(hz).toBe(16000);heard.push(...samples);},ctx);
  expect(heard).toEqual([-1,0,.5]);
  expect((mock.calls[0]?.body as FormData).get('audio')).toBeInstanceOf(File);
  await expect(lab.stream!('id',{text:'Test'},()=>stop.abort(),ctx)).rejects.toMatchObject({code:'cancelled'});
});
it('rejects truncated or empty results without retrying the paid request', async () => {
  const mock = server({['POST '+base+'text-to-speech/id/stream']:bytes('audio/pcm',3)});
  const {ctx}=context(mock.fetch,user);
  await expect(lab.stream!('id',{text:'An original reading.'},()=>{},ctx)).rejects.toMatchObject({code:'network'});
  expect(mock.calls).toHaveLength(1);
});

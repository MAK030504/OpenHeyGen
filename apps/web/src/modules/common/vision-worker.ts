import { withModel, type ModelSession } from '../../lib/vendor/massless/model-runtime.js';
import { visionModels, type Request, type Reply } from './vision-models.ts';

const send = (data:Reply) => self.postMessage(data);
let model:ModelSession|undefined;
self.onmessage = async({data}:MessageEvent<Request>)=>{
  try {
    if ('model' in data) {
      await withModel({name:data.model,files:{wasm:visionModels[data.model]}},async entry=>{model=entry;},progress=>send({progress}));
      send({ready:true});
      return;
    }
    if (!model) throw Error('Model not ready.');
    const {ort,session}=model;
    const input = new ort.Tensor('float32',data.input,data.dims);
    const names = (session as typeof session & {inputNames:readonly string[]}).inputNames;
    try {
      const outputs = await session.run({[names[0]!]:input});
      try {
        const result = outputs[session.outputNames[0]!]!.data;
        if (!result.length || result.some(v=>!Number.isFinite(v))) throw Error('Invalid output.');
        send({result});
      } finally {for (const tensor of Object.values(outputs)) tensor.dispose();}
    } finally {input.dispose();}
  } catch {
    send({error:'model' in data ? 'Could not load and verify the model. Check your connection and retry.'
      : 'This frame could not be processed. Try a smaller file or the quick filter.'});
  }
};

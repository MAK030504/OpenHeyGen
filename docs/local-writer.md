# Local script drafts

Open **Home → Ask Vee**, describe a short video in English and choose **Send**. **Add details** lets you include an audience and a next step before writing. Choose **Draft locally · 367 MB** to run the English writer without a provider account. Review the text for accuracy, edit it and choose **Use as script** to save a new Studio project.

If you selected another writer, the assistant uses that source instead. You can set the local writer for the assistant and planner in **AI Sources → Writing → Choose a model → SmolLM2 English**. Selection alone does not download anything. **Draft a script** opens the planner. Check **Keep my exact words** there to split your own script without a writing model.

The microphone uses the browser’s separate speech-recognition service, which can send audio outside the browser. It asks first. You can type instead, stop listening or close the assistant. Ask for a portrait copy to duplicate your most recent project in 9:16 without changing the original. Check its framing in Studio.

## Model and limits

The browser uses the original [SmolLM2-360M-Instruct Q8 export](https://huggingface.co/HuggingFaceTB/SmolLM2-360M-Instruct/tree/a10cc1512eabd3dde888204e902eca88bddb4951) under Apache-2.0. Five files total 366,673,969 bytes. The worker checks their sizes and SHA-256 digests before loading. A launcher with the files installed serves them directly. Otherwise, first use fetches them from Hugging Face and caches them when browser storage allows. Prompt text stays on the device. The model can invent facts, repeat itself or miss the requested length. Use it for short English drafts of up to 4,800 input characters. Multi-byte text can reach the byte limit earlier.

The [standalone worker](../apps/web/src/lib/writer) uses [Transformers.js](https://github.com/huggingface/transformers.js) and [ONNX Runtime Web](https://github.com/microsoft/onnxruntime). The shared [download verifier](../apps/web/src/lib/vendor/massless/files.js) comes from massless under MIT. For another Vite app, preserve the relative paths of these files and their license notices. The client has no React or studio dependency. Call `writeLocal({prompt, system, signal, localFiles, onProgress})` from `client.js`. Use `localFiles: true` for a launcher exposing the same model path. The callback receives an integer percent for file loading and the current activity. An abort signal stops an active worker. Requests share one queue per tab.

## Checks

```sh
node scripts/check-writer-module.mjs
npm run test -- packages/providers/test/browser-writer.test.ts apps/web/src/shell/shell.test.tsx
npm run build
PLAYWRIGHT_CHANNEL=chrome npm run test:browser -- scripts/browser/assistant.browser.mjs --workers=1
```

The browser tests simulate microphone callbacks and a writer response, exercise real project storage, and send corrupted model data through the real worker. None of those demonstrate a generated draft. The separate [recording script](../scripts/prove-writer.mjs) requires the local model and an explicit `--record` flag for inference. It blocks external requests and checks that the result persists after reopening Studio.

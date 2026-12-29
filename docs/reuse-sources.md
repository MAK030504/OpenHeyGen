# OpenHeyGen research sources

28 December 2026 · [Product and module decisions](reuse-research.md) · [Deployment and model fit](runtime-options.md) · [Screen evidence](screen-map.md)

This index contains **75 GitHub candidates** and **216 public reference links**. Start with the product decisions for the recommended combination. The tables include alternatives, comparators and exclusions. A source path establishes where to inspect a module. It does not certify compatibility, runtime performance, permission to use weights or exact parity.

[Jump to the HTTP operation checklist](#http-operation-checklist)

## GitHub candidates

Each path points to the default branch commit returned during research. The adjacent short hash identifies that snapshot. License labels start with GitHub metadata, with manual flags for exceptions. Open the linked terms before adopting anything. Check nested notices, model cards, datasets, UI assets, codecs and hosted dependencies separately. Preserve upstream notices and record local changes. Missing or ambiguous permissions stay out of the distribution pending review. A separate process alone does not resolve license obligations.

### Execution and storage

| Repository | Pinned entry | Code terms | What to check |
|---|---|---|---|
| [workingprototype/Fuobe](https://github.com/workingprototype/Fuobe) | [`workflows`](https://github.com/workingprototype/Fuobe/tree/bad7364c8a70495e61ce4323b824b45e78428db1/workflows) · bad7364c | [MIT](https://github.com/workingprototype/Fuobe/blob/bad7364c8a70495e61ce4323b824b45e78428db1/LICENSE) | Fuobe workflow packs and local or hosted engine selection |
| [Comfy-Org/ComfyUI](https://github.com/Comfy-Org/ComfyUI) | [`comfy_execution`](https://github.com/Comfy-Org/ComfyUI/tree/f0c5e28f8d8e083bff003c144175964b94e40eaf/comfy_execution) · f0c5e28f | [GPL-3.0](https://github.com/Comfy-Org/ComfyUI/blob/f0c5e28f8d8e083bff003c144175964b94e40eaf/LICENSE) | ComfyUI graph execution, review GPL distribution separately |
| [googlecolab/colabtools](https://github.com/googlecolab/colabtools) | [`notebooks`](https://github.com/googlecolab/colabtools/tree/b82964b68358d9e6304689cc3db59b5e035a88ad/notebooks) · b82964b6 | [Apache-2.0](https://github.com/googlecolab/colabtools/blob/b82964b68358d9e6304689cc3db59b5e035a88ad/LICENSE) | Colab notebook examples for interactive runs |
| [FFmpeg/FFmpeg](https://github.com/FFmpeg/FFmpeg) | [`libavfilter`](https://github.com/FFmpeg/FFmpeg/tree/af0e760de077e781286603f4da79b59923933ac2/libavfilter) · af0e760d | [Build dependent](https://github.com/FFmpeg/FFmpeg/blob/af0e760de077e781286603f4da79b59923933ac2/LICENSE.md) | Media filters and export, record build flags and linked codecs |
| [transloadit/uppy](https://github.com/transloadit/uppy) | [`packages`](https://github.com/transloadit/uppy/tree/81501f8d41fc32de757f44d3f02b620f74d0fadc/packages) · 81501f8d | [MIT](https://github.com/transloadit/uppy/blob/81501f8d41fc32de757f44d3f02b620f74d0fadc/LICENSE) | Browser file selection and resumable uploads |
| [tus/tusd](https://github.com/tus/tusd) | [`pkg`](https://github.com/tus/tusd/tree/35065a452268df562a35f95ef096ae44fe986eac/pkg) · 35065a45 | [MIT](https://github.com/tus/tusd/blob/35065a452268df562a35f95ef096ae44fe986eac/LICENSE.txt) | Companion upload endpoint for large inputs |
| [seaweedfs/seaweedfs](https://github.com/seaweedfs/seaweedfs) | [`docker`](https://github.com/seaweedfs/seaweedfs/tree/35ccd279afabad7dfffa915da0d0cf6b2635dde8/docker) · 35ccd279 | [Apache-2.0](https://github.com/seaweedfs/seaweedfs/blob/35ccd279afabad7dfffa915da0d0cf6b2635dde8/LICENSE) | Optional private object store, test S3 compatibility |
| [postgres/postgres](https://github.com/postgres/postgres) | [`src`](https://github.com/postgres/postgres/tree/3ad2af9495aa1e3ef924a23e0b5cd947e884d85c/src) · 3ad2af94 | [PostgreSQL](https://github.com/postgres/postgres/blob/3ad2af9495aa1e3ef924a23e0b5cd947e884d85c/COPYRIGHT) | Durable project, job and ownership metadata on a user host |
| [keycloak/keycloak](https://github.com/keycloak/keycloak) | [`federation`](https://github.com/keycloak/keycloak/tree/a7a0e8276455bef1e02e2f89808b07cbfe57f445/federation) · a7a0e827 | [Apache-2.0](https://github.com/keycloak/keycloak/blob/a7a0e8276455bef1e02e2f89808b07cbfe57f445/LICENSE.txt) | Workspace sign-in and identity federation |
| [openfga/openfga](https://github.com/openfga/openfga) | [`pkg`](https://github.com/openfga/openfga/tree/aba82634ceb31e8bde33b9a07c4f176b37290e7d/pkg) · aba82634 | [Apache-2.0](https://github.com/openfga/openfga/blob/aba82634ceb31e8bde33b9a07c4f176b37290e7d/LICENSE) | Share and role checks for remote assets |
| [modelcontextprotocol/typescript-sdk](https://github.com/modelcontextprotocol/typescript-sdk) | [`examples`](https://github.com/modelcontextprotocol/typescript-sdk/tree/09a097deb995baa66467bf044d21b62c1f9a0eef/examples) · 09a097de | [Mixed MIT / Apache](https://github.com/modelcontextprotocol/typescript-sdk/blob/09a097deb995baa66467bf044d21b62c1f9a0eef/LICENSE) | Tool discovery and invocation over MCP |
| [langchain-ai/langgraph](https://github.com/langchain-ai/langgraph) | [`libs`](https://github.com/langchain-ai/langgraph/tree/b792412387b682fae4e5468f39e197d6bafccd52/libs) · b7924123 | [MIT](https://github.com/langchain-ai/langgraph/blob/b792412387b682fae4e5468f39e197d6bafccd52/LICENSE) | Agent planning, resumable approval and tool calls |

### Generation and processing

| Repository | Pinned entry | Code terms | What to check |
|---|---|---|---|
| [huggingface/diffusers](https://github.com/huggingface/diffusers) | [`src/diffusers/pipelines`](https://github.com/huggingface/diffusers/tree/487cf6385ccf61d2bd0d957129084f4106fe4b14/src/diffusers/pipelines) · 487cf638 | [Apache-2.0](https://github.com/huggingface/diffusers/blob/487cf6385ccf61d2bd0d957129084f4106fe4b14/LICENSE) | Image and video pipeline implementations |
| [QwenLM/Qwen-Image](https://github.com/QwenLM/Qwen-Image) | [`src`](https://github.com/QwenLM/Qwen-Image/tree/6b5e1f5cec987d404be5ac6657db3b9aacb56a89/src) · 6b5e1f5c | [Apache-2.0](https://github.com/QwenLM/Qwen-Image/blob/6b5e1f5cec987d404be5ac6657db3b9aacb56a89/LICENSE) | Image generation and editing reference |
| [Wan-Video/Wan2.1](https://github.com/Wan-Video/Wan2.1) | [`generate.py`](https://github.com/Wan-Video/Wan2.1/blob/9737cba9c1c3c4d04b33fcad41c111989865d315/generate.py) · 9737cba9 | [Apache-2.0](https://github.com/Wan-Video/Wan2.1/blob/9737cba9c1c3c4d04b33fcad41c111989865d315/LICENSE.txt) | Small text-to-video baseline |
| [Wan-Video/Wan2.2](https://github.com/Wan-Video/Wan2.2) | [`generate.py`](https://github.com/Wan-Video/Wan2.2/blob/1ea34ff48f87168174e12956e200b1d908b1c5ff/generate.py) · 1ea34ff4 | [Apache-2.0](https://github.com/Wan-Video/Wan2.2/blob/1ea34ff48f87168174e12956e200b1d908b1c5ff/LICENSE.txt) | Text, image, speech and animation variants with separate requirements |
| [hexgrad/kokoro](https://github.com/hexgrad/kokoro) | [`kokoro`](https://github.com/hexgrad/kokoro/tree/dfb907a02bba8152ca444717ca5d78747ccb4bec/kokoro) · dfb907a0 | [Apache-2.0](https://github.com/hexgrad/kokoro/blob/dfb907a02bba8152ca444717ca5d78747ccb4bec/LICENSE) | Local speech synthesis |
| [ggml-org/whisper.cpp](https://github.com/ggml-org/whisper.cpp) | [`examples`](https://github.com/ggml-org/whisper.cpp/tree/c331e9ca30b539cb5104150cabd654b6d6cd011c/examples) · c331e9ca | [MIT](https://github.com/ggml-org/whisper.cpp/blob/c331e9ca30b539cb5104150cabd654b6d6cd011c/LICENSE) | Portable transcription for CPU and Apple Silicon |
| [SYSTRAN/faster-whisper](https://github.com/SYSTRAN/faster-whisper) | [`faster_whisper`](https://github.com/SYSTRAN/faster-whisper/tree/619594221564e7928c830db85773aa407a047dcc/faster_whisper) · 61959422 | [MIT](https://github.com/SYSTRAN/faster-whisper/blob/619594221564e7928c830db85773aa407a047dcc/LICENSE) | GPU transcription worker |
| [ACE-Music/ACE-Step-1.5](https://github.com/ACE-Music/ACE-Step-1.5) | [`acestep`](https://github.com/ACE-Music/ACE-Step-1.5/tree/2e59c9d00d62c86ddb3d3b779203a20663f001f7/acestep) · 2e59c9d0 | [MIT](https://github.com/ACE-Music/ACE-Step-1.5/blob/2e59c9d00d62c86ddb3d3b779203a20663f001f7/LICENSE) | Music generation candidate, check model terms separately |
| [xinntao/Real-ESRGAN](https://github.com/xinntao/Real-ESRGAN) | [`realesrgan`](https://github.com/xinntao/Real-ESRGAN/tree/a4abfb2979a7bbff3f69f58f58ae324608821e27/realesrgan) · a4abfb29 | [BSD-3-Clause](https://github.com/xinntao/Real-ESRGAN/blob/a4abfb2979a7bbff3f69f58f58ae324608821e27/LICENSE) | Still-image restoration and tiling |
| [ostris/ai-toolkit](https://github.com/ostris/ai-toolkit) | [`config`](https://github.com/ostris/ai-toolkit/tree/0ac1c820c2c52ee21a0244e5e17569b06ad0b92d/config) · 0ac1c820 | [MIT](https://github.com/ostris/ai-toolkit/blob/0ac1c820c2c52ee21a0244e5e17569b06ad0b92d/LICENSE) | Training job configurations, audit base weights |

### Studio shell and playback

| Repository | Pinned entry | Code terms | What to check |
|---|---|---|---|
| [BeatAPI/BeatDesign](https://github.com/BeatAPI/BeatDesign) | [`src`](https://github.com/BeatAPI/BeatDesign/tree/174e652451a3533c20462acb7380008428670ff6/src) · 174e6524 | [Apache-2.0](https://github.com/BeatAPI/BeatDesign/blob/174e652451a3533c20462acb7380008428670ff6/LICENSE) | Linked canvas and timeline reference |
| [OpenCut-app/OpenCut](https://github.com/OpenCut-app/OpenCut) | [`apps`](https://github.com/OpenCut-app/OpenCut/tree/e668010778568641babef2cc40be4703ae6916d6/apps) · e6680107 | [MIT](https://github.com/OpenCut-app/OpenCut/blob/e668010778568641babef2cc40be4703ae6916d6/LICENSE) | Browser editing and export comparison |
| [Vanilagy/mediabunny](https://github.com/Vanilagy/mediabunny) | [`src`](https://github.com/Vanilagy/mediabunny/tree/b9841632e89f9258e7d54039c18d239767e627ea/src) · b9841632 | [MPL-2.0](https://github.com/Vanilagy/mediabunny/blob/b9841632e89f9258e7d54039c18d239767e627ea/LICENSE) | Browser demux and mux, review MPL-covered files |
| [heygen-com/hyperframes](https://github.com/heygen-com/hyperframes) | [`packages`](https://github.com/heygen-com/hyperframes/tree/e3234d152f73953a1b285dc2ac931201b53ca0e0/packages) · e3234d15 | [Apache-2.0](https://github.com/heygen-com/hyperframes/blob/e3234d152f73953a1b285dc2ac931201b53ca0e0/LICENSE) | HTML motion composition and rendering |
| [yjs/yjs](https://github.com/yjs/yjs) | [`src`](https://github.com/yjs/yjs/tree/6f37fde1837f6c6957df155b640165abf00ea456/src) · 6f37fde1 | [MIT](https://github.com/yjs/yjs/blob/6f37fde1837f6c6957df155b640165abf00ea456/LICENSE) | Shared document state for collaborative editing |
| [yjs/y-websocket](https://github.com/yjs/y-websocket) | [`src`](https://github.com/yjs/y-websocket/tree/c20c7425ef24f25bd4e15490546a009912c83fb2/src) · c20c7425 | [MIT](https://github.com/yjs/y-websocket/blob/c20c7425ef24f25bd4e15490546a009912c83fb2/LICENSE) | WebSocket transport for shared edits |
| [TanStack/query](https://github.com/TanStack/query) | [`packages`](https://github.com/TanStack/query/tree/d0cf9899ee45d7f0850ef4b8cd65901e695196b6/packages) · d0cf9899 | [MIT](https://github.com/TanStack/query/blob/d0cf9899ee45d7f0850ef4b8cd65901e695196b6/LICENSE) | Async state and polling |
| [radix-ui/primitives](https://github.com/radix-ui/primitives) | [`packages`](https://github.com/radix-ui/primitives/tree/908134eaca6e6c7cf2376b20729ae8a218c72600/packages) · 908134ea | [MIT](https://github.com/radix-ui/primitives/blob/908134eaca6e6c7cf2376b20729ae8a218c72600/LICENSE) | Accessible dialogs, menus and controls |
| [i18next/i18next](https://github.com/i18next/i18next) | [`src`](https://github.com/i18next/i18next/tree/979d0bd334acaab6d355d2415ce5cb78e0444367/src) · 979d0bd3 | [MIT](https://github.com/i18next/i18next/blob/979d0bd334acaab6d355d2415ce5cb78e0444367/LICENSE) | Translated interface and locale switching |
| [huggingface/transformers.js](https://github.com/huggingface/transformers.js) | [`packages`](https://github.com/huggingface/transformers.js/tree/4b52543163876c0d3728e9655e1378f8cebbc230/packages) · 4b525431 | [Apache-2.0](https://github.com/huggingface/transformers.js/blob/4b52543163876c0d3728e9655e1378f8cebbc230/LICENSE) | Browser transformer inference |
| [microsoft/onnxruntime](https://github.com/microsoft/onnxruntime) | [`js`](https://github.com/microsoft/onnxruntime/tree/ab4fade32988b80f1dd5ad20244dd31106227566/js) · ab4fade3 | [MIT](https://github.com/microsoft/onnxruntime/blob/ab4fade32988b80f1dd5ad20244dd31106227566/LICENSE) | ONNX browser and local inference |

### Voice, localization and presenters

| Repository | Pinned entry | Code terms | What to check |
|---|---|---|---|
| [bytedance/LatentSync](https://github.com/bytedance/LatentSync) | [`latentsync`](https://github.com/bytedance/LatentSync/tree/a229c3948406bc2cf6eaf4873e662e70c6a04746/latentsync) · a229c394 | [Apache-2.0](https://github.com/bytedance/LatentSync/blob/a229c3948406bc2cf6eaf4873e662e70c6a04746/LICENSE) | Audio and lip alignment candidate |
| [TMElyralab/MuseTalk](https://github.com/TMElyralab/MuseTalk) | [`musetalk`](https://github.com/TMElyralab/MuseTalk/tree/69963839c0cdb66f63a6530c98a329dc3015138b/musetalk) · 69963839 | [MIT](https://github.com/TMElyralab/MuseTalk/blob/69963839c0cdb66f63a6530c98a329dc3015138b/LICENSE) | Lip renderer, check FAQ and auxiliary checkpoints |
| [QwenLM/Qwen3-TTS](https://github.com/QwenLM/Qwen3-TTS) | [`qwen_tts`](https://github.com/QwenLM/Qwen3-TTS/tree/022e286b98fbec7e1e916cb940cdf532cd9f488e/qwen_tts) · 022e286b | [Apache-2.0](https://github.com/QwenLM/Qwen3-TTS/blob/022e286b98fbec7e1e916cb940cdf532cd9f488e/LICENSE) | Multilingual speech and voice design |
| [resemble-ai/chatterbox](https://github.com/resemble-ai/chatterbox) | [`src`](https://github.com/resemble-ai/chatterbox/tree/cc812d31d4a9b05452a1b906b086f5417a4cbd4a/src) · cc812d31 | [MIT](https://github.com/resemble-ai/chatterbox/blob/cc812d31d4a9b05452a1b906b086f5417a4cbd4a/LICENSE) | Alternate voice engine |
| [QwenAudio/CosyVoice](https://github.com/QwenAudio/CosyVoice) | [`cosyvoice`](https://github.com/QwenAudio/CosyVoice/tree/06becc8476ae40d1cb9afe8143e7311e650a301c/cosyvoice) · 06becc84 | [Apache-2.0](https://github.com/QwenAudio/CosyVoice/blob/06becc8476ae40d1cb9afe8143e7311e650a301c/LICENSE) | Speech synthesis comparison |
| [OpenTalker/SadTalker](https://github.com/OpenTalker/SadTalker) | [`src`](https://github.com/OpenTalker/SadTalker/tree/ede53c597821f74383b1e5d4d217b1a18d36197d/src) · ede53c59 | [Review terms](https://github.com/OpenTalker/SadTalker/blob/ede53c597821f74383b1e5d4d217b1a18d36197d/LICENSE) | Portrait animation baseline |
| [KlingAIResearch/LivePortrait](https://github.com/KlingAIResearch/LivePortrait) | [`src`](https://github.com/KlingAIResearch/LivePortrait/tree/9b294b3d0536135442ea73cb01e6cb3ca7029dd3/src) · 9b294b3d | [Review terms](https://github.com/KlingAIResearch/LivePortrait/blob/9b294b3d0536135442ea73cb01e6cb3ca7029dd3/LICENSE) | Driving video and portrait retargeting, audit face dependencies |
| [Rudrabha/Wav2Lip](https://github.com/Rudrabha/Wav2Lip) | [`README.md`](https://github.com/Rudrabha/Wav2Lip/blob/bac9a81e63ecc153202353372e5724b83d9e6322/README.md) · bac9a81e | [Noncommercial](https://github.com/Rudrabha/Wav2Lip/blob/bac9a81e63ecc153202353372e5724b83d9e6322/README.md) | Research comparison only, noncommercial restrictions |
| [kandinskylab/kandinsky-s2v](https://github.com/kandinskylab/kandinsky-s2v) | [`src`](https://github.com/kandinskylab/kandinsky-s2v/tree/98ce73d4cb7efdff99b1564d60ef34c9b1ad0a58/src) · 98ce73d4 | [MIT](https://github.com/kandinskylab/kandinsky-s2v/blob/98ce73d4cb7efdff99b1564d60ef34c9b1ad0a58/LICENSE) | Speech-driven video, separate weight agreement |
| [m-bain/whisperX](https://github.com/m-bain/whisperX) | [`whisperx`](https://github.com/m-bain/whisperX/tree/46a4714dd56f39ff83c037dd63680abfcd287178/whisperx) · 46a4714d | [BSD-2-Clause](https://github.com/m-bain/whisperX/blob/46a4714dd56f39ff83c037dd63680abfcd287178/LICENSE) | Word alignment and speaker timing |
| [pyannote/pyannote-audio](https://github.com/pyannote/pyannote-audio) | [`src`](https://github.com/pyannote/pyannote-audio/tree/8edacbbfe59c081a444ea86af2c3bf70ba4a8e1d/src) · 8edacbbf | [MIT](https://github.com/pyannote/pyannote-audio/blob/8edacbbfe59c081a444ea86af2c3bf70ba4a8e1d/LICENSE) | Speaker diarization, check gated checkpoints |
| [Helsinki-NLP/Opus-MT](https://github.com/Helsinki-NLP/Opus-MT) | [`doc`](https://github.com/Helsinki-NLP/Opus-MT/tree/e3c69562854ec0429bf33b2ca57805e9725a70db/doc) · e3c69562 | [MIT](https://github.com/Helsinki-NLP/Opus-MT/blob/e3c69562854ec0429bf33b2ca57805e9725a70db/LICENSE) | Translation model selection by language pair |
| [Huanshere/VideoLingo](https://github.com/Huanshere/VideoLingo) | [`core`](https://github.com/Huanshere/VideoLingo/tree/bc692fde4cdb56143e3066048dd11c84492939c9/core) · bc692fde | [Apache-2.0](https://github.com/Huanshere/VideoLingo/blob/bc692fde4cdb56143e3066048dd11c84492939c9/LICENSE) | Subtitle segmentation and dubbing stages |
| [krillinai/OpenCreator](https://github.com/krillinai/OpenCreator) | [`packages`](https://github.com/krillinai/OpenCreator/tree/bd493a81459e29371c892b728a8f077a7d658fd8/packages) · bd493a81 | [Apache-2.0](https://github.com/krillinai/OpenCreator/blob/bd493a81459e29371c892b728a8f077a7d658fd8/LICENSE) | Localization and editing pipeline comparison |
| [katspaugh/wavesurfer.js](https://github.com/katspaugh/wavesurfer.js) | [`src`](https://github.com/katspaugh/wavesurfer.js/tree/9dc34e730886db10b001804b51c8beaf7a340b6b/src) · 9dc34e73 | [BSD-3-Clause](https://github.com/katspaugh/wavesurfer.js/blob/9dc34e730886db10b001804b51c8beaf7a340b6b/LICENSE) | Waveform and range selection |
| [airbnb/lottie-web](https://github.com/airbnb/lottie-web) | [`player`](https://github.com/airbnb/lottie-web/tree/bede03d25d232826e0c9dca1733d542d8a7754fb/player) · bede03d2 | [MIT](https://github.com/airbnb/lottie-web/blob/bede03d25d232826e0c9dca1733d542d8a7754fb/LICENSE.md) | Motion graphics playback |
| [docling-project/docling](https://github.com/docling-project/docling) | [`docling`](https://github.com/docling-project/docling/tree/1576517131461757620d1acec062f25e3cf16d82/docling) · 15765171 | [MIT](https://github.com/docling-project/docling/blob/1576517131461757620d1acec062f25e3cf16d82/LICENSE) | Source documents to structured text |

### Avatar studio, live sessions and delivery

| Repository | Pinned entry | Code terms | What to check |
|---|---|---|---|
| [heygen-com/skills](https://github.com/heygen-com/skills) | [`README.md`](https://github.com/heygen-com/skills/blob/cbb4f89c91d2adb054706d7a0702557ba864a0f5/README.md) · cbb4f89c | [MIT](https://github.com/heygen-com/skills/blob/cbb4f89c91d2adb054706d7a0702557ba864a0f5/LICENSE) | Official agent workflows, hosted dependence |
| [heygen-com/liveavatar-web-sdk](https://github.com/heygen-com/liveavatar-web-sdk) | [`README.md`](https://github.com/heygen-com/liveavatar-web-sdk/blob/b2d4ef48466391b102b15f0bde510ddc0736ff8b/README.md) · b2d4ef48 | Unclassified | Vendor live client reference, verify reuse rights |
| [antgroup/echomimic](https://github.com/antgroup/echomimic) | [`src`](https://github.com/antgroup/echomimic/tree/c32b3a557003f84ead1483a2d2386035685d984d/src) · c32b3a55 | [Apache-2.0](https://github.com/antgroup/echomimic/blob/c32b3a557003f84ead1483a2d2386035685d984d/LICENSE) | Audio portrait alternative |
| [coqui-ai/TTS](https://github.com/coqui-ai/TTS) | [`TTS`](https://github.com/coqui-ai/TTS/tree/dbf1a08a0d4e47fdad6172e433eeb34bc6b13b4e/TTS) · dbf1a08a | [MPL-2.0](https://github.com/coqui-ai/TTS/blob/dbf1a08a0d4e47fdad6172e433eeb34bc6b13b4e/LICENSE.txt) | Voice toolkit, inspect each model separately |
| [openai/whisper](https://github.com/openai/whisper) | [`whisper`](https://github.com/openai/whisper/tree/86098128c0b4f24f0e2aa2994de830614b474227/whisper) · 86098128 | [MIT](https://github.com/openai/whisper/blob/86098128c0b4f24f0e2aa2994de830614b474227/LICENSE) | Speech recognition reference |
| [OpenNMT/CTranslate2](https://github.com/OpenNMT/CTranslate2) | [`python`](https://github.com/OpenNMT/CTranslate2/tree/af106cd6e425bb3e18ee166805ff469ec8a819a7/python) · af106cd6 | [MIT](https://github.com/OpenNMT/CTranslate2/blob/af106cd6e425bb3e18ee166805ff469ec8a819a7/LICENSE) | Translation inference runtime |
| [LibreTranslate/LibreTranslate](https://github.com/LibreTranslate/LibreTranslate) | [`README.md`](https://github.com/LibreTranslate/LibreTranslate/blob/f449fcf0f20d73f2faa67093b556a1841e010d97/README.md) · f449fcf0 | [AGPL-3.0](https://github.com/LibreTranslate/LibreTranslate/blob/f449fcf0f20d73f2faa67093b556a1841e010d97/LICENSE) | Self-hosted translation comparison, AGPL |
| [jianchang512/pyvideotrans](https://github.com/jianchang512/pyvideotrans) | [`README.md`](https://github.com/jianchang512/pyvideotrans/blob/bc006584c67111fa02cfefd1f1727000bf4d26a3/README.md) · bc006584 | [GPL-3.0](https://github.com/jianchang512/pyvideotrans/blob/bc006584c67111fa02cfefd1f1727000bf4d26a3/LICENSE) | Desktop dubbing comparison, GPL |
| [mozilla/pdf.js](https://github.com/mozilla/pdf.js) | [`web`](https://github.com/mozilla/pdf.js/tree/3bba5bd731de1f1a09692e3ed7e6ad40a08a6338/web) · 3bba5bd7 | [Apache-2.0](https://github.com/mozilla/pdf.js/blob/3bba5bd731de1f1a09692e3ed7e6ad40a08a6338/LICENSE) | PDF page preview |
| [h5p/h5p-php-library](https://github.com/h5p/h5p-php-library) | [`README.txt`](https://github.com/h5p/h5p-php-library/blob/8cafe4ddb3c586014152b672908027a61197a6fc/README.txt) · 8cafe4dd | [GPL-3.0](https://github.com/h5p/h5p-php-library/blob/8cafe4ddb3c586014152b672908027a61197a6fc/LICENSE.txt) | Interactive content runtime, GPL review |
| [videojs/video.js](https://github.com/videojs/video.js) | [`README.md`](https://github.com/videojs/video.js/blob/5683a97edcde0e09a6ae05e3d1815c3b48f323c1/README.md) · 5683a97e | [Review terms](https://github.com/videojs/video.js/blob/5683a97edcde0e09a6ae05e3d1815c3b48f323c1/LICENSE) | Published player controls |
| [matomo-org/matomo](https://github.com/matomo-org/matomo) | [`plugins`](https://github.com/matomo-org/matomo/tree/d9520763eb1431ce9c62cf65edefba97747db925/plugins) · d9520763 | [GPL-3.0](https://github.com/matomo-org/matomo/blob/d9520763eb1431ce9c62cf65edefba97747db925/LICENSE) | Optional self-hosted playback analytics |
| [OpenMontageInc/OpenMontage](https://github.com/OpenMontageInc/OpenMontage) | [`README.md`](https://github.com/OpenMontageInc/OpenMontage/blob/cdf36a075870201b164c1d865c00dbf7243c9ac0/README.md) · cdf36a07 | [AGPL-3.0](https://github.com/OpenMontageInc/OpenMontage/blob/cdf36a075870201b164c1d865c00dbf7243c9ac0/LICENSE) | Agent editing comparison, AGPL |
| [remotion-dev/remotion](https://github.com/remotion-dev/remotion) | [`README.md`](https://github.com/remotion-dev/remotion/blob/6d1fe5ee82164823223b4600e1ebf5b37d74ca79/README.md) · 6d1fe5ee | [Review terms](https://github.com/remotion-dev/remotion/blob/6d1fe5ee82164823223b4600e1ebf5b37d74ca79/LICENSE.md) | Programmatic rendering comparison, custom terms |
| [pipecat-ai/pipecat](https://github.com/pipecat-ai/pipecat) | [`examples`](https://github.com/pipecat-ai/pipecat/tree/7d96b511273d93a84ba1a1c762a89ea3a70477e1/examples) · 7d96b511 | [BSD-2-Clause](https://github.com/pipecat-ai/pipecat/blob/7d96b511273d93a84ba1a1c762a89ea3a70477e1/LICENSE) | Conversational pipeline and interruptions |
| [livekit/agents](https://github.com/livekit/agents) | [`livekit-agents`](https://github.com/livekit/agents/tree/a1e3c415fa81fb5f2dee61e68ea5eca2fa58fe61/livekit-agents) · a1e3c415 | [Apache-2.0](https://github.com/livekit/agents/blob/a1e3c415fa81fb5f2dee61e68ea5eca2fa58fe61/LICENSE) | Realtime orchestration and plugins |

### Streaming

| Repository | Pinned entry | Code terms | What to check |
|---|---|---|---|
| [livekit/livekit](https://github.com/livekit/livekit) | [`pkg`](https://github.com/livekit/livekit/tree/59d5b8cc0c52e8325b08966eaba82f272d31bd24/pkg) · 59d5b8cc | [Apache-2.0](https://github.com/livekit/livekit/blob/59d5b8cc0c52e8325b08966eaba82f272d31bd24/LICENSE) | WebRTC transport and media rooms |

### Connection and file handling

| Repository | Pinned entry | Code terms | What to check |
|---|---|---|---|
| [googlecolab/google-colab-cli](https://github.com/googlecolab/google-colab-cli) | [`docs`](https://github.com/googlecolab/google-colab-cli/tree/8ba63ff1702dc15a7ac47bf68d187ca826f1d9b7/docs) · 8ba63ff1 | [Apache-2.0](https://github.com/googlecolab/google-colab-cli/blob/8ba63ff1702dc15a7ac47bf68d187ca826f1d9b7/LICENSE) | Google CLI for bounded remote jobs and file exchange, subject to plan restrictions |
| [replicate/replicate-javascript](https://github.com/replicate/replicate-javascript) | [`index.d.ts`](https://github.com/replicate/replicate-javascript/blob/2fd6f3944f5e252f2eb7cd4e9e5416786b9c4861/index.d.ts) · 2fd6f394 | [Apache-2.0](https://github.com/replicate/replicate-javascript/blob/2fd6f3944f5e252f2eb7cd4e9e5416786b9c4861/LICENSE) | Replicate prediction types and status handling |
| [101arrowz/fflate](https://github.com/101arrowz/fflate) | [`src`](https://github.com/101arrowz/fflate/tree/cdd3dcc97a2441145b8195fdf11119e9275e95c4/src) · cdd3dcc9 | [MIT](https://github.com/101arrowz/fflate/blob/cdd3dcc97a2441145b8195fdf11119e9275e95c4/LICENSE) | Project archive import and export |
| [rjsf-team/react-jsonschema-form](https://github.com/rjsf-team/react-jsonschema-form) | [`packages`](https://github.com/rjsf-team/react-jsonschema-form/tree/4f0e9df16e51e211bd14eadb97dd57d85211b4f4/packages) · 4f0e9df1 | [Apache-2.0](https://github.com/rjsf-team/react-jsonschema-form/blob/4f0e9df16e51e211bd14eadb97dd57d85211b4f4/LICENSE.md) | Model-specific forms from schema |

### Course content and authoring

| Repository | Pinned entry | Code terms | What to check |
|---|---|---|---|
| [pipwerks/scorm-api-wrapper](https://github.com/pipwerks/scorm-api-wrapper) | [`src`](https://github.com/pipwerks/scorm-api-wrapper/tree/82e455b4032ee08febf64d2fa2bf1aacaebaa446/src) · 82e455b4 | Unclassified | SCORM launch and completion reference, verify permission |
| [scanny/python-pptx](https://github.com/scanny/python-pptx) | [`src`](https://github.com/scanny/python-pptx/tree/278b47b1dedd5b46ee84c286e77cdfb0bf4594be/src) · 278b47b1 | [MIT](https://github.com/scanny/python-pptx/blob/278b47b1dedd5b46ee84c286e77cdfb0bf4594be/LICENSE) | Slide document parsing |
| [Hopding/pdf-lib](https://github.com/Hopding/pdf-lib) | [`src`](https://github.com/Hopding/pdf-lib/tree/93dd36e85aa659a3bca09867d2d8fac172501fbe/src) · 93dd36e8 | [MIT](https://github.com/Hopding/pdf-lib/blob/93dd36e85aa659a3bca09867d2d8fac172501fbe/LICENSE.md) | Browser PDF handling |
| [Neywa-Labs/mlx-audio](https://github.com/Neywa-Labs/mlx-audio) | [`mlx_audio`](https://github.com/Neywa-Labs/mlx-audio/tree/6e451db9e3816ab96111404d11585641b97b0f5d/mlx_audio) · 6e451db9 | [MIT](https://github.com/Neywa-Labs/mlx-audio/blob/6e451db9e3816ab96111404d11585641b97b0f5d/LICENSE) | Apple Silicon speech inference |

## Search coverage

These 14 queries returned 536 distinct names combined. The search sampled up to 50 repositories per query, ordered by stars. The four studies together used 48 queries. Counts overlap across products. Search results include irrelevant matches, forks and the launch repos themselves. Direct checks of upstream projects, product documentation and references from this workspace supplemented the search. Only selected candidates appear above. No third-party project was installed or benchmarked for this inventory.

| GitHub repository search | Results sampled |
|---|---:|
| ["heygen alternative"](https://github.com/search?type=repositories&q=%22heygen%20alternative%22&s=stars&o=desc) | 7 |
| ["heygen clone"](https://github.com/search?type=repositories&q=%22heygen%20clone%22&s=stars&o=desc) | 14 |
| [talking avatar realtime](https://github.com/search?type=repositories&q=talking%20avatar%20realtime&s=stars&o=desc) | 28 |
| [video dubbing translation](https://github.com/search?type=repositories&q=video%20dubbing%20translation&s=stars&o=desc) | 50 |
| [AI video editor react](https://github.com/search?type=repositories&q=AI%20video%20editor%20react&s=stars&o=desc) | 50 |
| [ai avatar studio](https://github.com/search?type=repositories&q=ai%20avatar%20studio&s=stars&o=desc) | 50 |
| [AI video agent](https://github.com/search?type=repositories&q=AI%20video%20agent&s=stars&o=desc) | 50 |
| [heygen alternative in:readme lip sync local](https://github.com/search?type=repositories&q=heygen%20alternative%20in%3Areadme%20lip%20sync%20local&s=stars&o=desc) | 50 |
| [audio driven portrait](https://github.com/search?type=repositories&q=audio%20driven%20portrait&s=stars&o=desc) | 41 |
| [speech to video avatar](https://github.com/search?type=repositories&q=speech%20to%20video%20avatar&s=stars&o=desc) | 50 |
| [live avatar WebRTC](https://github.com/search?type=repositories&q=live%20avatar%20WebRTC&s=stars&o=desc) | 32 |
| [open source dubbing](https://github.com/search?type=repositories&q=open%20source%20dubbing&s=stars&o=desc) | 50 |
| [AI video translation lip sync](https://github.com/search?type=repositories&q=AI%20video%20translation%20lip%20sync&s=stars&o=desc) | 50 |
| [React timeline video editor](https://github.com/search?type=repositories&q=React%20timeline%20video%20editor&s=stars&o=desc) | 50 |

## Public surface index

Grouped links come from the vendor’s public documentation or sitemap. Labels use the URL paths, so similarly named models and operations can be distinguished by destination. Each section links back to its discovery index. These are inspection targets, including operations, variants and support pages. A link alone does not establish a separate screen, available model weights, or successful execution.

### Getting Started

[Source index](https://developers.heygen.com/llms.txt) · 6 links

- [for ai agents](https://developers.heygen.com/docs/for-ai-agents.md) · [quick start](https://developers.heygen.com/docs/quick-start.md) · [stripe projects](https://developers.heygen.com/docs/stripe-projects.md) · [discord](https://developers.heygen.com/docs/discord.md) · [slack](https://developers.heygen.com/docs/slack.md) · [changelog](https://developers.heygen.com/docs/changelog.md)

### Authentication

[Source index](https://developers.heygen.com/llms.txt) · 2 links

- [api key](https://developers.heygen.com/docs/api-key.md) · [api key permissions](https://developers.heygen.com/docs/api-key-permissions.md)

### Video

[Source index](https://developers.heygen.com/llms.txt) · 1 links

- [heygen video](https://developers.heygen.com/docs/models/heygen-video.md)

### Avatar

[Source index](https://developers.heygen.com/llms.txt) · 1 links

- [live avatar](https://developers.heygen.com/docs/live-avatar.md)

### Voice

[Source index](https://developers.heygen.com/llms.txt) · 11 links

- [heygen voice](https://developers.heygen.com/docs/models/heygen-voice.md) · [heygen voice speech](https://developers.heygen.com/docs/voices/heygen-voice-speech.md) · [heygen voice audio tags](https://developers.heygen.com/docs/voices/heygen-voice-audio-tags.md) · [heygen voice pronunciation](https://developers.heygen.com/docs/voices/heygen-voice-pronunciation.md) · [heygen voice expressiveness boost](https://developers.heygen.com/docs/voices/heygen-voice-expressiveness-boost.md) · [heygen voice adaptive image](https://developers.heygen.com/docs/voices/heygen-voice-adaptive-image.md)
- [heygen voice similarity](https://developers.heygen.com/docs/voices/heygen-voice-similarity.md) · [speech to speech](https://developers.heygen.com/docs/voices/speech-to-speech.md) · [voices/overview](https://developers.heygen.com/docs/voices/overview.md) · [heygen voice instant clone](https://developers.heygen.com/docs/voices/heygen-voice-instant-clone.md) · [professional voice clone](https://developers.heygen.com/docs/voices/professional-voice-clone.md)

### Audio

[Source index](https://developers.heygen.com/llms.txt) · 2 links

- [background music](https://developers.heygen.com/docs/background-music.md) · [sound effects](https://developers.heygen.com/docs/sound-effects.md)

### Image

[Source index](https://developers.heygen.com/llms.txt) · 1 links

- [heygen image](https://developers.heygen.com/docs/models/heygen-image.md)

### Decision

[Source index](https://developers.heygen.com/llms.txt) · 1 links

- [heygen decision](https://developers.heygen.com/docs/models/heygen-decision.md)

### Video editing

[Source index](https://developers.heygen.com/llms.txt) · 6 links

- [video translate](https://developers.heygen.com/docs/video-translate.md) · [video translation precision](https://developers.heygen.com/docs/video-translation-precision.md) · [lipsync speed](https://developers.heygen.com/docs/lipsync-speed.md) · [lipsync precision](https://developers.heygen.com/docs/lipsync-precision.md) · [ai clipping](https://developers.heygen.com/docs/ai-clipping.md) · [filler word removal](https://developers.heygen.com/docs/filler-word-removal.md)

### Brand

[Source index](https://developers.heygen.com/llms.txt) · 9 links

- [brand kits](https://developers.heygen.com/docs/brand-kits.md) · [import](https://developers.heygen.com/docs/brand-kits/import.md) · [manage](https://developers.heygen.com/docs/brand-kits/manage.md) · [apply](https://developers.heygen.com/docs/brand-kits/apply.md) · [brand glossary](https://developers.heygen.com/docs/brand-glossary.md) · [pronunciations](https://developers.heygen.com/docs/brand-glossary/pronunciations.md)
- [translation rules](https://developers.heygen.com/docs/brand-glossary/translation-rules.md) · [manage](https://developers.heygen.com/docs/brand-glossary/manage.md) · [apply](https://developers.heygen.com/docs/brand-glossary/apply.md)

### Platform · Batches

[Source index](https://developers.heygen.com/llms.txt) · 4 links

- [batch videos](https://developers.heygen.com/docs/batch-videos.md) · [batch video translations](https://developers.heygen.com/docs/batch-video-translations.md) · [batch lipsyncs](https://developers.heygen.com/docs/batch-lipsyncs.md) · [batch assets](https://developers.heygen.com/docs/batch-assets.md)

### Platform · Assets

[Source index](https://developers.heygen.com/llms.txt) · 4 links

- [assets](https://developers.heygen.com/docs/assets.md) · [upload assets](https://developers.heygen.com/docs/upload-assets.md) · [direct upload](https://developers.heygen.com/docs/direct-upload.md) · [folders](https://developers.heygen.com/docs/folders.md)

### Platform · Webhooks

[Source index](https://developers.heygen.com/llms.txt) · 5 links

- [webhooks](https://developers.heygen.com/docs/webhooks.md) · [webhook events](https://developers.heygen.com/docs/webhook-events.md) · [webhook retries](https://developers.heygen.com/docs/webhook-retries.md) · [webhook deliveries](https://developers.heygen.com/docs/webhook-deliveries.md) · [webhook send again](https://developers.heygen.com/docs/webhook-send-again.md)

### Platform · Limits

[Source index](https://developers.heygen.com/llms.txt) · 5 links

- [usage limits](https://developers.heygen.com/docs/usage-limits.md) · [burst](https://developers.heygen.com/docs/burst.md) · [service tier](https://developers.heygen.com/docs/service-tier.md) · [pricing estimate](https://developers.heygen.com/docs/pricing-estimate.md) · [error codes](https://developers.heygen.com/docs/error-codes.md)

### Platform · Logs

[Source index](https://developers.heygen.com/llms.txt) · 1 links

- [request logs](https://developers.heygen.com/docs/request-logs.md)

### Platform · Feedback

[Source index](https://developers.heygen.com/llms.txt) · 1 links

- [feedback](https://developers.heygen.com/docs/feedback.md)

### Platform · Compliance

[Source index](https://developers.heygen.com/llms.txt) · 1 links

- [compliance](https://developers.heygen.com/docs/compliance.md)

### Account & Billing

[Source index](https://developers.heygen.com/llms.txt) · 1 links

- [user profile](https://developers.heygen.com/docs/user-profile.md)

### Versioning

[Source index](https://developers.heygen.com/llms.txt) · 1 links

- [endpoint version comparison](https://developers.heygen.com/docs/endpoint-version-comparison.md)

### CLI

[Source index](https://developers.heygen.com/llms.txt) · 5 links

- [cli](https://developers.heygen.com/docs/cli.md) · [commands](https://developers.heygen.com/docs/commands.md) · [output modes](https://developers.heygen.com/docs/output-modes.md) · [features](https://developers.heygen.com/docs/features.md) · [examples](https://developers.heygen.com/docs/examples.md)

### Agent Skills

[Source index](https://developers.heygen.com/llms.txt) · 5 links

- [skills/overview](https://developers.heygen.com/docs/skills/overview.md) · [install](https://developers.heygen.com/docs/skills/install.md) · [heygen video](https://developers.heygen.com/docs/skills/heygen-video.md) · [heygen avatar](https://developers.heygen.com/docs/skills/heygen-avatar.md) · [heygen translate](https://developers.heygen.com/docs/skills/heygen-translate.md)

### MCP

[Source index](https://developers.heygen.com/llms.txt) · 12 links

- [mcp/overview](https://developers.heygen.com/docs/mcp/overview.md) · [claude code](https://developers.heygen.com/docs/mcp/claude-code.md) · [claude web](https://developers.heygen.com/docs/mcp/claude-web.md) · [codex cli](https://developers.heygen.com/docs/mcp/codex-cli.md) · [cursor](https://developers.heygen.com/docs/mcp/cursor.md) · [gemini](https://developers.heygen.com/docs/mcp/gemini.md)
- [gemini cli](https://developers.heygen.com/docs/mcp/gemini-cli.md) · [grok](https://developers.heygen.com/docs/mcp/grok.md) · [lovable](https://developers.heygen.com/docs/mcp/lovable.md) · [manus](https://developers.heygen.com/docs/mcp/manus.md) · [open ai](https://developers.heygen.com/docs/mcp/open-ai.md) · [superhuman](https://developers.heygen.com/docs/mcp/superhuman.md)

### Cookbook (Use-Case Workflows)

[Source index](https://developers.heygen.com/llms.txt) · 16 links

- [cookbook](https://developers.heygen.com/docs/cookbook.md) · [showcase](https://developers.heygen.com/docs/showcase.md) · [social media content pipeline](https://developers.heygen.com/docs/social-media-content-pipeline.md) · [personalized sales outreach](https://developers.heygen.com/docs/personalized-sales-outreach.md) · [training and onboarding videos](https://developers.heygen.com/docs/training-and-onboarding-videos.md) · [product demo videos](https://developers.heygen.com/docs/product-demo-videos.md)
- [multilingual content](https://developers.heygen.com/docs/multilingual-content.md) · [content repurposing](https://developers.heygen.com/docs/content-repurposing.md) · [real estate listing videos](https://developers.heygen.com/docs/real-estate-listing-videos.md) · [e commerce product videos](https://developers.heygen.com/docs/e-commerce-product-videos.md) · [automated broadcast](https://developers.heygen.com/docs/automated-broadcast.md) · [docs to video](https://developers.heygen.com/docs/docs-to-video.md)
- [personalized greetings and recognition](https://developers.heygen.com/docs/personalized-greetings-and-recognition.md) · [motion graphics](https://developers.heygen.com/docs/motion-graphics.md) · [data to video](https://developers.heygen.com/docs/data-to-video.md) · [automated pipeline](https://developers.heygen.com/docs/automated-pipeline.md)

### API Reference · Video

[Source index](https://developers.heygen.com/llms.txt) · 7 links

- [create video](https://developers.heygen.com/docs/reference/create-video.md) · [get video](https://developers.heygen.com/docs/reference/get-video.md) · [list videos](https://developers.heygen.com/docs/reference/list-videos.md) · [delete video](https://developers.heygen.com/docs/reference/delete-video.md) · [get video scenes](https://developers.heygen.com/docs/reference/get-video-scenes.md) · [create heygen video](https://developers.heygen.com/docs/reference/create-heygen-video.md)
- [get heygen video](https://developers.heygen.com/docs/reference/get-heygen-video.md)

### API Reference · Avatar

[Source index](https://developers.heygen.com/llms.txt) · 12 links

- [create avatar](https://developers.heygen.com/docs/reference/create-avatar.md) · [create avatar consent](https://developers.heygen.com/docs/reference/create-avatar-consent.md) · [create avatar looks](https://developers.heygen.com/docs/reference/create-avatar-looks.md) · [list look templates](https://developers.heygen.com/docs/reference/list-look-templates.md) · [get avatar group](https://developers.heygen.com/docs/reference/get-avatar-group.md) · [list avatar groups](https://developers.heygen.com/docs/reference/list-avatar-groups.md)
- [update avatar group](https://developers.heygen.com/docs/reference/update-avatar-group.md) · [get avatar look](https://developers.heygen.com/docs/reference/get-avatar-look.md) · [list avatar looks](https://developers.heygen.com/docs/reference/list-avatar-looks.md) · [update avatar look](https://developers.heygen.com/docs/reference/update-avatar-look.md) · [delete avatar look](https://developers.heygen.com/docs/reference/delete-avatar-look.md) · [delete avatar group](https://developers.heygen.com/docs/reference/delete-avatar-group.md)

### API Reference · Voice

[Source index](https://developers.heygen.com/llms.txt) · 8 links

- [generate model speech](https://developers.heygen.com/docs/reference/generate-model-speech.md) · [stream speech](https://developers.heygen.com/docs/reference/stream-speech.md) · [convert model speech](https://developers.heygen.com/docs/reference/convert-model-speech.md) · [list audio voices](https://developers.heygen.com/docs/reference/list-audio-voices.md) · [get an audio voice](https://developers.heygen.com/docs/reference/get-an-audio-voice.md) · [create or retrain an audio voice](https://developers.heygen.com/docs/reference/create-or-retrain-an-audio-voice.md)
- [delete an audio voice](https://developers.heygen.com/docs/reference/delete-an-audio-voice.md) · [create speech input token](https://developers.heygen.com/docs/reference/create-speech-input-token.md)

### API Reference · Audio

[Source index](https://developers.heygen.com/llms.txt) · 1 links

- [search audio music or sound effects](https://developers.heygen.com/docs/reference/search-audio-music-or-sound-effects.md)

### API Reference · Image

[Source index](https://developers.heygen.com/llms.txt) · 2 links

- [create heygen image](https://developers.heygen.com/docs/reference/create-heygen-image.md) · [get heygen image](https://developers.heygen.com/docs/reference/get-heygen-image.md)

### API Reference · Video editing

[Source index](https://developers.heygen.com/llms.txt) · 24 links

- [create video translation](https://developers.heygen.com/docs/reference/create-video-translation.md) · [get video translation](https://developers.heygen.com/docs/reference/get-video-translation.md) · [list video translations](https://developers.heygen.com/docs/reference/list-video-translations.md) · [list supported translation languages](https://developers.heygen.com/docs/reference/list-supported-translation-languages.md) · [update video translation](https://developers.heygen.com/docs/reference/update-video-translation.md) · [delete video translation](https://developers.heygen.com/docs/reference/delete-video-translation.md)
- [create proofread session](https://developers.heygen.com/docs/reference/create-proofread-session.md) · [get proofread session](https://developers.heygen.com/docs/reference/get-proofread-session.md) · [download proofread srt](https://developers.heygen.com/docs/reference/download-proofread-srt.md) · [upload proofread srt](https://developers.heygen.com/docs/reference/upload-proofread-srt.md) · [generate video from proofread](https://developers.heygen.com/docs/reference/generate-video-from-proofread.md) · [list proofread sessions](https://developers.heygen.com/docs/reference/list-proofread-sessions.md)
- [delete proofread session](https://developers.heygen.com/docs/reference/delete-proofread-session.md) · [create lipsync](https://developers.heygen.com/docs/reference/create-lipsync.md) · [get lipsync](https://developers.heygen.com/docs/reference/get-lipsync.md) · [list lipsyncs](https://developers.heygen.com/docs/reference/list-lipsyncs.md) · [update lipsync](https://developers.heygen.com/docs/reference/update-lipsync.md) · [delete lipsync](https://developers.heygen.com/docs/reference/delete-lipsync.md)
- [create ai clipping](https://developers.heygen.com/docs/reference/create-ai-clipping.md) · [get ai clipping](https://developers.heygen.com/docs/reference/get-ai-clipping.md) · [list ai clipping](https://developers.heygen.com/docs/reference/list-ai-clipping.md) · [delete ai clipping](https://developers.heygen.com/docs/reference/delete-ai-clipping.md) · [create filler word removal](https://developers.heygen.com/docs/reference/create-filler-word-removal.md) · [get filler word removal](https://developers.heygen.com/docs/reference/get-filler-word-removal.md)

### API Reference · Video Agent

[Source index](https://developers.heygen.com/llms.txt) · 8 links

- [create video agent session](https://developers.heygen.com/docs/reference/create-video-agent-session.md) · [get video agent session](https://developers.heygen.com/docs/reference/get-video-agent-session.md) · [list video agent sessions](https://developers.heygen.com/docs/reference/list-video-agent-sessions.md) · [list session videos](https://developers.heygen.com/docs/reference/list-session-videos.md) · [list video agent styles](https://developers.heygen.com/docs/reference/list-video-agent-styles.md) · [get session resource](https://developers.heygen.com/docs/reference/get-session-resource.md)
- [send message or request revision](https://developers.heygen.com/docs/reference/send-message-or-request-revision.md) · [stop video agent session](https://developers.heygen.com/docs/reference/stop-video-agent-session.md)

### API Reference · Templates

[Source index](https://developers.heygen.com/llms.txt) · 7 links

- [list templates](https://developers.heygen.com/docs/reference/list-templates.md) · [get template](https://developers.heygen.com/docs/reference/get-template.md) · [generate video from template](https://developers.heygen.com/docs/reference/generate-video-from-template.md) · [create template from video](https://developers.heygen.com/docs/reference/create-template-from-video.md) · [update template](https://developers.heygen.com/docs/reference/update-template.md) · [set template variables](https://developers.heygen.com/docs/reference/set-template-variables.md)
- [delete template](https://developers.heygen.com/docs/reference/delete-template.md)

### API Reference · HyperFrames

[Source index](https://developers.heygen.com/llms.txt) · 4 links

- [create hyperframes render](https://developers.heygen.com/docs/reference/create-hyperframes-render.md) · [get hyperframes render](https://developers.heygen.com/docs/reference/get-hyperframes-render.md) · [list hyperframes renders](https://developers.heygen.com/docs/reference/list-hyperframes-renders.md) · [delete hyperframes render](https://developers.heygen.com/docs/reference/delete-hyperframes-render.md)

### API Reference · Brand

[Source index](https://developers.heygen.com/llms.txt) · 10 links

- [create brand kit](https://developers.heygen.com/docs/reference/create-brand-kit.md) · [get brand kit](https://developers.heygen.com/docs/reference/get-brand-kit.md) · [list brand kits](https://developers.heygen.com/docs/reference/list-brand-kits.md) · [update brand kit](https://developers.heygen.com/docs/reference/update-brand-kit.md) · [delete brand kit](https://developers.heygen.com/docs/reference/delete-brand-kit.md) · [create brand glossary](https://developers.heygen.com/docs/reference/create-brand-glossary.md)
- [update brand glossary](https://developers.heygen.com/docs/reference/update-brand-glossary.md) · [list brand glossaries](https://developers.heygen.com/docs/reference/list-brand-glossaries.md) · [get brand glossary](https://developers.heygen.com/docs/reference/get-brand-glossary.md) · [delete brand glossary](https://developers.heygen.com/docs/reference/delete-brand-glossary.md)

### API Reference · Assets and folders

[Source index](https://developers.heygen.com/llms.txt) · 7 links

- [upload asset](https://developers.heygen.com/docs/reference/upload-asset.md) · [create asset upload](https://developers.heygen.com/docs/reference/create-asset-upload.md) · [complete asset upload](https://developers.heygen.com/docs/reference/complete-asset-upload.md) · [get asset](https://developers.heygen.com/docs/reference/get-asset.md) · [delete asset](https://developers.heygen.com/docs/reference/delete-asset.md) · [create folder](https://developers.heygen.com/docs/reference/create-folder.md)
- [get folder](https://developers.heygen.com/docs/reference/get-folder.md)

### API Reference · Batches

[Source index](https://developers.heygen.com/llms.txt) · 13 links

- [create video batch](https://developers.heygen.com/docs/reference/create-video-batch.md) · [get video batch](https://developers.heygen.com/docs/reference/get-video-batch.md) · [create video translation batch](https://developers.heygen.com/docs/reference/create-video-translation-batch.md) · [create lipsync batch](https://developers.heygen.com/docs/reference/create-lipsync-batch.md) · [create asset upload batch](https://developers.heygen.com/docs/reference/create-asset-upload-batch.md) · [complete asset upload batch](https://developers.heygen.com/docs/reference/complete-asset-upload-batch.md)
- [get video translation batch](https://developers.heygen.com/docs/reference/get-video-translation-batch.md) · [get lipsync batch](https://developers.heygen.com/docs/reference/get-lipsync-batch.md) · [get asset batch](https://developers.heygen.com/docs/reference/get-asset-batch.md) · [bulk video statuses](https://developers.heygen.com/docs/reference/bulk-video-statuses.md) · [bulk video translation statuses](https://developers.heygen.com/docs/reference/bulk-video-translation-statuses.md) · [bulk lipsync statuses](https://developers.heygen.com/docs/reference/bulk-lipsync-statuses.md)
- [bulk asset statuses](https://developers.heygen.com/docs/reference/bulk-asset-statuses.md)

### API Reference · Webhooks

[Source index](https://developers.heygen.com/llms.txt) · 9 links

- [create webhook endpoint](https://developers.heygen.com/docs/reference/create-webhook-endpoint.md) · [list webhook endpoints](https://developers.heygen.com/docs/reference/list-webhook-endpoints.md) · [update webhook endpoint](https://developers.heygen.com/docs/reference/update-webhook-endpoint.md) · [delete webhook endpoint](https://developers.heygen.com/docs/reference/delete-webhook-endpoint.md) · [rotate webhook signing secret](https://developers.heygen.com/docs/reference/rotate-webhook-signing-secret.md) · [list webhook event types](https://developers.heygen.com/docs/reference/list-webhook-event-types.md)
- [list webhook events](https://developers.heygen.com/docs/reference/list-webhook-events.md) · [list webhook deliveries](https://developers.heygen.com/docs/reference/list-webhook-deliveries.md) · [send webhook event again](https://developers.heygen.com/docs/reference/send-webhook-event-again.md)

### API Reference · Account and usage

[Source index](https://developers.heygen.com/llms.txt) · 2 links

- [get current user](https://developers.heygen.com/docs/reference/get-current-user.md) · [get current api key](https://developers.heygen.com/docs/reference/get-current-api-key.md)

### OpenAPI Specs

[Source index](https://developers.heygen.com/llms.txt) · 1 links

- [external api.json](https://developers.heygen.com/openapi/external-api.json)

## HTTP operation checklist

The published specifications contained **211 method and path pairs** on the review date. All are verification targets. For each method capture the source schema revision, accepted and rejected inputs, authentication scope, expected status and payload, side effects, timeout handling and recovery. Prioritize v3. The published specification also contains older version paths. Their presence alone does not establish availability. Check current version policy before offering any compatibility route.

### api.heygen.com

[Official schema](https://developers.heygen.com/openapi/external-api.json) · 211 operations on 157 paths

| Relative path | Methods to verify |
|---|---|
| `/v3/videos` | POST, GET |
| `/v3/videos/voice-capabilities` | GET |
| `/v3/videos/{video_id}` | GET, POST, DELETE |
| `/v3/videos/{video_id}/scenes` | GET |
| `/v3/videos/{video_id}/deliveries` | POST |
| `/v3/models/videos` | POST |
| `/v3/models/videos/{video_id}` | GET |
| `/v3/avatars` | POST, GET |
| `/v3/avatars/{group_id}` | GET, PATCH, DELETE |
| `/v3/avatars/{group_id}/consent` | POST |
| `/v3/avatars/looks` | GET, POST |
| `/v3/avatars/look-templates` | GET |
| `/v3/avatars/looks/{look_id}` | GET, PATCH, DELETE |
| `/v3/models/avatars` | POST |
| `/v3/models/audio/voices` | POST, GET |
| `/v3/models/audio/sts` | POST |
| `/v3/models/audio/tts` | POST |
| `/v3/models/audio/tts/stream` | POST |
| `/v3/models/audio/tts/stream-input/tokens` | POST |
| `/v3/models/audio/voices/languages` | GET |
| `/v3/models/audio/voices/{voice_id}` | GET, DELETE |
| `/v3/audio/sounds` | GET |
| `/v3/models/audio/transcriptions` | POST |
| `/v3/audio/transcriptions` | POST |
| `/v3/audio/transcriptions/{transcription_id}` | GET |
| `/v3/audio/music` | POST |
| `/v3/audio/music/{music_id}` | GET |
| `/v3/audio/analysis` | POST |
| `/v3/audio/stems` | POST |
| `/v3/audio/stems/{stems_id}` | GET |
| `/v3/models/images` | POST |
| `/v3/models/images/{generation_id}` | GET |
| `/v3/images` | POST |
| `/v3/images/{generation_id}` | GET |
| `/v3/background-removals` | POST, GET |
| `/v3/background-removals/{job_id}` | GET, DELETE |
| `/v3/video-analyses` | POST |
| `/v3/video-analyses/{analysis_id}` | GET |
| `/v3/video-translations` | POST, GET |
| `/v3/video-translations/{video_translation_id}` | GET, PATCH, DELETE |
| `/v3/video-translations/languages` | GET |
| `/v3/video-translations/proofreads` | POST, GET |
| `/v3/video-translations/proofreads/{proofread_id}` | GET, DELETE |
| `/v3/video-translations/proofreads/{proofread_id}/srt` | GET, PUT |
| `/v3/video-translations/proofreads/{proofread_id}/generate` | POST |
| `/v3/lipsyncs` | POST, GET |
| `/v3/lipsyncs/{lipsync_id}` | GET, PATCH, DELETE |
| `/v3/ai-clipping/{job_id}` | GET, DELETE |
| `/v3/ai-clipping` | GET, POST |
| `/v3/filler-word-removals` | POST |
| `/v3/filler-word-removals/{filler_word_removal_id}` | GET |
| `/v3/video-agents` | POST, GET |
| `/v3/video-agents/styles` | GET |
| `/v3/video-agents/{session_id}` | GET, POST |
| `/v3/video-agents/{session_id}/resources/{resource_id}` | GET |
| `/v3/video-agents/{session_id}/videos` | GET |
| `/v3/video-agents/{session_id}/stop` | POST |
| `/v3/templates` | GET, POST |
| `/v3/templates/{template_id}` | PATCH, DELETE, GET, POST |
| `/v3/templates/{template_id}/variables` | PUT |
| `/v3/hyperframes/results/speech/{request_id}/file` | GET |
| `/v3/hyperframes/results/music/{music_id}/file` | GET |
| `/v3/hyperframes/renders` | POST, GET |
| `/v3/hyperframes/renders/{render_id}` | GET, DELETE |
| `/v3/brand-glossaries` | GET, POST |
| `/v3/brand-kits` | POST, GET |
| `/v3/brand-kits/{brand_kit_id}` | GET, PATCH, DELETE |
| `/v3/brand-kits/{brand_kit_id}/logos` | POST |
| `/v3/brand-glossaries/{brand_glossary_id}` | GET, PATCH, DELETE |
| `/v3/folders` | POST |
| `/v3/folders/{folder_id}` | GET |
| `/v3/assets/search` | GET |
| `/v3/assets/deep-search` | POST |
| `/v3/assets/deep-search/{job_id}` | GET |
| `/v3/assets` | POST, GET |
| `/v3/assets/{asset_id}` | GET, DELETE |
| `/v3/assets/direct-uploads` | POST |
| `/v3/assets/{asset_id}/complete` | POST |
| `/v3/assets/{asset_id}/parts` | POST, GET, DELETE |
| `/v3/videos/batches` | POST |
| `/v3/videos/batches/{batch_id}` | GET |
| `/v3/videos/statuses` | GET |
| `/v3/video-translations/batches` | POST |
| `/v3/video-translations/batches/{batch_id}` | GET |
| `/v3/video-translations/statuses` | GET |
| `/v3/lipsyncs/batches` | POST |
| `/v3/lipsyncs/batches/{batch_id}` | GET |
| `/v3/lipsyncs/statuses` | GET |
| `/v3/assets/direct-uploads/batches` | POST |
| `/v3/assets/complete/batches` | POST |
| `/v3/assets/batches/{batch_id}` | GET |
| `/v3/assets/statuses` | GET |
| `/v3/webhooks/event-types` | GET |
| `/v3/webhooks/endpoints` | GET, POST |
| `/v3/webhooks/endpoints/{endpoint_id}` | PATCH, DELETE |
| `/v3/webhooks/endpoints/{endpoint_id}/rotate-secret` | POST |
| `/v3/webhooks/events` | GET |
| `/v3/webhooks/deliveries` | GET |
| `/v3/webhooks/events/{event_id}/redeliver` | POST |
| `/v3/workflows` | POST, GET |
| `/v3/workflows/{workflow_id}` | GET, PATCH |
| `/v3/workflows/{workflow_id}/versions` | POST, GET |
| `/v3/workflows/{workflow_id}/versions/{version_number}` | GET |
| `/v3/workflows/node-types` | GET |
| `/v3/workflow-runs` | POST, GET |
| `/v3/workflow-runs/{run_id}` | GET |
| `/v3/workflow-runs/{run_id}/cancel` | POST |
| `/v3/workflow-runs/{run_id}/nodes` | GET |
| `/v3/video-quality/comparisons` | POST |
| `/v3/video-quality/comparisons/{comparison_id}` | GET |
| `/v3/video-quality/comparisons/batches` | POST |
| `/v3/video-quality/comparisons/batches/{batch_id}` | GET |
| `/v3/feedback` | POST |
| `/v3/users/me` | GET |
| `/v3/api_keys/self` | GET |
| `/v3/requests` | GET |
| `/v3/usage` | GET |
| `/v3/usage/errors` | GET |
| `/v3/usage/jobs` | GET |
| `/v1/video_agent/generate` | POST |
| `/v1/audio/text_to_speech` | POST |
| `/v1/audio/voices` | GET |
| `/v3/voices/speech` | POST (deprecated) |
| `/v3/voices` | POST (deprecated), GET (deprecated) |
| `/v3/voices/clone` | POST (deprecated) |
| `/v3/voices/{voice_id}` | GET (deprecated), DELETE (deprecated) |
| `/v2/videos` | POST, GET |
| `/v2/videos/{video_id}` | GET, DELETE |
| `/v2/video_translate` | POST |
| `/v2/video_translate/target_languages` | GET |
| `/v2/video_translate/caption` | GET |
| `/v3/custom-agents` | GET |
| `/v3/custom-agents/{agent_id}` | GET |
| `/v3/custom-agents/{agent_id}/videos` | POST |
| `/v3/custom-agents/videos/{video_id}` | GET |
| `/v3/custom-agents/videos/{video_id}/edits` | POST |
| `/v1/user/me` | GET |
| `/v3/audit-logs` | GET |
| `/v1/workflows/executions` | POST |
| `/v1/workflows/graph-executions` | POST |
| `/v1/workflows/executions/{execution_id}` | GET |
| `/v1/workflows` | GET |
| `/v3/creative-studio/models` | GET |
| `/v3/creative-studio/images` | POST |
| `/v3/creative-studio/videos` | POST |
| `/v3/creative-studio/generations/{generation_id}` | GET |
| `/v3/video-upscales` | POST |
| `/v3/video-upscales/{video_upscale_id}` | GET |
| `/v3/image-upscales` | POST |
| `/v3/image-upscales/{image_upscale_id}` | GET |
| `/v3/podcasts` | POST, GET |
| `/v3/podcasts/{podcast_id}` | GET, DELETE |
| `/v3/pricing/estimate` | POST |
| `/v3/video-remix` | POST |
| `/v3/models/conversations` | POST |
| `/v3/video-generations` | POST |
| `/v3/video-generations/{generation_id}` | GET |

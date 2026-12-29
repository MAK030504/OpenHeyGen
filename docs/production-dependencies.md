# Browser distribution checks

OpenHeyGen builds the site before publishing it. A developer needs a normal `npm ci` with the development tools. The released browser app uses static files. The desktop ZIP uses those files with its own separately installed runner dependencies.

The writing, transcription and speaker detection workers import the pinned [Transformers.js](https://github.com/huggingface/transformers.js) package during the build. Its browser entry uses [ONNX Runtime Web](https://github.com/microsoft/onnxruntime). We keep the compiler inputs in development dependencies because the same npm package also installs Node image processing through Sharp. Sharp is Apache-2.0. Its optional native [libvips](https://github.com/libvips/libvips) library uses LGPL. A developer's full npm installation can still contain it. The production-only dependency tree and the published website exclude Sharp, libvips and ONNX Runtime for Node.

The browser still ships Transformers code, so the [attribution list](../apps/web/public/third-party-notices.txt) includes its Apache-2.0 terms and the ONNX Runtime MIT notice. [DiceBear](https://github.com/dicebear/dicebear) marks Avataaars as having separate terms for code and artwork. Its packaged licence identifies MIT for code and permits personal and commercial use of Pablo Stanley’s artwork. Both notices are retained.

The main app's MP4 and WebM writers use [mp4-muxer](https://github.com/Vanilagy/mp4-muxer) and [webm-muxer](https://github.com/Vanilagy/webm-muxer) under MIT. The reader uses [MP4Box.js](https://github.com/gpac/mp4box.js) under BSD-3-Clause.

The [FreeCut timeline](../vendor/freecut/UPSTREAM.md) has a separate [lockfile](../vendor/freecut/package-lock.json) and build. The [timeline credits generator](../scripts/timeline-notices.mjs) copies the [editor licence](../vendor/freecut/LICENSE), the shared Albert Sans font licence, and notices for runtime packages, including nested versions. It takes missing MIT texts from [Radix](../scripts/licenses/radix-primitives.txt), [React Resizable Panels](../scripts/licenses/react-resizable-panels.txt) and [React Remove Scroll Bar](../scripts/licenses/react-remove-scroll-bar.txt). The last package declares MIT in 2.3.8 and the copy comes from [the author's repository at 2.3.9](https://github.com/theKashey/react-remove-scroll-bar/blob/40feef13e0eb9df430e0e425c5664de93dc2750b/LICENSE).

Only this editor uses [Mediabunny 1.40.1](https://github.com/Vanilagy/mediabunny/tree/d51903edfebe9c007c6027c6943c0f60075de801/src), unmodified under [MPL-2.0](https://www.mozilla.org/en-US/MPL/2.0/). Distribute the editor with its generated `timeline/notices.txt`. Settings links directly to the terms and to instructions for obtaining the TypeScript source in `package/src` of the [locked npm archive](https://registry.npmjs.org/mediabunny/-/mediabunny-1.40.1.tgz). The policy limits this exception to that editor, package path, release, archive URL and integrity digest. Both builds use Lightning CSS as a compiler dependency.

The [browser credits](../apps/web/public/third-party-notices.txt) also collect the MIT notices for the [live avatar transport](../apps/web/public/simli-notice.txt), [voice enrollment](../apps/web/public/licenses/voice-lab.txt), [ZzFX sound synthesis](../apps/web/src/editor/sfx/zzfx.js), [SCORM wrapper](../apps/web/src/editor/course/pipwerks.js) and [GitHub icon](../apps/web/public/icons/github.svg). The course exporter includes the wrapper's notice directly in `pipwerks.js`. The [connection service](../scripts/connections/NOTICE.txt) retains its own copies, including the libraries bundled inside Standard Webhooks.

The root lockfile covers the browser, command line and server workspaces. Its MPL-2.0 entries belong to Lightning CSS, a build tool. Blue Oak applies to lru-cache and dependencies of the Node spreadsheet readers and writers. The browser spreadsheet entries use fflate. The [licence policy](../scripts/license-policy.mjs) follows workspace and worker dependencies, required peers and platform variants. Only the browser traversal skips Node backends for spreadsheets, PDF.js and Transformers.js. The build checks the resolved modules in application and worker chunks for corresponding notices. The static scan covers the workspace, desktop and timeline locks, emitted imports, native binaries, model weight files and both sets of browser notices.

The desktop archive retains dependency licences in the installed packages and [supplementary upstream copies](../runtime/licenses/README.md) for four packages. Its launcher calls a separate ComfyUI installation. Node's own distribution licence travels with the binary.

## Downloaded models

Browser workers request weights separately. Each link below identifies the revision used by its worker.

| Model | Terms and source |
| --- | --- |
| [Mini Pixel Art](https://huggingface.co/AnticPan/mini-pixel-art/tree/bd954d7888f863e37a6af8846bb523bf6aec214f) | MIT code and weights. The [dataset notice](../scripts/licenses/mini-pixel-art.txt) retains the author's qualification about the Krea terms on the synthetic training images. |
| [U²-Net small](https://huggingface.co/nfa04/u2netp-onnx/tree/8e72726f035efc3d1918c96b020d536f2b69ba0c) | Apache-2.0. The preprocessing code also retains the [rembg MIT notice](../scripts/licenses/rembg.txt). |
| [SmolLM2](https://huggingface.co/HuggingFaceTB/SmolLM2-360M-Instruct/tree/a10cc1512eabd3dde888204e902eca88bddb4951) | Apache-2.0, including the pinned tokenizer. |
| [Kokoro](https://huggingface.co/onnx-community/Kokoro-82M-v1.0-ONNX/tree/1939ad2a8e416c0acfeecc08a694d14ef25f2231) | Apache-2.0. The [pronunciation dictionary](../scripts/licenses/cmudict.txt) has separate BSD-style terms. |
| [Whisper Tiny ONNX](https://huggingface.co/onnx-community/whisper-tiny/tree/ff4177021cc41f7db950912b73ea4fdf7d01d8e7) | The conversion points to the [original model](https://huggingface.co/openai/whisper-tiny), listed as Apache-2.0. The conversion card has no separate licence field. The browser credits retain the [upstream MIT notice](../scripts/licenses/whisper.txt). |
| [pyannote segmentation 3.0 ONNX](https://huggingface.co/onnx-community/pyannote-segmentation-3.0/tree/733a93b6473d019a773298e08cefa686894b1854) | MIT on the public conversion and the [original model](https://huggingface.co/pyannote/segmentation-3.0). The [speaker worker](../apps/web/src/pages/translate/speaker-worker.ts) uses the conversion. The [CNRS notice](../apps/web/public/pyannote.LICENSE.txt) accompanies it. |

The local installer offers [Z-Image Turbo](https://huggingface.co/Comfy-Org/Z-Image-Turbo/tree/6fc90a3b1b653e935a0d175e260736de25b84df5) and the [Wan packs](../runtime/workflows/VIDEO.md) under Apache-2.0. The [model credits](../scripts/licenses/media-and-models.txt) link to the exact revisions of both Wan variants, including the compact encoder. [SDXL](https://huggingface.co/stabilityai/stable-diffusion-xl-base-1.0/tree/462165984030d82259a11f4367a4eed129e94a7b) and [SD 1.5](https://huggingface.co/stable-diffusion-v1-5/stable-diffusion-v1-5/tree/451f4fe16113bff5a5d2269ed5ad43b0592e9a14) require a manual selection and review of their Open RAIL restrictions.

The [optional notebook](../runtime/Studio-Colab.ipynb) opens on Z-Image, identifies SDXL separately and includes the [Fuobe workflow licence](../runtime/workflows/LICENSE-Fuobe.txt). Its additional downloads use the terms on these pinned model cards.

| Notebook choice | Components and terms |
| --- | --- |
| Real-ESRGAN x4+ | [Repackaged weights](https://huggingface.co/Comfy-Org/Real-ESRGAN_repackaged/tree/5fd49b7b278836f48af63ecd314d0f98ab336105), BSD-3-Clause |
| Wan 2.2 TI2V 5B | [Video model and decoder](https://huggingface.co/Comfy-Org/Wan_2.2_ComfyUI_Repackaged/tree/ee6f4a40737a995bf5818954cfce6d59443b0f04) and [UMT5 encoder](https://huggingface.co/Comfy-Org/Wan_2.1_ComfyUI_repackaged/tree/123acf1cc74bccbb9bfff8ac1ee72edc08c2341d), Apache-2.0 |
| FLUX.1 schnell | [Image model](https://huggingface.co/Comfy-Org/flux1-schnell/tree/d31e04067066d92c55ece2b01748dcc337725d7a), [CLIP and T5 encoders](https://huggingface.co/comfyanonymous/flux_text_encoders/tree/6af2a98e3f615bdfa612fbd85da93d1ed5f69ef5) and [decoder](https://huggingface.co/Comfy-Org/Lumina_Image_2.0_Repackaged/tree/5b072540ef86570fecb8249c505f23d5bdeb88cd), Apache-2.0 |

The credits include both locked ONNX Runtime Common versions. The [Microsoft consolidated notices](https://github.com/microsoft/onnxruntime/blob/8d85527a010e294a26b274749f74294b2a32cec5/ThirdPartyNotices.txt) also describe libraries available in optional builds. Their inclusion in the notice does not imply that every listed component ships in the website. The build compares the [original notice](../scripts/licenses/onnxruntime-third-party.txt) with its SHA-256 digest and checks the exact text and source URL in the shipped credits. Review this file again whenever the ONNX Runtime Web revision changes.

## Repeat the checks

Run `npm run check:licenses` after installing dependencies to check the workspace and desktop locks, notices and model revisions without starting a model. For desktop package files, install the runtime dependencies as well. Run `npm test -- apps/web/test/media-sources.test.mts` to verify the [media inventory](media-sources.md) and file hashes.

1. In a clean checkout run `npm ci` followed by `npm run build`. The web prebuild prepares the timeline and its notices. The build runs `node scripts/check-distribution.mjs`. It checks the production lock entries, rejects native Node files and Sharp imports in the site, and looks for the writing and transcription workers and their notices.
2. From the same checkout with the locked dependencies installed, pass the directory containing `index.html`, `third-party-notices.txt` and `timeline/notices.txt` to `node scripts/check-distribution.mjs path/to/site`. It compares the timeline credits with the full text generated from installed packages.
3. In a separate scratch checkout run `npm ci --omit=dev --ignore-scripts` and `npm ls --all --omit=dev`. This checks the production-only install. Keep the full toolchain in the development checkout.

On 29 December 2026 an offline production-only installation in an isolated folder on Apple Silicon resolved 54 package versions, including six local workspaces. There were no Sharp, libvips or Node ONNX entries. That measurement predates the separate timeline build. User media, additional models and software installed independently of the studio need their own review.

The 29 December browser builds before and after moving the compiler dependency emitted byte-identical worker files. These SHA-256 hashes identify that build only. Source changes can legitimately change both hashes.

| Worker | SHA-256 |
| --- | --- |
| Local writing | `c8b24fcfa8c7112b41a1bf8475caadc20e9dee245100c900f0580b484fde9d27` |
| Transcription | `ffa293250147d302ae7556efa047784446956e4318f049eb79e8de663b141a7e` |

After a build, run `node --test scripts/distribution.test.mjs` to verify the built files and check that the scan catches missing notices, missing workers, native modules and Node-only imports.

## Sample images

Seven local generations supply eight files. The five [showcase images](../apps/web/public/showcase) and three [starter portraits](../apps/web/public/presenters) shipped with this version were generated locally in OpenHeyGen on 29 December 2026. The model was [Z-Image Turbo](https://huggingface.co/Comfy-Org/Z-Image-Turbo) from the [Tongyi-MAI team](https://huggingface.co/Tongyi-MAI/Z-Image-Turbo), run through ComfyUI. The model carries the Apache-2.0 licence. Each request used a text prompt without an input image. Chrome exported each PNG to JPEG at quality 0.94 and retained its original dimensions. Mina uses an exact copy of the office scene. Ellis and Jo have separate square portraits. The avatar picker displays a circular crop.

The [generation records](local-runs/sample-images.json) include the prompts, elapsed times and SHA-256 hashes for each source PNG and distributed JPEG. The sample scenes use these images as backgrounds, thumbnails and presentation stills. The people are fictional and the objects are illustrative. The lens, for example, has an unusual body shape. These are examples of generated artwork. They should not be used to identify a person or as product specifications.

Earlier versions contained different sample media whose origins we could not confirm. Replacing the files in this build has no effect on earlier downloads, saved projects or existing exports. Each user's uploads and any additional model downloads still need their own permission and licence review.

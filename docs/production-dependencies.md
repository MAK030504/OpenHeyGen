# Browser distribution checks

OpenHeyGen builds the site before publishing it. A developer needs a normal `npm ci` with the development tools. The released browser app uses static files. The desktop ZIP uses those files with its own separately installed runner dependencies.

The writing and transcription workers import the pinned [Transformers.js](https://github.com/huggingface/transformers.js) package during the build. Its browser entry uses [ONNX Runtime Web](https://github.com/microsoft/onnxruntime). We keep the compiler inputs in development dependencies because the same npm package also installs Node image processing through Sharp. Sharp is Apache-2.0. Its optional native [libvips](https://github.com/libvips/libvips) library uses LGPL. A developer's full npm installation can still contain it. The production-only dependency tree and the published website exclude Sharp, libvips and ONNX Runtime for Node.

The browser still ships Transformers code, so the [attribution list](../apps/web/public/third-party-notices.txt) includes its Apache-2.0 terms and the ONNX Runtime MIT notice. [DiceBear](https://github.com/dicebear/dicebear) marks Avataaars as having separate terms for code and artwork. Its packaged licence identifies MIT for code and permits personal and commercial use of Pablo Stanley’s artwork. Both notices are retained.

The MP4 and WebM writers use [mp4-muxer](https://github.com/Vanilagy/mp4-muxer) and [webm-muxer](https://github.com/Vanilagy/webm-muxer) under MIT. The reader uses [MP4Box.js](https://github.com/gpac/mp4box.js) under BSD-3-Clause. Mediabunny is absent from both locks.

The lockfile covers the browser, command line and server workspaces. The MPL-2.0 entries belong to Lightning CSS, a build tool. Blue Oak applies to lru-cache and dependencies of the Node spreadsheet readers and writers. The browser spreadsheet entries use fflate. The audit follows workspace dependencies separately and excludes the Node entry points for archiver-node and unzipper-esm from the browser list. The build checks the resolved modules in each application and worker chunk for a corresponding browser notice. The static scan also checks imports, platform binaries and both npm lockfiles.

The desktop archive retains dependency licences in the installed packages and [supplementary upstream copies](../runtime/licenses/README.md) for four packages. Its launcher calls a separate ComfyUI installation. Node's own distribution licence travels with the binary.

## Downloaded models

Browser workers request weights separately. [Mini Pixel Art](https://huggingface.co/AnticPan/mini-pixel-art) uses MIT, with the [dataset notice](../scripts/licenses/mini-pixel-art.txt) preserved. [U²-Net](https://huggingface.co/nfa04/u2netp-onnx), [SmolLM2](https://huggingface.co/HuggingFaceTB/SmolLM2-360M-Instruct) and [Kokoro](https://huggingface.co/onnx-community/Kokoro-82M-v1.0-ONNX) list Apache-2.0. The [Whisper ONNX conversion](https://huggingface.co/onnx-community/whisper-tiny) points to its [original weights](https://huggingface.co/openai/whisper-tiny), listed as Apache-2.0. The browser credits additionally retain the [upstream MIT notice](../scripts/licenses/whisper.txt).

The local installer offers [Z-Image Turbo](https://huggingface.co/Comfy-Org/Z-Image-Turbo) and the [Wan packs](../runtime/workflows/VIDEO.md) under Apache-2.0. [SDXL](https://huggingface.co/stabilityai/stable-diffusion-xl-base-1.0) and [SD 1.5](https://huggingface.co/stable-diffusion-v1-5/stable-diffusion-v1-5) require a manual selection and review of their Open RAIL restrictions. The [optional notebook](../runtime/Studio-Colab.ipynb) opens on Z-Image, identifies SDXL separately and also offers [Real-ESRGAN](https://huggingface.co/Comfy-Org/Real-ESRGAN_repackaged) under BSD-3-Clause, [Wan 2.2](https://huggingface.co/Wan-AI/Wan2.2-TI2V-5B) and [FLUX.1 schnell](https://huggingface.co/black-forest-labs/FLUX.1-schnell) under Apache-2.0.

The credits include both locked ONNX Runtime Common versions. The [Microsoft consolidated notices](https://github.com/microsoft/onnxruntime/blob/8d85527a010e294a26b274749f74294b2a32cec5/ThirdPartyNotices.txt) also describe libraries available in optional builds. Their inclusion in the notice does not imply that every listed component ships in the website. The build compares the [original notice](../scripts/licenses/onnxruntime-third-party.txt) with its SHA-256 digest and checks the exact text and source URL in the shipped credits. Review this file again whenever the ONNX Runtime Web revision changes.

## Repeat the checks

Run `npm run check:licenses` after installing dependencies to check both locks, notices and model revisions without starting a model. For desktop package files, install the runtime dependencies as well. Run `npm test -- apps/web/test/media-sources.test.mts` to verify the [media inventory](media-sources.md) and file hashes.

1. In a clean checkout run `npm ci` followed by `npm run build`. The build runs `node scripts/check-distribution.mjs`. It checks the production lock entries, rejects native Node files and Sharp imports in the site, and looks for the writing and transcription workers and their notices.
2. For a staged site, pass the directory containing `index.html` and `third-party-notices.txt` to `node scripts/check-distribution.mjs path/to/site`.
3. In a separate scratch checkout run `npm ci --omit=dev --ignore-scripts` and `npm ls --all --omit=dev`. This checks the production-only install. Keep the full toolchain in the development checkout.

On 29 December 2026 an offline production-only installation in an isolated folder on Apple Silicon resolved 54 package versions, including six local workspaces. There were no Sharp, libvips or Node ONNX entries. The browser distribution check covers npm inputs and emitted files. Separate review is still needed for optional models, user media and other software installed alongside the studio.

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

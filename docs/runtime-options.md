# OpenHeyGen execution options

28 December 2026 · [Product plan](reuse-research.md) · [Screen map](screen-map.md) · [GitHub sources](reuse-sources.md)

**Ship the useful browser experience on GitHub Pages.** Keep projects usable without a GPU or account. When a step needs compute, show the supported engines for that step, the files that would leave the machine, and any cost before starting it. The four choices here are browser, local models, Colab and provider keys. A person may mix them within a project.

**OpenHeyGen.** Keep the existing browser studio, script, storyboard, static presenter, local media, captions, preview and supported browser exports on Pages. Reuse [the local runner](../apps/runner/README.md) for speech, avatar processing, heavy export and restricted network calls. Existing browser adapters include fal and ImagineArt. Replicate needs integration. Reserve managed Colab for permitted tasks such as non-identity illustrations and restoration. Keep identity animation and voice cloning off that path. Test a consented portrait and narration locally, then verify the caption file and exported duration.

## What the connection screen needs

| Mode | First screen and action | Success, interruption and recovery |
|---|---|---|
| Browser only | Open an example or a file. Test storage, codecs, WebGPU and memory before showing accelerated tools. | Keep a local editable copy, allow file download. When storage is full, offer export before cleanup. Opening the page never starts paid work. |
| My computer | Pick a loopback runner. Confirm pairing locally. Discover the ComfyUI version, devices, model filenames and nodes. Show missing files and terms before download. | Run a tiny supported example, then show progress, stop and result. Preserve job ID across reload. If the browser blocks local access, serve the same UI from the runner. |
| Google GPU | Open an interactive notebook with an exported job and only its necessary inputs. Show actual accelerator, free VRAM, disk, selected model, license and expected transfer first. | Run in the notebook and import its output. Paid pairing is experimental. On disconnect preserve the project, never start a paid replacement automatically. |
| My API key | Choose fal, Replicate or ImagineArt, enter credentials locally and check account access without generation. Display capabilities of the exact endpoint, estimated cost if known, and data destination. | Retain the vendor request ID. Resume polling after reconnect. Copy output before expiry. Where cancellation is unavailable, say that stopping polling may still incur charges. |

[GitHub Pages](https://docs.github.com/en/pages/getting-started-with-github-pages/what-is-github-pages) serves static files. Use a project-relative base URL, reload-safe navigation and an exportable project bundle. Never put keys, weights, private uploads or a shared inference proxy in the published site. Browser storage uses origins, and sibling project sites on the same host can share one. Namespace databases per product and keep secrets in a paired local process. Validate the allowed origin plus a session-specific capability. A path alone does not isolate tenants. Test denial of local network permission and the local fallback.

[Pages limits](https://docs.github.com/en/pages/getting-started-with-github-pages/github-pages-limits) include a 1 GB published site and 100 GB/month soft bandwidth cap. Use Pages for the open project and client, keep any commercial SaaS deployment elsewhere. Shared accounts, inbound webhooks, unattended jobs, durable collaboration and public publishing require a reachable service. The user can operate that service themselves. When offline, exchange project files and poll outbound jobs on reconnect.

## Local models and memory

[Fuobe self-hosting](https://github.com/workingprototype/Fuobe/blob/main/docs/SELF-HOSTING.md) suggests 24 GB for broad coverage. Its [manifest](https://github.com/workingprototype/Fuobe/blob/bad7364c8a70495e61ce4323b824b45e78428db1/workflows/comfyui/manifest.json) lists 284 graphs, 252 flagged validated, of which 153 declare no custom nodes. Validation concerns node definitions. It does not prove execution, quality, rights, or memory fit. The manifest references ComfyUI 0.42.0. Recheck every graph against the actual server. The [ComfyUI API](https://docs.comfy.org/development/comfyui-server/comms_routes) provides node discovery, queue submission, progress and history. Keep raw ComfyUI private. Validate graph inputs and permit only reviewed nodes.

| Available device | First trials | Limits and alternate route |
|---|---|---|
| CPU or integrated GPU | [whisper.cpp](https://github.com/ggml-org/whisper.cpp#memory-usage) tiny/base for transcription, conventional editing, preview and file export | Upstream lists roughly 273/388 MB for those inference models. Add app and media memory. No promise of realtime diffusion. |
| Apple Silicon | [ComfyUI on macOS](https://docs.comfy.org/installation/system_requirements), [Kokoro](https://github.com/hexgrad/kokoro), whisper.cpp Metal, [SketchLive MPS](https://github.com/DylanMartinLSC/sketchlive-krea-alternative) | 8 GB unified memory first try audio and browser work. At 16 GB try one small 512px preview. At 24–32 GB test SDXL singly. These are test tiers. Memory is shared with macOS, and CUDA-specific nodes may fail at any size. Intel Macs should start with CPU or remote inference. |
| 4–6 GB CUDA | Tiled Real-ESRGAN, background cutout, interpolation. [TripoSR](https://github.com/VAST-AI-Research/TripoSR) reports about 6 GB at defaults. | Reduce tiles and use batch 1. A nominal 6 GB device may lack sufficient free memory. |
| 8 GB CUDA | SDXL graph with offload, local TTS, short clips assembled from stills | Avoid assuming [Wan 2.1 T2V 1.3B](https://github.com/Wan-Video/Wan2.1) fits. Upstream reports 8.19 GB. |
| 12–16 GB CUDA, including Colab T4 16 GB when assigned | SDXL, Z-Image Turbo, small Wan 2.1. Try the Fuobe Wan 2.2 5B offload graph separately. | T4 requires compatible precision and kernels. Skip BF16-only or newer GPU paths. Check host RAM and free disk for offloading. |
| 24 GB CUDA, including L4 | [Wan 2.2 TI2V 5B](https://github.com/Wan-Video/Wan2.2) with offload, dtype conversion and CPU text encoder. Trial Qwen Image and optimized video graphs. | Treat 14B estimates as graph-specific. Several upstream 14B commands require 80 GB. A nominal 24 GB card does not cover every workflow. |
| A100 40 GB | Try 32 GB graph variants, larger image edits and single video jobs | 40 GB does not clear the 80 GB upstream requirement. Start with reduced frame count and log peak allocation. |
| A100 80 GB or H100 80 GB | Evaluate larger Wan 14B reference runs on allowed inputs, one process at a time | Check exact model, runtime, precision and free memory. An 80 GB label provides no spare capacity for a second model. |
| G4 RTX PRO 6000 96 GB | Test the same large workflows, then resolution or batch increases | Verify Blackwell support in the selected PyTorch and custom kernels first. |

These are capacity estimates and a test order. This study did not benchmark GPUs, Macs, Colab or paid jobs. [Google’s CLI](https://github.com/googlecolab/google-colab-cli), [release notes](https://colab.research.google.com/notebooks/relnotes.ipynb) and [GPU specifications](https://docs.cloud.google.com/docs/compute-area/gpus) identify device families. Availability depends on the account and runtime. Record device, actual free memory, OS, runner and graph commit, weight hash, dtype, offload, dimensions, frames, cold start, warm time, peak system/GPU memory, result quality and failure. Require a repeat run and stop/reconnect test before labeling a combination supported.

## Google plans and the private link

[Colab signup](https://colab.research.google.com/signup) and [Google’s FAQ](https://research.google.com/colaboratory/faq.html) describe variable access. The public signup page’s [pricing script](https://ssl.gstatic.com/colaboratory-static/common/67435152e9df7e728fd4c78fd731e654/signup_binary.js) listed the following compute units (CU) at review time. Recheck the regional checkout and active balance. CU expire after 90 days under the listed Colab offers.

| Plan | Allocation | Scheduling implication |
|---|---|---|
| Free or exhausted balance | Variable free quota, no fixed GPU-hour grant | Interactive notebook only for this design. T4 may be available. A session may end early and generally has a 12-hour ceiling. |
| Pay As You Go | 100 or 500 CU per purchase | No subscription needed. Paid access lasts while eligible units remain. |
| Colab Pro | 100 CU per month | Priority access subject to capacity. No fixed card or hours. |
| Colab Pro+ | 600 CU per month in the reviewed signup page, including Pro's 100 | Up to 24 hours of continuous execution with sufficient balance. |
| Eligible Google AI bundles | Regional monthly grants. [One regional offer](https://one.google.com/intl/en_bg/about/google-ai-plans/) shows 200 and 2,000 CU across tiers. | Check the exact account under Settings → Subscription. Free trials, storage-only subscriptions and some regions are excluded. Do not equate generic AI credits with Colab units. |

Estimate hours as **available CU ÷ the runtime’s displayed CU/hour**. At an illustrative 5 CU/hour, 100 CU buys about 20 aggregate hours across sessions. This is arithmetic, not a quoted GPU rate. No plan guarantees a GPU model or uninterrupted time.

**Do not ship a public tunnel as the Colab default.** [Managed-runtime restrictions](https://research.google.com/colaboratory/faq.html#disallowed-activities) prohibit remote proxies, creating deepfakes and unrelated hosting across plans. Free sessions also restrict use primarily through another web UI, remote control and distributed workers. Paying with a positive balance removes specific free-tier restrictions only. Exclude identity replacement, impersonation and any possible deepfake workflow from the managed notebook. Hardware fit never overrides this filter.

1. **Portable path.** Reuse the OpenHiggsfield notebook design (`OpenHiggsfield/docs/run-on-google-colab.md`) where available in the workspace. Start with the notebook’s SDXL, Real-ESRGAN, Wan 5B, Z-Image Turbo and FLUX schnell choices subject to their own terms. Export parameters and required media only. Let the user run cells, download the result, then reattach by job ID. Delete the runtime when finished.
2. **Paid experiment.** The OpenHiggsfield checkout has an experimental notebook frame and a short-lived pairing code scoped to a local studio tab. It needs real account, origin, expiration, balance-loss and disconnect tests. Google’s [Colab tools](https://github.com/googlecolab/colabtools) and [CLI](https://github.com/googlecolab/google-colab-cli) are candidates for interactive or bounded work. Their existence does not approve a persistent service. Keep notebook-only mode available.
3. **Paste a private URL.** For predictable remote access, point the local runner at a user-controlled authenticated GPU host, for example a [Google Compute Engine GPU VM](https://cloud.google.com/compute/docs/gpus). Use TLS, one-use pairing, narrowly scoped permissions, explicit disconnect and an idle shutdown budget. Keep credentials out of URLs and logs. VM billing is separate from Colab.

## Provider paths

Use the existing **OpenHiggsfield** files under `src/server/providers/` as donors. Check their imports for storage, catalog and key management before moving code. In a sibling checkout, inspect commit `1ab3d09d`. A provider's catalog is optional. Maintain a fully local path for each capability advertised as open and mark hosted-only features explicitly.

| Adapter | Reuse | Verify before release |
|---|---|---|
| [fal](https://fal.ai/docs/documentation/model-apis/inference/client-setup) | `fal.ts` and [fal-js](https://github.com/fal-ai/fal-js) for queue and result handling | Bind key to the local process, forward only permitted calls. Exercise wrong key, invalid input, timeout, cancellation and expired media. |
| [Replicate](https://replicate.com/docs/reference/http) | `replicate.ts` for prediction IDs, file handling, status and retries | Use local outbound calls. Check endpoint version, input mapping, polling, throttling and timely result download. |
| [ImagineArt](https://docs.imagine.art/api/introduction) | `imagineart.ts` and `src/lib/catalog/imagineart.ts` for model selection and job translation | Validate upload permission separately from generation. Check duration, resolution and actual endpoint availability. Use the workspace CLI or MCP for optional automation. |

Avoid silent fallback between engines. A local failure must never upload a private file or spend credits without a new decision. A provider key does not buy rights to redistribute its model.

## Local workflow shortlist

Each link goes to a pinned API graph in Fuobe. The GB column is the manifest's estimate, not a measured requirement. A zero means the manifest lists no VRAM requirement. Confirm CPU support independently. The last column gives the upstream validation flag and number of declared node packages. Review every checkpoint, nested graph, input binding and third-party node separately. These are local candidates only.

| Graph | Role | GB | Validated / node packages |
|---|---|---:|---|
| [video-bg-remove-birefnet](https://github.com/workingprototype/Fuobe/blob/bad7364c8a70495e61ce4323b824b45e78428db1/workflows/comfyui/video-bg-remove-birefnet.json) | bg-remove-video | 4 | Yes / 0 |
| [video-bg-remove-sam3](https://github.com/workingprototype/Fuobe/blob/bad7364c8a70495e61ce4323b824b45e78428db1/workflows/comfyui/video-bg-remove-sam3.json) | bg-remove-video | 6 | Yes / 0 |
| [video-matte-vrmbg3](https://github.com/workingprototype/Fuobe/blob/bad7364c8a70495e61ce4323b824b45e78428db1/workflows/comfyui/video-matte-vrmbg3.json) | bg-remove-video | 6 | No / 2 |
| [video-key-corridorkey](https://github.com/workingprototype/Fuobe/blob/bad7364c8a70495e61ce4323b824b45e78428db1/workflows/comfyui/video-key-corridorkey.json) | bg-remove-video | 6 | No / 2 |
| [captions-burnin](https://github.com/workingprototype/Fuobe/blob/bad7364c8a70495e61ce4323b824b45e78428db1/workflows/comfyui/captions-burnin.json) | captions | 0 | Yes / 0 |
| [captions-whisper-burnin](https://github.com/workingprototype/Fuobe/blob/bad7364c8a70495e61ce4323b824b45e78428db1/workflows/comfyui/captions-whisper-burnin.json) | captions | 6 | Yes / 2 |
| [video-composite-mask](https://github.com/workingprototype/Fuobe/blob/bad7364c8a70495e61ce4323b824b45e78428db1/workflows/comfyui/video-composite-mask.json) | composite | 0 | Yes / 0 |
| [tts-dialogue-chatterbox](https://github.com/workingprototype/Fuobe/blob/bad7364c8a70495e61ce4323b824b45e78428db1/workflows/comfyui/tts-dialogue-chatterbox.json) | dialogue | 6 | Yes / 1 |
| [voice-clean-reuse](https://github.com/workingprototype/Fuobe/blob/bad7364c8a70495e61ce4323b824b45e78428db1/workflows/comfyui/voice-clean-reuse.json) | enhance-voice | 0 | Yes / 1 |
| [voice-clean-bed-reuse](https://github.com/workingprototype/Fuobe/blob/bad7364c8a70495e61ce4323b824b45e78428db1/workflows/comfyui/voice-clean-bed-reuse.json) | enhance-voice | 0 | Yes / 2 |
| [video-export-pro](https://github.com/workingprototype/Fuobe/blob/bad7364c8a70495e61ce4323b824b45e78428db1/workflows/comfyui/video-export-pro.json) | export-video | 0 | Yes / 1 |
| [video-export-exr](https://github.com/workingprototype/Fuobe/blob/bad7364c8a70495e61ce4323b824b45e78428db1/workflows/comfyui/video-export-exr.json) | export-video | 0 | Yes / 0 |
| [video-export-pro-chunked](https://github.com/workingprototype/Fuobe/blob/bad7364c8a70495e61ce4323b824b45e78428db1/workflows/comfyui/video-export-pro-chunked.json) | export-video | 0 | Yes / 1 |
| [infinitetalk-wanwrapper](https://github.com/workingprototype/Fuobe/blob/bad7364c8a70495e61ce4323b824b45e78428db1/workflows/comfyui/infinitetalk-wanwrapper.json) | lipsync | 16 | Yes / 3 |
| [lipsync-latentsync16](https://github.com/workingprototype/Fuobe/blob/bad7364c8a70495e61ce4323b824b45e78428db1/workflows/comfyui/lipsync-latentsync16.json) | lipsync | 20 | Yes / 2 |
| [wan22-s2v-14b](https://github.com/workingprototype/Fuobe/blob/bad7364c8a70495e61ce4323b824b45e78428db1/workflows/comfyui/wan22-s2v-14b.json) | lipsync | 24 | Yes / 0 |
| [infinitetalk-native](https://github.com/workingprototype/Fuobe/blob/bad7364c8a70495e61ce4323b824b45e78428db1/workflows/comfyui/infinitetalk-native.json) | lipsync | 24 | Yes / 0 |
| [lipsync-v2v-infinitetalk](https://github.com/workingprototype/Fuobe/blob/bad7364c8a70495e61ce4323b824b45e78428db1/workflows/comfyui/lipsync-v2v-infinitetalk.json) | lipsync | 24 | Yes / 3 |
| [video-mux-audio](https://github.com/workingprototype/Fuobe/blob/bad7364c8a70495e61ce4323b824b45e78428db1/workflows/comfyui/video-mux-audio.json) | mux | 0 | Yes / 0 |
| [video-mux-audio-replace](https://github.com/workingprototype/Fuobe/blob/bad7364c8a70495e61ce4323b824b45e78428db1/workflows/comfyui/video-mux-audio-replace.json) | mux | 0 | Yes / 0 |
| [video-person-remove-h3-mask](https://github.com/workingprototype/Fuobe/blob/bad7364c8a70495e61ce4323b824b45e78428db1/workflows/comfyui/video-person-remove-h3-mask.json) | person-mask | 6 | Yes / 0 |
| [video-mask-h3-relay](https://github.com/workingprototype/Fuobe/blob/bad7364c8a70495e61ce4323b824b45e78428db1/workflows/comfyui/video-mask-h3-relay.json) | person-mask | 6 | Yes / 1 |
| [separate-soundtrack-dbs](https://github.com/workingprototype/Fuobe/blob/bad7364c8a70495e61ce4323b824b45e78428db1/workflows/comfyui/separate-soundtrack-dbs.json) | separate-audio | 0 | Yes / 1 |
| [soundtrack-remix-dbs](https://github.com/workingprototype/Fuobe/blob/bad7364c8a70495e61ce4323b824b45e78428db1/workflows/comfyui/soundtrack-remix-dbs.json) | separate-audio | 0 | Yes / 1 |
| [dub-prepare-separate-transcribe](https://github.com/workingprototype/Fuobe/blob/bad7364c8a70495e61ce4323b824b45e78428db1/workflows/comfyui/dub-prepare-separate-transcribe.json) | separate-audio | 8 | Yes / 2 |
| [dub-prepare-dbs-transcribe](https://github.com/workingprototype/Fuobe/blob/bad7364c8a70495e61ce4323b824b45e78428db1/workflows/comfyui/dub-prepare-dbs-transcribe.json) | separate-audio | 8 | Yes / 2 |
| [speech-edit-auk](https://github.com/workingprototype/Fuobe/blob/bad7364c8a70495e61ce4323b824b45e78428db1/workflows/comfyui/speech-edit-auk.json) | speech-edit | 24 | No / 1 |
| [kenburns-still](https://github.com/workingprototype/Fuobe/blob/bad7364c8a70495e61ce4323b824b45e78428db1/workflows/comfyui/kenburns-still.json) | still-motion | 0 | Yes / 0 |
| [still-to-clip](https://github.com/workingprototype/Fuobe/blob/bad7364c8a70495e61ce4323b824b45e78428db1/workflows/comfyui/still-to-clip.json) | still-motion | 0 | Yes / 0 |
| [captions-qwen3-asr](https://github.com/workingprototype/Fuobe/blob/bad7364c8a70495e61ce4323b824b45e78428db1/workflows/comfyui/captions-qwen3-asr.json) | transcribe | 4 | Yes / 1 |
| [translate-qwen35-textgen](https://github.com/workingprototype/Fuobe/blob/bad7364c8a70495e61ce4323b824b45e78428db1/workflows/comfyui/translate-qwen35-textgen.json) | translate | 10 | Yes / 0 |
| [speech-translate-gemma4](https://github.com/workingprototype/Fuobe/blob/bad7364c8a70495e61ce4323b824b45e78428db1/workflows/comfyui/speech-translate-gemma4.json) | translate | 12 | Yes / 0 |
| [video-trim](https://github.com/workingprototype/Fuobe/blob/bad7364c8a70495e61ce4323b824b45e78428db1/workflows/comfyui/video-trim.json) | trim | 0 | Yes / 0 |
| [video-segment-resample](https://github.com/workingprototype/Fuobe/blob/bad7364c8a70495e61ce4323b824b45e78428db1/workflows/comfyui/video-segment-resample.json) | trim | 0 | Yes / 1 |
| [video-fit-clip](https://github.com/workingprototype/Fuobe/blob/bad7364c8a70495e61ce4323b824b45e78428db1/workflows/comfyui/video-fit-clip.json) | trim | 0 | Yes / 1 |
| [tts-chatterbox-multilingual](https://github.com/workingprototype/Fuobe/blob/bad7364c8a70495e61ce4323b824b45e78428db1/workflows/comfyui/tts-chatterbox-multilingual.json) | tts | 6 | Yes / 1 |
| [tts-indextts2](https://github.com/workingprototype/Fuobe/blob/bad7364c8a70495e61ce4323b824b45e78428db1/workflows/comfyui/tts-indextts2.json) | tts | 8 | Yes / 1 |
| [tts-qwen3-clone](https://github.com/workingprototype/Fuobe/blob/bad7364c8a70495e61ce4323b824b45e78428db1/workflows/comfyui/tts-qwen3-clone.json) | tts | 8 | No / 1 |
| [tts-voxcpm2-clone](https://github.com/workingprototype/Fuobe/blob/bad7364c8a70495e61ce4323b824b45e78428db1/workflows/comfyui/tts-voxcpm2-clone.json) | tts | 8 | No / 1 |
| [speech-tts-auk](https://github.com/workingprototype/Fuobe/blob/bad7364c8a70495e61ce4323b824b45e78428db1/workflows/comfyui/speech-tts-auk.json) | tts | 24 | No / 1 |
| [video-from-picture-solar](https://github.com/workingprototype/Fuobe/blob/bad7364c8a70495e61ce4323b824b45e78428db1/workflows/comfyui/video-from-picture-solar.json) | video-from-picture | 24 | Yes / 7 |
| [video-from-picture-h3](https://github.com/workingprototype/Fuobe/blob/bad7364c8a70495e61ce4323b824b45e78428db1/workflows/comfyui/video-from-picture-h3.json) | video-from-picture | 24 | Yes / 6 |
| [voice-change-chatterbox](https://github.com/workingprototype/Fuobe/blob/bad7364c8a70495e61ce4323b824b45e78428db1/workflows/comfyui/voice-change-chatterbox.json) | voice-change | 3 | Yes / 1 |
| [tts-qwen3-design](https://github.com/workingprototype/Fuobe/blob/bad7364c8a70495e61ce4323b824b45e78428db1/workflows/comfyui/tts-qwen3-design.json) | voice-design | 8 | No / 1 |
| [tts-voxcpm2](https://github.com/workingprototype/Fuobe/blob/bad7364c8a70495e61ce4323b824b45e78428db1/workflows/comfyui/tts-voxcpm2.json) | voice-design | 8 | No / 1 |

# Creative Studio

Open **Apps → Creative Studio**. The browser stores imported media and completed files in the current origin. A downloaded copy survives removal of browser storage. [Desktop and mobile screens](local-screen-check.md) show the public home, studio and app routes.

| Tab | Source and controls | Limits |
|---|---|---|
| [Local video](screens/video-setup.jpg) | The default is Wan 2.1 VACE 1.3B with a local launcher and a separate ComfyUI installation. Choose 3, 4 or 5 seconds, a shape and optionally one PNG, JPEG or WebP reference up to 4 MiB. The scene may differ from your reference. | Silent MP4. The readiness check used the local runtime. Tests simulated generation and verified handoff with an existing video. A model run is still pending. |
| [Paid video](screens/preview/creative-video-1440.jpg) | Choose [Wan A14B text to video](https://fal.ai/models/fal-ai/wan/v2.2-a14b/text-to-video/api) or [Wan 5B first frame](https://fal.ai/models/fal-ai/wan/v2.2-5b/image-to-video/api). Upload a picture, choose an authorized avatar or reuse a saved image. Set aspect ratio, resolution and approximate duration. | Charges apply. A reference requires permission. Clips are silent. The choices request 49, 81, 129 or 161 frames at 16 fps. Outputs are fetched into Media if the provider permits browser downloads. Otherwise save the provider file directly. |
| [Image](screens/preview/creative-image-1440.jpg) | Use **Pixel art** for local sprites. For full detail pick a source under **AI Sources → Image creation**. ComfyUI runs your installed checkpoint. fal, Replicate and ImagineArt accept your own keys. Send saved images to a Studio scene. | Full detail needs weights and a running engine. Check the model license before installation. |
| [Voice](screens/preview/creative-voice-1440.jpg) | Import a script or use the configured writing stage. Listen to up to three voices from the selected source at different speeds. Select a delivery speed, adjust volume, normalize peak levels and save defaults. Download the WAV or find it in Media. | Previews can be billable. Measured and brisk delivery change pace. Video-adaptive duration reads the length locally and resamples the speech, which also changes pitch. |
| [Music](screens/preview/creative-music-1440.jpg) | Follow three steps or use the Pro controls. Choose instruments, energy, length and optional tempo. Supply your own original lyrics for vocals. Confirm before sending the track description to your local [ACE-Step API](https://github.com/ACE-Music/ACE-Step-1.5/blob/main/docs/en/API.md). | Requires a separately installed ACE-Step instance and suitable weights. Stopping the wait leaves the local job running. Results are stored as MP3. The local API contract was tested with fixtures. |

## Keep a draft and return to saved results

Select the arrow beside the current image model to see **Mini Pixel Art**, installed local models and any connected provider accounts. Each row explains the cost or the hardware it uses. **Set up more image models** opens the full picker. Paid image prompts require confirmation before submission.

The current browser tab keeps the four main text fields through a reload. **Clear text** affects the active field. Picture shape, quality and variation, explicit pixel mode, local clip length, shape and variation also survive a reload. Uploaded references and permission checks must be entered again. A draft never resumes a running job or chooses a paid video model on reload. With session storage blocked, drafts last only while the page stays open.

**Recent results** shows up to eight recent files for the current tool. Expand one to preview or download it. For a picture or clip, choose **Open in a new Studio project** to start editing a copy. Removing a file from Media also removes it here. Older files created before this history feature are still in Media. Score files have their own list on the Music tab.

## Pairing

Use the [desktop launcher](../README.md#pick-an-image-model) to connect this computer. The studio-2026.12.29 package predates the provider shortcut and automatic Z-Image setup. If the shortcut is missing, [use the current source build](../README.md#run-the-latest-launcher-from-source) or a newer package that lists those additions. For a provider account open **Start with provider** where available, choose an account with the arrow keys and paste the key in the masked launcher prompt. The launcher keeps that key for the session. The hosted video tools here require fal. Image generation also supports Replicate and ImagineArt.

<details>
<summary>Advanced setup for a manual runner and optional local scores</summary>

From the repository root install the helper with `npm ci --prefix runtime` and run `node runtime/server.mjs`. A running OpenFal helper can serve the same paths. Set `FAL_KEY` in its terminal for hosted video jobs. For optional local tracks start the ACE-Step API at 127.0.0.1 on port 8001. If it requires a secret, set `ACESTEP_API_KEY` in the runner terminal as well.

Paste the temporary pairing token in **AI Sources → Advanced → Image creation**. Never put provider keys in this field. Restarting the runner invalidates the token. If a paid job is interrupted, check the provider history before retrying. Cancellation may arrive after billing starts.

</details>

## Separate voice runner

The optional [voice and talking-photo runner](../apps/runner/README.md) serves the built app on port 7717. It uses its own access token. On macOS it can list and render installed system voices. For talking photos, install an appropriate plugin or configure a separate source. A local check rendered a short WAV with a system voice and imported a two-page PDF into Studio from the production build. ONNX and PDF module workers load from the same origin.

## Modules and tests

The [tab container](../apps/web/src/pages/creative.tsx) composes independent [cards](../apps/web/src/pages/creative). The [paired browser client](../apps/web/src/lib/media.ts) calls the runner's [media adapter](../runtime/adapters/media.mjs) and [local score adapter](../runtime/adapters/score.mjs). [Runner contracts](runner-modules.md) list versions, methods and update steps. The project uses the [fal JS SDK](https://github.com/fal-ai/fal-js) for queue operations.

Run `npm run check` and `npm test --prefix runtime`. Tests cover pairing, rejected charges, frame settings, queue cancellation and local score response handling with simulated providers. The browser checks did not purchase generations or install third-party weights.

See [Studio and voice tools](studio-tools.md), [browser workflows](browser-workflows.md) and [other implemented modules](implemented-modules.md) for the editor, presentations, branding, transcription, review, sharing and batch limits.

## Local English speech

New browser profiles use **Kokoro English** for voice. Existing profiles can select **AI Sources → Voice → Choose a model → Kokoro English**. In **Creative Studio → Voice**, keep Heart or pick Bella, Michael or Adam. Enter up to 2,000 English characters and choose **Generate**. Review the take, download WAV or reuse the saved Media asset. Controls support cancellation and progress. The browser handles one take at a time.

The Q8 [Kokoro-82M weights](https://huggingface.co/onnx-community/Kokoro-82M-v1.0-ONNX/tree/1939ad2a8e416c0acfeecc08a694d14ef25f2231), one voice and the [English pronunciation list](https://github.com/cmusphinx/cmudict/tree/74790861f652b15e4ac49015a90074ad62a27690) require about 97 MB. The worker verifies sizes and SHA-256 digests. A desktop launcher with local files can serve the Heart voice without a second model copy. Otherwise the browser fetches those pinned assets on demand and caches them when possible. The script stays in the worker. Other voices can require another small file. A missing cached file needs a network connection. Names, acronyms and words with multiple pronunciations may sound incorrect.

The browser worker adapts the Apache-2.0 [OpenHiggsfield speech implementation](https://github.com/imagine-art/OpenHiggsfield/tree/main/browser-studio/packages/on-device/src/voice) and the MIT [massless](https://github.com/ChuckGPTX/massless) file verifier. It uses the existing [ONNX Runtime Web](https://github.com/microsoft/onnxruntime) dependency and same-origin WebAssembly. See [bundled notices](../apps/web/public/third-party-notices.txt). The original PCM signal is mono at 24 kHz. Creative Studio converts it to 44.1 kHz for gain and timing controls.

## Pixel art

**Image → Pixel art** runs [AnticPan mini-pixel-art](https://github.com/AnticPan/mini-pixel-art) with [l-p1 ONNX weights](https://huggingface.co/AnticPan/mini-pixel-art) in a browser worker. The code and weights carry MIT terms. The [upstream notice](../scripts/licenses/mini-pixel-art.txt) describes the synthetic training set and its use policies. The initial model, palette and vocabulary are about 36 MB. They are verified by size and SHA-256 before use. The desktop launcher can serve existing local files. Other installations need network access on first use. The prompt stays in the worker.

Describe a small object in up to 12 English words. Change **Variation** for a different seed. The file is a 16 × 16 PNG, shown larger in the page. [The downloaded sample](local-runs/pixel.png) and [its browser screen](local-runs/pixel.jpg) were recorded on an Apple Silicon Mac. The independent [workflow run](local-runs/workflow.jpg) then tested another generation, a monochrome filter, sharp enlargement, a 512 × 512 [PNG download](local-runs/workflow.png) and reopening the saved results.

Verify the original downloads offline with `node scripts/prove-browser-model.mjs pixel` and `node scripts/prove-browser-model.mjs workflow`. Adding `--record` runs production Chrome against the shared, already installed files. This command refuses hosted requests and requires the local runtime and a production build.

[The sample WAV](local-runs/speech.wav) was generated with the Heart voice in [the production screen](local-runs/speech-screen.jpg) on this Mac. A Chrome run synthesized English, played the result, and downloaded 5.485 seconds of mono speech. The worker synthesizes at 24 kHz. The voice page exports the edited result at the browser audio context rate, 44.1 kHz in this run. Use `node scripts/prove-speech.mjs` to check the recorded file and its digest offline.

## Edit a reference

Choose **Edit a reference** on the Image tab, **Edit this picture** on a generated result or **Edit picture** on an asset in Studio's Media panel. Describe the new picture, set **Change strength** and optionally turn on **Edit only a region**. Drag a rectangle or adjust the four sliders. Compare the original and result with the divider, undo, try another edit, then choose **Save a new picture**. The saved result is a separate PNG. Uploads are cleaned of camera data and reduced to at most 2048 pixels on the long edge before use.

The browser option guides Mini Pixel Art with a 16 × 16 copy of the reference. It mixes the reference with noise according to strength and keeps the surrounding pixels during sampling. The local full-detail option sends a square-padded reference to the selected local image service. Its mask is applied after generation. Both paths replace only the selection in the saved result. The full-detail service receives the entire reference, so avoid sensitive pictures.

[The local edit](local-runs/edit.jpg) used the [original apple](local-runs/pixel.png), a rectangular 8 × 8 selection and 95% change strength. In [the downloaded copy](local-runs/edit.png), 60 selected pixels changed and all 192 pixels outside the selection were identical. `node scripts/prove-edit.mjs` verifies those pixels offline. The browser suite also tests undo, repeat edits, phone controls, Studio handoff and a simulated full-detail service.

## Test the local video workflow

The free video card uses a separate local installation of Wan 2.1 VACE 1.3B. It offers three, four or five seconds of silent video in landscape, square or portrait. One optional reference guides the appearance. It does not guarantee a matching first frame. **Edit as B-roll in Studio** puts the result on an editable layer.

The browser tests simulate a model service to check cancellation, handling invalid files and inserting an existing clip. The real recorder opens the production video card, confirms a supported Apache-2.0 model and sends one three-second text prompt through the app. It checks a 512 × 288 MP4, compares three decoded frames and verifies identical bytes in the model response, download and Studio after reopening. The recorder never installs models.

```sh
npm run build
node scripts/prove-video.mjs --inspect
```

Use `node scripts/prove-video.mjs --record` only with the verified model installed and no other generation running. Run `node scripts/prove-video.mjs` to check existing local evidence without running a model. A composed postcard and the browser tests alone do not establish a successful video-model run.

## Draft and history checks

The [public Creative Studio guide](https://help.heygen.com/en/articles/17680953-how-to-create-b-roll-with-heygen-creative-studio) shows a signed-in desktop workspace. We reviewed its video composer and image picker side by side with the production build at both widths. OpenHeyGen keeps the tab strip, a right-aligned source control, reference and prompt area, generation options and results below. The image picker now opens in place. It groups available models by how they run. Pricing depends on your own account. OpenHeyGen includes a separate Music tab and a local notebook option. The desktop app also keeps the workspace sidebar. Phones collapse the sidebar and give the picker its own row. No signed-in phone reference was available.

| State | Desktop | Phone |
|---|---|---|
| Restored clip settings | [1440 px](screens/creative-draft-1440.jpg) | [390 px](screens/creative-draft-390.jpg) |
| Available image sources | [1440 px](screens/creative-sources-1440.jpg) | [390 px](screens/creative-sources-390.jpg) |
| Reopened saved picture | [1440 px](screens/creative-recent-1440.jpg) | [390 px](screens/creative-recent-390.jpg) |

Chrome simulated a failed image request and a successful retry using an earlier pixel-art edit as the returned file. It compared the downloaded bytes after reload and opened a new Studio project. The screenshots show test data. They do not show a new full-detail model run. These tests also cover malformed drafts, permission reset, source switching, cost cancellation and removal of inactive controls from the document.

```sh
npm run build
PLAYWRIGHT_CHANNEL=chrome npm run test:browser -- scripts/browser/creative.browser.mjs scripts/browser/edits.browser.mjs scripts/browser/local-video.browser.mjs scripts/browser/pixel.browser.mjs scripts/browser/voice.browser.mjs --workers=1
```

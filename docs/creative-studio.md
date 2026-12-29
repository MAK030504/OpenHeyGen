# Creative Studio

Open **Apps → Creative Studio**. The browser stores imported media and completed files in the current origin. A downloaded copy survives removal of browser storage. [Desktop and mobile screens](screens/README.md) show the public home, studio and app routes.

| Tab | Source and controls | Limits |
|---|---|---|
| [Local video](screens/video-setup.jpg) | The default is Wan 2.1 VACE 1.3B with a local launcher and a separate ComfyUI installation. Choose 3, 4 or 5 seconds, a shape and optionally one PNG, JPEG or WebP reference up to 4 MiB. The scene may differ from your reference. | Requires [local video setup](../runtime/workflows/VIDEO.md). The target format is silent MP4. Generation with the model is unverified. |
| [Paid video](screens/preview/creative-video-1440.jpg) | Choose [Wan A14B text to video](https://fal.ai/models/fal-ai/wan/v2.2-a14b/text-to-video/api) or [Wan 5B first frame](https://fal.ai/models/fal-ai/wan/v2.2-5b/image-to-video/api). Upload a picture, choose an authorized avatar or reuse a saved image. Set aspect ratio, resolution and approximate duration. | Charges apply. A reference requires permission. Clips are silent. The choices request 49, 81, 129 or 161 frames at 16 fps. Outputs are fetched into Media if the provider permits browser downloads. Otherwise save the provider file directly. |
| [Image](screens/preview/creative-image-1440.jpg) | Use **Pixel art** for local sprites. For full detail pick a source under **AI Sources → Image creation**. ComfyUI runs your installed checkpoint. fal, Replicate and ImagineArt accept your own keys. Send saved images to a Studio scene. | Full detail needs weights and a running engine. Check the model license before installation. |
| [Voice](screens/preview/creative-voice-1440.jpg) | Import a script or use the configured writing stage. Listen to up to three voices from the selected source at different speeds. Select a delivery speed, adjust volume, normalize peak levels and save defaults. Download the WAV or find it in Media. | Previews can be billable. Measured and brisk delivery change pace. Video-adaptive duration reads the length locally and resamples the speech, which also changes pitch. |
| [Music](screens/preview/creative-music-1440.jpg) | Follow three steps or use the Pro controls. Choose instruments, energy, length and optional tempo. Supply your own original lyrics for vocals. Confirm before sending the track description to your local [ACE-Step API](https://github.com/ACE-Music/ACE-Step-1.5/blob/main/docs/en/API.md). | Requires a separately installed ACE-Step instance and suitable weights. Stopping the wait leaves the local job running. Results are stored as MP3. Live generation requires your own service and remains unverified. |

## Keep a draft and return to saved results

Select the arrow beside the current image model to see **Mini Pixel Art**, installed local models and any connected provider accounts. Each row explains the cost or the hardware it uses. **Set up more image models** opens the full picker. Paid image prompts require confirmation before submission.

The current browser tab keeps the four main text fields through a reload. **Clear text** affects the active field. Picture shape, quality and variation, explicit pixel mode, local clip length, shape and variation also survive a reload. Uploaded references and permission checks must be entered again. A draft never resumes a running job or chooses a paid video model on reload. With session storage blocked, drafts last only while the page stays open.

**Recent results** shows up to eight recent files for the current tool. Expand one to preview or download it. For a picture or clip, choose **Open in a new Studio project** to start editing a copy. Removing a file from Media also removes it here. Older files created before this history feature are still in Media. Score files have their own list on the Music tab.

## Pairing

Use the [desktop launcher](local-models.md#pick-an-image-model) to connect this computer. For a provider account, open [Start with provider](provider-keys.md#use-your-own-provider-account), choose an account with the arrow keys and paste the key into the masked prompt. The launcher keeps that key for the session. If the shortcut is missing, [run the launcher from source](local-models.md#run-the-latest-launcher-from-source). Hosted video requires fal. Image generation also supports Replicate and ImagineArt.

<details>
<summary>Advanced setup for a manual runner and optional local scores</summary>

From the repository root install the helper with `npm ci --prefix runtime` and run `node runtime/server.mjs`. A running OpenFal helper can serve the same paths. Set `FAL_KEY` in its terminal for hosted video jobs. For optional local tracks start the ACE-Step API at 127.0.0.1 on port 8001. If it requires a secret, set `ACESTEP_API_KEY` in the runner terminal as well.

Paste the temporary pairing token in **AI Sources → Advanced → Image creation**. Never put provider keys in this field. Restarting the runner invalidates the token. If a paid job is interrupted, check the provider history before retrying. Cancellation may arrive after billing starts.

</details>

## Separate voice runner

The optional [voice and talking-photo runner](../apps/runner/README.md) serves the built app on port 7717. It uses its own access token. On macOS it can list and render installed system voices. For talking photos, install an appropriate plugin or configure a separate source.

## Local English speech

New browser profiles use **Kokoro English** for voice. Existing profiles can select **AI Sources → Voice → Choose a model → Kokoro English**. In **Creative Studio → Voice**, keep Heart or pick Bella, Michael or Adam. Enter up to 2,000 English characters and choose **Generate**. Review the take, download WAV or reuse the saved Media asset. Controls support cancellation and progress. The browser handles one take at a time.

The Q8 [Kokoro-82M weights](https://huggingface.co/onnx-community/Kokoro-82M-v1.0-ONNX/tree/1939ad2a8e416c0acfeecc08a694d14ef25f2231), one voice and the [English pronunciation list](https://github.com/cmusphinx/cmudict/tree/74790861f652b15e4ac49015a90074ad62a27690) require about 97 MB. The worker verifies sizes and SHA-256 digests. A desktop launcher with local files can serve the Heart voice without a second model copy. Otherwise the browser fetches those pinned assets on demand and caches them when possible. The script stays in the worker. Other voices can require another small file. A missing cached file needs a network connection. Names, acronyms and words with multiple pronunciations may sound incorrect.

The browser worker adapts the Apache-2.0 [OpenHiggsfield speech implementation](https://github.com/imagine-art/OpenHiggsfield/tree/main/browser-studio/packages/on-device/src/voice) and the MIT [massless](https://github.com/ChuckGPTX/massless) file verifier. It uses the existing [ONNX Runtime Web](https://github.com/microsoft/onnxruntime) dependency and same-origin WebAssembly. See [bundled notices](../apps/web/public/third-party-notices.txt). The original PCM signal is mono at 24 kHz. Creative Studio converts it to 44.1 kHz for gain and timing controls.

Listen to a [Heart voice sample](local-runs/speech.wav) or see the [Voice controls](local-runs/speech-screen.jpg).

## Pixel art

**Image → Pixel art** runs [AnticPan mini-pixel-art](https://github.com/AnticPan/mini-pixel-art) with [l-p1 ONNX weights](https://huggingface.co/AnticPan/mini-pixel-art) in a browser worker. The code and weights carry MIT terms. The [upstream notice](../scripts/licenses/mini-pixel-art.txt) describes the synthetic training set and its use policies. The initial model, palette and vocabulary are about 36 MB. They are verified by size and SHA-256 before use. The desktop launcher can serve existing local files. Other installations need network access on first use. The prompt stays in the worker.

Describe a small object in up to 12 English words. Change **Variation** for a different seed. The file is a 16 × 16 PNG, shown larger in the page. Compare the [sprite](local-runs/pixel.png) with its [preview](local-runs/pixel.jpg). Use the [Pixel sticker workflow](workflows.md) to apply a filter and enlarge it to 512 × 512 pixels.

## Edit a reference

Choose **Edit a reference** on the Image tab, **Edit this picture** on a generated result or **Edit picture** on an asset in Studio's Media panel. Describe the new picture, set **Change strength** and optionally turn on **Edit only a region**. Drag a rectangle or adjust the four sliders. Compare the original and result with the divider, undo, try another edit, then choose **Save a new picture**. The saved result is a separate PNG. Uploads are cleaned of camera data and reduced to at most 2048 pixels on the long edge before use.

The browser option guides Mini Pixel Art with a 16 × 16 copy of the reference. It mixes the reference with noise according to strength and keeps the surrounding pixels during sampling. The local full-detail option sends a square-padded reference to the selected local image service. Its mask is applied after generation. Both paths replace only the selection in the saved result. The full-detail service receives the entire reference, so avoid sensitive pictures.

See how a [rectangular selection](local-runs/edit.jpg) changes the [original apple](local-runs/pixel.png) in the [edited copy](local-runs/edit.png).

## Local video

The free video card uses a separate local installation of Wan 2.1 VACE 1.3B. It offers three, four or five seconds of silent video in landscape, square or portrait. One optional reference guides the appearance. It does not guarantee a matching first frame. **Edit as B-roll in Studio** puts the result on an editable layer.

## Drafts and history

These screens use sample data to show where to find each control.

| State | Desktop | Phone |
|---|---|---|
| Restored clip settings | [1440 px](screens/creative-draft-1440.jpg) | [390 px](screens/creative-draft-390.jpg) |
| Available image sources | [1440 px](screens/creative-sources-1440.jpg) | [390 px](screens/creative-sources-390.jpg) |
| Reopened saved picture | [1440 px](screens/creative-recent-1440.jpg) | [390 px](screens/creative-recent-390.jpg) |

## How the tools connect

The [tab container](../apps/web/src/pages/creative.tsx) composes independent [cards](../apps/web/src/pages/creative). The [paired browser client](../apps/web/src/lib/media.ts) calls the runner's [media adapter](../runtime/adapters/media.mjs) and [local score adapter](../runtime/adapters/score.mjs). [Runner contracts](runner-modules.md) list versions, methods and update steps. The project uses the [fal JS SDK](https://github.com/fal-ai/fal-js) for queue operations.

See [Studio and voice tools](studio-tools.md), [browser workflows](browser-workflows.md) and [other implemented modules](implemented-modules.md) for the editor, presentations, branding, transcription, review, sharing and batch limits.

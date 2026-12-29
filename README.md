<p align="center">
  <a href="https://imagine-art.github.io/OpenHeyGen/">
    <img src="apps/web/public/icon.svg" width="88" height="88" alt="OpenHeyGen studio">
  </a>
</p>

<h1 align="center">OpenHeyGen</h1>

<p align="center">
  <strong>An open-source HeyGen alternative for AI avatar videos.</strong><br>
  Turn a script, a portrait, and a voice recording into a captioned presenter video in your browser.
</p>

<p align="center">
  <a href="https://imagine-art.github.io/OpenHeyGen/"><strong>Open the deployed version</strong></a> ·
  <a href="#quick-start">Run locally</a> ·
  <a href="docs/architecture/stages-and-providers.md">Supported models</a> ·
  <a href="#models-and-rates">Models and rates</a> ·
  <a href="#pick-an-image-model">Image model picker</a> ·
  <a href="apps/runner/README.md">Avatar runner</a> ·
  <a href="docs/todo.md">What is left to build</a>
</p>

[Open the web studio](https://imagine-art.github.io/OpenHeyGen/) for recording, slide editing and video export. For local models, [download OpenHeyGen](https://github.com/imagine-art/OpenHeyGen/releases/latest), unzip it and open the **Start OpenHeyGen** file. The launcher includes Node.js. Full-detail image generation needs a compatible local image service and model.

**Check the download version.** The [studio-2026.12.29 release](https://github.com/imagine-art/OpenHeyGen/releases/tag/studio-2026.12.29) has the [original launcher](https://github.com/imagine-art/OpenHeyGen/blob/8951fb4/runtime/portable.py) and [older model list](https://github.com/imagine-art/OpenHeyGen/blob/8951fb4/runtime/models.mjs). Automatic Z-Image setup and **Start with provider** need a package that lists those additions or [the current source build](#run-the-latest-launcher-from-source). The following feature descriptions cover the current source.

**Try a free model.** Open **Creative Studio → Image → Pixel art**, describe one small object and click **Generate**. The first use may download 36 MB. See the [16 × 16 result](docs/local-runs/pixel.jpg) from this browser. In **Apps → Workflows**, try [Pixel sticker](docs/local-runs/workflow.jpg) to run generation, a color filter and sharp enlargement in sequence. [Save and edit your own workflow](docs/workflows.md).

**Hear a voice and export a clip.** Open [Workflows](https://imagine-art.github.io/OpenHeyGen/#/workflows), choose **Narrated postcard** and select **Run workflow**. The English voice can download about 97 MB on first use. [Listen to a locally generated recording](docs/local-runs/speech.wav) or [watch the sample postcard](docs/local-runs/postcard.mp4). The browser combines narration, artwork and an illustrated presenter. The clip uses no video generation model.

## From a brief to an editable video

[Browse desktop and mobile screens](https://imagine-art.github.io/OpenHeyGen/screen-guide/) or [run a local copy](#quick-start) to try the storyboard editor, portrait permissions and video export.

[![OpenHeyGen homepage with the script composer and example gallery](docs/screens/preview/landing-1440.jpg)](docs/local-screen-check.md)

**Search the screens.** Open [the offline guide](docs/screens/guide.html) from your checkout to compare desktop and phone views. On the packaged site, open `screen-guide/` to jump straight into a screen.

| [Sample project in AI Studio](docs/screens/preview/platform-ai-studio-1440.jpg) | [Storyboard exchange](docs/screens/preview/platform-mcp-1440.jpg) |
| --- | --- |
| ![Sample project with script and scene thumbnails](docs/screens/preview/platform-ai-studio-1440.jpg) | ![Studio for agents with the client picker](docs/screens/preview/platform-mcp-1440.jpg) |
| [Portrait permissions](docs/screens/preview/platform-identity-vault-1440.jpg) | [Browser export tests](docs/screens/preview/platform-research-1440.jpg) |
| ![Local portrait permissions](docs/screens/preview/platform-identity-vault-1440.jpg) | ![Browser video encoding experiment](docs/screens/preview/platform-research-1440.jpg) |

- **Try it without an API key.** Choose **MCP → Load example**, preview three scenes and open them in Studio. To use your own script, paste it on the homepage with blank lines between scenes. Attach a picture, document or reference clip.
- **Edit a featured example.** Choose **Use this example template in Studio** under the homepage carousel. Each of the eight examples includes a local picture, three original narration sections and editable titles. With an empty composer and no script writer, **Plan my video** opens the same storyboard in Scene planner for review.
- **Create slides from notes.** [Summarize your notes](https://imagine-art.github.io/OpenHeyGen/#/slides?write=1) in the browser with [MiniSearch](https://github.com/lucaong/minisearch) (MIT). For a topic alone, choose a script writer. [Review and reorder](docs/creator-workflows.md#review-a-presentation) slides, then edit the headings, text and narration in Studio.
- **Clean up a take.** [Recording cleanup](https://imagine-art.github.io/OpenHeyGen/#/apps/ai-speech-cleanup) finds long pauses, trims retakes and reduces steady noise with [SpeexDSP](https://github.com/xiph/speexdsp) (BSD-3-Clause) and its [WebAssembly wrapper](https://github.com/sapphi-red/speex-preprocess-wasm) (MIT). Review English fillers from timed captions. Save a WAV or export the trimmed video. In Studio, choose **Clean up recording** to edit a copy. [Workflow, module licenses and limits](docs/creator-workflows.md#clean-up-a-take).
- **Make an illustrated presenter talk.** Open [Talking Avatar](https://imagine-art.github.io/OpenHeyGen/#/tool/talking-avatar), choose one of 12 characters and record or upload your voice. Preview the animation, export a video or edit the scene in Studio. This runs in your browser without a model download.
- **Bring a plan from chat.** Copy the prompt from Studio for agents and paste the resulting JSON back. A [standalone MCP server](apps/web/public/openheygen-mcp.mjs) checks storyboards in compatible desktop clients. The user reviews the plan before Studio saves a project.
- **Manage a presenter.** Capture a portrait, save alternate looks and use Portrait permissions to review or withdraw local photo permissions. Existing exports remain unchanged.
- **Finish locally.** Add narration, check captions and export. The [video tools](https://imagine-art.github.io/OpenHeyGen/#/tool) support direct video creation, subtitle editing and captioned exports. Translation drafts keep completed languages when you retry.

[Walk through the workflows](docs/creator-workflows.md) · [Browse desktop and mobile screenshots](docs/local-screen-check.md)

## Models and rates

ImagineArt makes OpenHeyGen. [Compare all models and rates](https://imagine-art.github.io/OpenHeyGen/#/rates) or open **Rates** in your local app. The calculator uses matching resolution, mode and billing unit. Running a supported model on your own computer has no provider fee.

<!-- openheygen-rates -->
Ten lowest ImagineArt rates for one 1K image on 2026-12-29, in US dollars. A dash means no matching public quote was found.

| Model | ImagineArt · Official | Other providers at 1K |
| --- | ---: | --- |
| GPT Image 2.5 Flare | $0.012 | — |
| GPT Image 2.5 Sunburst | $0.012 | — |
| Seedream 5.0 Flash | $0.018 | — |
| Seedream 5.5 | $0.018 | fal $0.03 |
| Grok Imagine 2.0 | $0.021 | — |
| Nano Banana 2.1 | $0.024 | fal $0.0396 |
| GPT Image 2.6 Flare | $0.042 | — |
| GPT Image 2.6 Sunburst | $0.042 | — |
| Nano Banana 3 | $0.045 | — |
| GPT Image 2 | $0.048 | — |
<!-- /openheygen-rates -->

The [public catalogue](https://api.imagine.art/v1/models), [model costs](https://api.imagine.art/v1/cost) and [credit rate](https://api.imagine.art/v1/cost/rate) supply the live quotes. If a refresh fails, the app shows the date of its saved rates. [Provider sources](packages/providers/src/rates.json) accompany the bundled copy.

In **Model studio**, choose a task and a model to create or edit images, enhance photos, generate or upscale videos, or animate a portrait with a recording. Review the price before generating. [Get your API key](https://platform.imagine.art/) and [start the desktop launcher](#use-your-own-provider-account) to use it. Only the local runner handles the ImagineArt key. The hosted editor can display prices without an account.

Inputs and results are saved on this device. Choose **Resume job** to collect an accepted request after an interruption. Cancel stops the local wait. A job already accepted by the provider can still finish and incur a charge. Failed jobs are refunded. For results in a private storage bucket, use the provider account to download the file.

## Pick an image model

Launch OpenHeyGen and choose **Use the best model for my computer**. If prompted, click **Start ComfyUI** and finish any setup in its window. OpenHeyGen checks for it every two seconds, up to 30 times. If you need to [install ComfyUI](https://www.comfy.org/download), open the separate program after installation and click **Check again**. Reopen OpenHeyGen if the screen asks you to.

The app checks whether [Z-Image Turbo](https://huggingface.co/Comfy-Org/Z-Image-Turbo) fits. It runs locally under Apache-2.0. If it is missing, review the size and click **Download model**. When the verified files are available, Creative Studio opens. Enter a description and choose **Generate**. For a native 768 × 768 picture, choose **1:1** and **Full resolution** before generating. **Draft** uses a 512 px long edge. Both modes require the local app. See the [resolution checks](docs/local-screen-check.md#draft-and-full-resolution) for what has been tested.

**Verified on this Mac.** From the launcher in Chrome, the [Z-Image Turbo](https://huggingface.co/Tongyi-MAI/Z-Image-Turbo) model produced a [768 × 768 PNG](docs/local-runs/image.png) in 58.9 seconds. The [run record](docs/local-runs/image.json) shows matching SHA-256 hashes for the download and the background reopened in Studio. [See the result in Creative Studio](docs/local-runs/image-screen.jpg). Speed varies with the computer.

**Choose a model** shows installed alternatives and manual downloads. **Continue without a model** opens the editor. You can revisit the picker in **AI Sources → Images**. The hosted web editor needs a separate connection to use local models.

### Use your own provider account

Open **Choose a model → Use your own provider** for the instructions. If your extracted package includes a second shortcut, close any previous launch window and open **Start with provider.command** on macOS, **Start with provider.cmd** on Windows or **Start with provider.sh** on Linux. If it is missing, use a newer package that includes it or [start from source](#run-the-latest-launcher-from-source). Use the arrow keys to pick ImagineArt, fal or Replicate, press Enter and paste your API key in the masked launcher prompt. Keep that window open for this session.

OpenHeyGen selects the provider you picked. Choose **Create an image**, check the provider and price, then enter a description and click **Generate**. The provider receives your prompt and may charge you. Setup alone does not validate a key, check credits or send an image request. Close the launcher to end the session.

[![The model picker after a simulated device check](docs/screens/setup-1440.jpg)](docs/creator-workflows.md#choose-a-model)

<details>
<summary>Advanced setup for image models, external providers and manual pairing</summary>

Open **AI Sources → Advanced → Image creation → ComfyUI** to check model files, hardware and storage.

Open **AI Sources → Advanced → Image creation** to make scene backgrounds and illustrations. GitHub Pages serves the editor. Your computer or a provider you choose runs the image model.

- **ComfyUI** uses your own computer. Start ComfyUI and set `COMFYUI_DIR` to its folder if the runner cannot find `models/checkpoints`.
- **ImagineArt, fal and Replicate** use the API key you set in your terminal as `IMAGINEART_API_KEY`, `FAL_KEY` or `REPLICATE_API_TOKEN`. The selected provider receives the prompt and may charge you. These options work without ComfyUI.
- **Google Colab** can create backgrounds and clips in the [interactive notebook](runtime/Studio-Colab.ipynb). Choose **Google Colab GPU** in Creative Studio, AI Sources → Image creation or Studio → Media. Download the notebook, run it interactively in Colab, then choose **Import Colab result** in the same dialog.

From the [project folder](#quick-start), use a separate terminal for the [image runner](runtime/README.md).

```bash
npm ci --prefix runtime  # Once, for model downloads
node runtime/server.mjs
```

1. Use the official web studio and only pair with a runner you started. Select **ComfyUI**, **ImagineArt** or a provider marked **via image runner**. Paste the terminal's **Pairing token** and click **Connect image runner**. Allow local network access if the browser asks. If you declined, allow it in site settings and connect again, or open the desktop studio directly. A restarted runner issues a new token. Disconnect or reload the hosted page to clear its pairing.
2. For ComfyUI, review your GPU, memory and free disk space. Select an **Installed checkpoint** or review the suggested model and its licence. Click **Download model** to approve the download. Restricted models require separate licence approval and are never chosen automatically. The runner verifies each file size and SHA-256 digest before installing it. The picker selects it when ComfyUI reports it installed.
3. Open **Creative Studio → Image**, describe the picture and click **Generate**. The result is saved in Media. Choose **Download image** or **Use as background in a new video**. In an existing project, use **AI Tools → Image Generator → Create picture**, then **Use as background** or **Add to scene**.

The picker uses these starting estimates for a single image. Only Z-Image Turbo is selected automatically. Other workloads and checkpoint requirements can affect the fit.

| Model | Dedicated GPU and system RAM | Apple Silicon unified memory | Download | Free disk required |
| --- | --- | --- | --- | --- |
| Z-Image Turbo | 8 GB VRAM and 16 GB RAM | 24 GB | 12.2 GB | 14 GB |
| SDXL Base 1.0 (manual, restricted) | 8 GB VRAM and 8 GB RAM | 24 GB | 7 GB | 8 GB |
| Stable Diffusion 1.5 (manual, restricted) | 4 GB VRAM and 8 GB RAM | 16 GB | 4.3 GB | 6 GB |

</details>

## Work directly with your own media

Open **Tools** from the public page. [Narrated picture](https://imagine-art.github.io/OpenHeyGen/#/tool/audio-to-video-converter) and [Photo in motion](https://imagine-art.github.io/OpenHeyGen/#/tool/image-to-video) can render MP4 or WebM in a compatible browser. [Captions](https://imagine-art.github.io/OpenHeyGen/#/tool/ai-captions) edits timed text, exports SRT and VTT and burns subtitles into a video. [Scripted scenes](https://imagine-art.github.io/OpenHeyGen/#/tool/text-to-video) starts a Studio project with one scene per paragraph. These links point to the Pages deployment and require a build containing these routes.

## Animate a character with a voice recording

[![Talking Avatar with the local voice recorder and illustrated character picker](docs/screens/preview/tool-talking-avatar-1440.jpg)](docs/creator-workflows.md#animate-an-illustrated-presenter)

Choose **Tools → Talking Avatar**. Try the expressions slider, add a recording and confirm whose voice it is. Use **Gentle** or **Lively** and check the preview. Download MP4 or WebM, save the clip to Media or choose **Edit in Studio**. In Studio, keep **Still photo** as the motion engine and generate the scene. **Avatar → Voice animation** changes the expression strength.

This mode animates Avataaars by Pablo Stanley through DiceBear. Sound levels drive three mouth positions and the eyes blink. The tool does not identify individual sounds or animate an uploaded photo.

## Make your first talking avatar video

The [creator guide](docs/creator-workflows.md) shows how to take a webcam portrait, edit an avatar look, add a quiz, dub a clip from recordings and import Colab results.

1. Open [Avatar Shots](https://imagine-art.github.io/OpenHeyGen/#/avatar) and choose an illustrated presenter.
2. Under **Script**, enter your words and select a voice. **Generate** opens a Studio project. Under **Audio**, choose a permitted recording and click **Open in Studio**.
3. In Studio, review the scenes and the cost, then generate the take. An illustration can move with speech. Photos stay still unless you connect a separate talking-photo model.
4. Edit the captions and titles, then export your video. See the [avatar workflow and screen checks](docs/creator-workflows.md#create-an-avatar-video).

## Choose where your video runs

| Mode | What you can do | What you need |
| --- | --- | --- |
| **Browser only** | Make pixel art, synthesize English speech, animate an illustration and export a video. | A compatible browser and the first download for each model. You can use your own media without model downloads. |
| **Image runner** | Create images with a local ComfyUI checkpoint or a hosted API. | [Image runner setup](runtime/README.md) and either ComfyUI or your provider key. |
| **Avatar runner** | Generate speech or animate a portrait on your own machine. | Node.js 22.18 or later and a [local model plugin](apps/runner/README.md). On a Mac, the built-in voices work without one. |
| **Hosted APIs** | Animate a portrait with ImagineArt or fal, generate speech with ElevenLabs or fal, create pictures with ImagineArt, or use an OpenAI-compatible service for scripts, speech, and translation. | Your own API keys. Providers may charge for generation. |

You can choose a different provider for each step in **AI sources**. The desktop launcher suggests a local model. The provider shortcut uses the account you explicitly chose for that session. Use **Advanced** for manual connections. The studio shows what data will leave your browser before a paid request, with an estimated cost where the provider has a known price. It reuses unchanged takes when you edit a scene.

OpenHeyGen asks you to confirm that you have permission to use each photo and voice recording. It removes image metadata and labels exported videos as AI-generated by default. When you import a project backup, you’ll need to confirm consent again.

## What works and what is still open

This is an early version, 0.1.0.

| State | Parts |
| --- | --- |
| **Checked in Chrome** | Scene editing, undo, autosave and recovery, captions, project copies, MP4 and WebM export, workflow save and retry, script and recording handoff, batch rendering and provider setup with test replies. See [Studio checks](docs/studio-check.md). |
| **Local model runs** | [Native 768 × 768 image](docs/local-runs/image.png), [pixel art](docs/local-runs/pixel.json), [picture editing](docs/local-runs/edit.json), [subject cutout](docs/local-runs/cutout.json) and [speech](docs/local-runs/speech.json). |
| **Still unverified** | Native video generation on the desktop runner, local SmolLM2 writing, Whisper transcription, live provider accounts, a talking-photo plugin, Colab GPU execution, Windows and Linux launcher behavior, and real site permissions. The [hosted pairing tests](docs/local-screen-check.md#pairing-the-hosted-editor) used a simulated site and a real runner. |
| **Browser extensions** | Import and review presentations, summarize notes, trim and caption videos, assemble interactive players and business cards, run a batch and send an approved integration event. [Browser workflows](docs/browser-workflows.md) explains project copies, sharing and the open-tab requirement. |
| **Optional engines** | [Creative Studio](docs/creative-studio.md) offers voice comparisons and connections for Wan video and a separate ACE-Step service. Tests for those two services used simulated replies. [Studio tools](docs/studio-tools.md) covers voice and face permissions. [Implemented modules](docs/implemented-modules.md) covers transcription, translation, brand assets and exports. |

The [control registry](docs/todo.md) has no remaining placeholders. Public cloud accounts, a live hosted talking-avatar service and synchronized multiuser reviews are outside this browser build.

## Quick start

1. [Try the web studio](https://imagine-art.github.io/OpenHeyGen/) or [download the desktop package](https://github.com/imagine-art/OpenHeyGen/releases/latest) for Mac, Windows or Linux.
2. For desktop, unzip it and open **Start OpenHeyGen.command** on Mac, **Start OpenHeyGen.cmd** on Windows or **Start OpenHeyGen.sh** on Linux. The app opens in your browser and pairs automatically.
3. Choose **Use the best model for my computer**. To work with your own media, select **Continue without a model**. You can return to the picker from **AI Sources → Images**.

<details>
<summary>Developer setup from source and optional avatar plugins</summary>

Use Node.js 22.18 or later.

```bash
git clone https://github.com/imagine-art/OpenHeyGen.git
cd OpenHeyGen
npm ci
npm run dev
```

Open [the development server](http://127.0.0.1:5183). For local speech or talking-photo plugins, start the studio with its built-in avatar runner from the project root.

```bash
npm run local
```

Open `http://127.0.0.1:7717`, go to **AI sources → Advanced → Voice → Local runner**, and paste the access token printed in your terminal. See [`apps/runner/README.md`](apps/runner/README.md) for adding local CLI or HTTP model plugins.

</details>

### Run the latest launcher from source

<details>
<summary>Advanced setup for local image generation or a private provider session</summary>

Use Node.js 22.18 or later. From a checkout of the current main branch, run these commands in the project folder.

```bash
npm ci
npm ci --prefix runtime
npm run build
node runtime/launch.mjs
```

The last command opens the local editor. For a provider session, close the previous launcher and use `node runtime/launch.mjs --with-provider` in its place. Enter your key only in the masked prompt. Providers can charge for generation. To update the interface after source changes, build the app again before starting the launcher.

</details>

## Verification

The build [checks the browser distribution](docs/production-dependencies.md) for worker files, licence notices and native dependencies. The automated suites exercise separate parts of the product. They use test replies for hosted accounts, model downloads and hardware unavailable to the browser. [See the workflows and limits](docs/creator-workflows.md#verification-on-29-december-2026).

```bash
# TypeScript strict check, module boundaries and vendor neutrality, stub list, Vitest, runner tests, and the production build
npm run check

# Avatar runner access, job queue and plugin validation
npm test -w @openheygen/runner

# Image runner hardware, installation and provider tests
npm test --prefix runtime

# Run the browser suite against the build from npm run check using installed Chrome
PLAYWRIGHT_CHANNEL=chrome npm run test:browser -- --workers=1
```

If Playwright Chromium is already installed, run `npm run test:browser` without the channel setting. The suite serves the production build locally under `/OpenHeyGen/`.

GitHub runs `npm run check` for every pull request.

## Put your own copy on GitHub Pages

1. Fork the repository, or push it to the `main` branch of your own. A free account needs the repository to be public.
2. Open Settings, Pages. Under Build and deployment, set Source to GitHub Actions.
3. Open Actions and run "Check and deploy to GitHub Pages", or push a commit. The address appears in the finished run.

**Before you save keys on a hosted copy:** all project sites of one GitHub account share one web address, such as `yourname.github.io`. The browser lets every page there read what the others store, including your keys. Use a custom domain, or a separate GitHub organisation that holds only this site.

The image runner at `127.0.0.1:8789` accepts the official Pages origin and local development pages. For your own site, set `STUDIO_ORIGIN` to its exact origin, such as `https://yourname.github.io`, before starting it. The separate speech and avatar runner at `127.0.0.1:7717` uses `--allow-origin`. If the browser blocks local network access, run the editor locally with `npm run dev`.

## Repository structure

```text
apps/web              Static React 19 + Vite web app: landing page, workspace, and video studio
apps/runner           Local speech and talking-photo plugin host
runtime/              Image runner, hardware detection, checkpoint installation and hosted image adapters
packages/contracts    Shared TypeScript schemas for projects, stages, and provider errors
packages/providers    Stage adapters for browser, local and hosted sources
packages/studio-core  Framework-free storage (IndexedDB), composition (drawFrame), caching, audio, and export
packages/ui-theme     CSS tokens, accessible UI primitives, and single-file brand configuration
scripts/              Module-boundary and vendor-neutrality checker, stub list, third-party notices
docs/architecture/    Detailed architecture, provider matrix, data/consent, runner, and milestone docs
docs/todo.md          Placeholder controls, generated from the registry
```

## Replacing modules and checking screens

[Desktop and mobile captures](docs/local-screen-check.md) show the static build loaded under a project path. Compare them with the [screen map](docs/screen-map.md) and [GitHub source inventory](docs/reuse-sources.md).

See the [provider stages](docs/architecture/stages-and-providers.md), [feature coverage](docs/architecture/feature-coverage.md) and [remaining controls](docs/todo.md).

The [runner guide for developers](docs/runner-modules.md) covers adapter versions, tests and rollback. The [public screen inventory](docs/public-screen-inventory.md) records measured layouts, visible controls and unverified destinations.

## Architecture and privacy notes

- Read [`ARCHITECTURE.md`](ARCHITECTURE.md) and [`docs/architecture/`](docs/architecture/) for layer boundaries, stage contracts, model licence audits, and the v1-to-v2 roadmap.
- Projects, photos, and videos stay in your browser. Clearing the site's data deletes them, so export a project file to keep a copy. Each web address has its own storage, and `localhost` and `127.0.0.1` count as different addresses.
- ImagineArt keys stay with your local launcher. For other services, keys entered in the web app stay in `sessionStorage` by default (cleared when the tab closes). Use keys with spend limits and origin restrictions where your provider supports them, or run through the local runner on your own machine.
- For tracked scene jobs, the app records work before sending it. After a lost connection or a reload, the app collects the same job where the provider allows it. Otherwise it asks before sending again. For image runner requests, check your provider history before retrying after a disconnect.
- The app records your permission answers but cannot check them. Only use people who have agreed. If you turn the AI label off, it is up to you to follow the rules that apply where you publish.
- Every model and voice has its own licence. Apple's built-in voices are for personal, non-commercial use only, and not for public sharing.

## Licence

OpenHeyGen is an independent project licensed under [Apache-2.0](LICENSE). It has no affiliation with HeyGen. Forks can change the studio name in [brand.ts](packages/ui-theme/src/brand.ts). Fonts and libraries in the built app are listed in the [third-party notices](apps/web/public/third-party-notices.txt).

The five showcase images and three starter portraits are generated examples. The [media inventory](docs/media-sources.md) covers the samples, artwork, captures and demonstration files. It links to the prompts and file hashes.

See [Studio workflows and upstream modules](docs/implemented-modules.md) for supported inputs, credits and limits. The [model guide](docs/architecture/stages-and-providers.md#results-recorded-on-29-december-2026) links to results from local runs.

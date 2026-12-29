# Static build screen check

29 December 2026 · 57 routes and screen states · [Public comparison inventory](public-screen-inventory.md) · [Screen map](screen-map.md)

Chrome loaded the production build from a project subdirectory on a loopback server. The images show the first viewport at the listed CSS widths. The check flags empty pages, uncaught JavaScript exceptions and horizontal document overflow. It uses an empty browser profile without pairing or provider accounts. Empty, permission and setup states are expected. The captures do not verify all interactions, paid services, account-only screens or visual equivalence.

## Search the screenshots

Open [guide.html](screens/guide.html) from a local checkout. Search by route and use the arrow keys to switch screens. **Copy route** gives you the fragment to append to a studio URL. The guide reads its images from this folder and works offline.

The Pages workflow also includes the guide under `screen-guide/`, with a button to open each route. To prepare a site manually, build the production app first and then run `node docs/build-screen-guide.mjs --site` from the repository root. After changing the screenshot table, run `node docs/build-screen-guide.mjs` to refresh the route list.

## Workflow checks and limits

Chrome verified manual and recommended model choices against a simulated launcher, checked that download approval was required, and opened editable Studio scenes from manual slides, extracted notes, PPTX and a simulated script writer response. Chrome trimmed pauses, reviewed a timed filler cue at 390 px, decoded the resulting WAV and a separate WebM with synchronized audio, and tested Studio recording cleanup through undo, redo and reload. Chrome opened the featured examples through both Video Agent and Studio at desktop and phone widths, and tested Agent edits across a reload. Chrome decoded frames from a direct Talking Avatar export and a Studio export after reload to verify mouth movement during sound and closure in silence. Chrome also exercised the local storyboard exchange, permission withdrawal and confirmation, MP4 and WebM codec checks, clip references, the interactive player, voice clips, webcam capture, homepage attachments, script handoff, project translation and recovery, repeated-word layer timing and MP4, WebM, SRT and VTT exports with test media. Saved avatar detail views require a local record. [See evidence and remaining differences](creator-workflows.md).

### Hardware recommendation

On 29 December, Chrome opened the production build through the local launcher with the actual runtime and the shared ComfyUI folder. The first screen offered a choice between automatic and manual setup. Selecting automatic setup read the hardware report for the 24 GB Apple Silicon Mac and showed **Z-Image Turbo · 12.2 GB**. The runtime returned SDXL and Stable Diffusion 1.5 as manual alternatives. This check allowed only local reads. It confirmed that the download button became available and issued no download or generation request.

[Desktop](screens/setup-1440.jpg) and [phone](screens/setup-390.jpg) captures show the same selection with a test device. The [browser tests](../scripts/browser/device.browser.mjs) use simulated replies for installation progress, interruption, offline recovery, choosing a manual model and automatic handoff to the image editor. The separate [image check](../scripts/prove-image.mjs) records a real generation only when run with `--record` and a model already installed.

## Repeat the screen check

Build the production files in `apps/web/dist` as described in the [README](../README.md). The [screen checker](check-screens.mjs) reads the table below, serves the build beneath a local project path and saves new captures in a temporary directory. It leaves the reviewed images unchanged. Use Node.js 22, Chrome and playwright-core. If playwright-core is missing, install it in a separate tools directory and set NODE_PATH to that directory’s node_modules. Run either command from this repository’s root.

```sh
node docs/check-screens.mjs
node docs/check-screens.mjs '#/avatars?new=camera'
```

## Desktop and phone captures

| Route | Desktop | Mobile | Check |
|---|---|---|---|
| `#` | [1440](screens/preview/landing-1440.jpg) | [390](screens/preview/landing-390.jpg) | Rendered |
| `#/home` | [1440](screens/preview/home-1440.jpg) | [390](screens/preview/home-390.jpg) | Rendered |
| `#/avatar` | [1440](screens/preview/avatar-1440.jpg) | [390](screens/preview/avatar-390.jpg) | Rendered |
| `#/avatars` | [1440](screens/preview/avatars-1440.jpg) | [390](screens/preview/avatars-390.jpg) | Rendered |
| `#/voices` | [1440](screens/preview/voices-1440.jpg) | [390](screens/preview/voices-390.jpg) | Rendered |
| `#/brand` | [1440](screens/preview/brand-1440.jpg) | [390](screens/preview/brand-390.jpg) | Rendered |
| `#/templates` | [1440](screens/preview/templates-1440.jpg) | [390](screens/preview/templates-390.jpg) | Rendered |
| `#/glossary` | [1440](screens/preview/glossary-1440.jpg) | [390](screens/preview/glossary-390.jpg) | Rendered |
| `#/apps` | [1440](screens/preview/apps-1440.jpg) | [390](screens/preview/apps-390.jpg) | Rendered |
| `#/integrations` | [1440](screens/preview/integrations-1440.jpg) | [390](screens/preview/integrations-390.jpg) | Rendered |
| `#/settings` | [1440](screens/preview/settings-1440.jpg) | [390](screens/preview/settings-390.jpg) | Rendered |
| `#/translate` | [1440](screens/preview/translate-1440.jpg) | [390](screens/preview/translate-390.jpg) | Rendered |
| `#/projects` | [1440](screens/preview/projects-1440.jpg) | [390](screens/preview/projects-390.jpg) | Rendered |
| `#/videos` | [1440](screens/preview/videos-1440.jpg) | [390](screens/preview/videos-390.jpg) | Rendered |
| `#/trash` | [1440](screens/preview/trash-1440.jpg) | [390](screens/preview/trash-390.jpg) | Rendered |
| `#/watch` | [1440](screens/preview/watch-1440.jpg) | [390](screens/preview/watch-390.jpg) | Rendered |
| `#/agent` | [1440](screens/preview/agent-1440.jpg) | [390](screens/preview/agent-390.jpg) | Rendered |
| `#/creative` | [1440](screens/preview/creative-1440.jpg) | [390](screens/preview/creative-390.jpg) | Rendered |
| `#/podcast` | [1440](screens/preview/podcast-1440.jpg) | [390](screens/preview/podcast-390.jpg) | Rendered |
| `#/slides?write=1` | [1440](screens/preview/slides-write-1-1440.jpg) | [390](screens/preview/slides-write-1-390.jpg) | Rendered |
| `#/slides` | [1440](screens/preview/slides-1440.jpg) | [390](screens/preview/slides-390.jpg) | Rendered |
| `#/cinematic` | [1440](screens/preview/cinematic-1440.jpg) | [390](screens/preview/cinematic-390.jpg) | Rendered |
| `#/card` | [1440](screens/preview/card-1440.jpg) | [390](screens/preview/card-390.jpg) | Rendered |
| `#/remix` | [1440](screens/preview/remix-1440.jpg) | [390](screens/preview/remix-390.jpg) | Rendered |
| `#/upscale` | [1440](screens/preview/upscale-1440.jpg) | [390](screens/preview/upscale-390.jpg) | Rendered |
| `#/interactive` | [1440](screens/preview/interactive-1440.jpg) | [390](screens/preview/interactive-390.jpg) | Rendered |
| `#/clipping` | [1440](screens/preview/clipping-1440.jpg) | [390](screens/preview/clipping-390.jpg) | Rendered |
| `#/batch` | [1440](screens/preview/batch-1440.jpg) | [390](screens/preview/batch-390.jpg) | Rendered |
| `#/avatars?tab=public` | [1440](screens/preview/avatars-tab-public-1440.jpg) | [390](screens/preview/avatars-tab-public-390.jpg) | Rendered |
| `#/avatars?tab=mine` | [1440](screens/preview/avatars-tab-mine-1440.jpg) | [390](screens/preview/avatars-tab-mine-390.jpg) | Rendered |
| `#/avatars?tab=how` | [1440](screens/preview/avatars-tab-how-1440.jpg) | [390](screens/preview/avatars-tab-how-390.jpg) | Rendered |
| `#/avatars?new=camera` | [1440](screens/preview/avatars-new-camera-1440.jpg) | [390](screens/preview/avatars-new-camera-390.jpg) | Rendered |
| `#/creative/voice` | [1440](screens/preview/creative-voice-1440.jpg) | [390](screens/preview/creative-voice-390.jpg) | Rendered |
| `#/creative/image` | [1440](screens/preview/creative-image-1440.jpg) | [390](screens/preview/creative-image-390.jpg) | Rendered |
| `#/creative/music` | [1440](screens/preview/creative-music-1440.jpg) | [390](screens/preview/creative-music-390.jpg) | Rendered |
| `#/creative/video` | [1440](screens/preview/creative-video-1440.jpg) | [390](screens/preview/creative-video-390.jpg) | Rendered |
| `#/integrations?tool=Spreadsheets` | [1440](screens/preview/integrations-tool-Spreadsheets-1440.jpg) | [390](screens/preview/integrations-tool-Spreadsheets-390.jpg) | Rendered |
| `#/integrations?tool=Webhooks` | [1440](screens/preview/integrations-tool-Webhooks-1440.jpg) | [390](screens/preview/integrations-tool-Webhooks-390.jpg) | Rendered |
| `#/integrations?tool=Automation%20Tools` | [1440](screens/preview/integrations-tool-Automation-20Tools-1440.jpg) | [390](screens/preview/integrations-tool-Automation-20Tools-390.jpg) | Rendered |
| `#/platform/ai-studio` | [1440](screens/preview/platform-ai-studio-1440.jpg) | [390](screens/preview/platform-ai-studio-390.jpg) | Rendered |
| `#/platform/video-agent` | [1440](screens/preview/platform-video-agent-1440.jpg) | [390](screens/preview/platform-video-agent-390.jpg) | Rendered |
| `#/platform/video-translate` | [1440](screens/preview/platform-video-translate-1440.jpg) | [390](screens/preview/platform-video-translate-390.jpg) | Rendered |
| `#/platform/avatars` | [1440](screens/preview/platform-avatars-1440.jpg) | [390](screens/preview/platform-avatars-390.jpg) | Rendered |
| `#/platform/templates` | [1440](screens/preview/platform-templates-1440.jpg) | [390](screens/preview/platform-templates-390.jpg) | Rendered |
| `#/platform/pricing` | [1440](screens/preview/platform-pricing-1440.jpg) | [390](screens/preview/platform-pricing-390.jpg) | Rendered |
| `#/platform/integrations` | [1440](screens/preview/platform-integrations-1440.jpg) | [390](screens/preview/platform-integrations-390.jpg) | Rendered |
| `#/platform/enterprise` | [1440](screens/preview/platform-enterprise-1440.jpg) | [390](screens/preview/platform-enterprise-390.jpg) | Rendered |
| `#/tool` | [1440](screens/preview/tool-1440.jpg) | [390](screens/preview/tool-390.jpg) | Rendered |
| `#/apps/ai-speech-cleanup` | [1440](screens/preview/apps-ai-speech-cleanup-1440.jpg) | [390](screens/preview/apps-ai-speech-cleanup-390.jpg) | Rendered |
| `#/tool/talking-avatar` | [1440](screens/preview/tool-talking-avatar-1440.jpg) | [390](screens/preview/tool-talking-avatar-390.jpg) | Rendered |
| `#/tool/audio-to-video-converter` | [1440](screens/preview/tool-audio-to-video-converter-1440.jpg) | [390](screens/preview/tool-audio-to-video-converter-390.jpg) | Rendered |
| `#/tool/image-to-video` | [1440](screens/preview/tool-image-to-video-1440.jpg) | [390](screens/preview/tool-image-to-video-390.jpg) | Rendered |
| `#/tool/ai-captions` | [1440](screens/preview/tool-ai-captions-1440.jpg) | [390](screens/preview/tool-ai-captions-390.jpg) | Rendered |
| `#/tool/text-to-video` | [1440](screens/preview/tool-text-to-video-1440.jpg) | [390](screens/preview/tool-text-to-video-390.jpg) | Rendered |
| `#/platform/identity-vault` | [1440](screens/preview/platform-identity-vault-1440.jpg) | [390](screens/preview/platform-identity-vault-390.jpg) | Rendered |
| `#/platform/mcp` | [1440](screens/preview/platform-mcp-1440.jpg) | [390](screens/preview/platform-mcp-390.jpg) | Rendered |
| `#/platform/research` | [1440](screens/preview/platform-research-1440.jpg) | [390](screens/preview/platform-research-390.jpg) | Rendered |

## Starting the desktop app

The [phone capture](screens/start-comfy-390.jpg) shows the launcher with a simulated device where ComfyUI is installed and closed. The launcher keeps **Start ComfyUI** behind the initial choice. Only clicking it requests a start. If the app is already opening, the picker checks every two seconds for up to 30 attempts. It stops on navigation, failure or success. Once ready it presents the model size or opens the installed recommendation. Downloads still need a separate click.

Chrome tests simulate installation guidance, opening the separate app manually, restarting OpenHeyGen, a successful start, an error, a slow start and leaving while it opens. They verify the authenticated request count and that unused actions send no requests. The tests do not open or install ComfyUI. Users can choose browser pixel art throughout this process.

## Draft and full resolution

The [desktop](screens/full-resolution-1440.jpg) and [phone](screens/full-resolution-390.jpg) screens show the same image controls with a simulated installed model. **Draft** uses a 512 px long edge. With the recommended local Z-Image Turbo model, select **Full resolution** for a 768 × 768 square, 1024 × 576 landscape or 576 × 1024 portrait. The displayed dimensions change before generation.

The Chrome checks use a labeled test picture. They verify one explicit full-resolution request, unchanged downloaded PNG bytes and the background after reopening a new square video. An older launcher returning the wrong size triggers an update message and offers Draft. These tests do not establish model performance.

On 29 December 2026, Chrome on Apple Silicon completed a separate [full-resolution run](local-runs/image.json) with [Z-Image Turbo](https://huggingface.co/Tongyi-MAI/Z-Image-Turbo) under Apache-2.0. [Creative Studio](local-runs/image-screen.jpg) received a [native 768 × 768 PNG](local-runs/image.png) in 58.868 seconds. The output, download and saved background read back from Studio after reload were byte-identical. The elapsed time includes generating and decoding the image and excludes model installation. Verify the saved evidence offline using `node scripts/prove-image.mjs`.

The separate local recorder starts on the launcher screen, chooses the recommended model, selects **1:1** and **Full resolution**, then clicks **Generate**. It allows one local job, no installs or network providers. It verifies the native response dimensions and compares SHA-256 across the response, downloaded picture and saved Studio asset after a reload. Run it only with the verified model available and no other job running.

```sh
npm run build
node scripts/prove-image.mjs --record
node scripts/prove-image.mjs
```

## Private provider launcher

The [public editor guide](https://help.heygen.com/en/articles/11049655-overview-our-new-ai-studio) describes a signed-in workspace. It does not show an equivalent provider launcher. We compared the surrounding workspace at both widths and kept this OpenHeyGen setup separate from the editor's script, canvas and timeline. The [desktop picker](screens/provider-manual-1440.jpg) keeps the workspace sidebar. The [phone picker](screens/provider-manual-390.jpg) collapses the sidebar and stacks both choices above the instructions. Neither asks for a key. The launcher uses a centered card on [desktop](screens/provider-ready-1440.jpg) and [phone](screens/provider-ready-390.jpg). **Create an image** is the main action after an explicit provider choice. A free local model is still available from the same screen.

Chrome used simulated local status replies for fal, Replicate and ImagineArt. It checked unavailable, omitted and unknown choices, inspected storage, typed a description, switched back to a local model and verified that the app only requested status. These checks leave key validity, provider charges and hosted generation untested. To repeat them, build the app and run the following command.

```sh
PLAYWRIGHT_CHANNEL=chrome npm run test:browser -- scripts/browser/device.browser.mjs --workers=1
```

## Pairing the hosted editor

We reviewed the [public Studio guide](https://help.heygen.com/en/articles/11049655-overview-our-new-ai-studio) alongside both layouts. Runner pairing is an OpenHeyGen addition outside the editor. On [desktop](screens/hosted-denied-1440.jpg) the image section and setup guidance share a row. The [phone layout](screens/hosted-denied-390.jpg) stacks them. Manual commands collapse under Advanced and the error now appears above the retry field, where it remains visible on a phone. The connected [desktop](screens/hosted-paired-1440.jpg) and [phone](screens/hosted-paired-390.jpg) views show controls for refreshing status and disconnecting.

Chrome served the production build offline under a simulated HTTPS Pages origin. The tests sent pairing requests to a real local runner on an isolated port with test hardware and model inventory. They covered the browser tools, ignored launcher data on hosted pages, allowed and disallowed origin checks, simulated browser denial, reconnection, invalid and expired tokens, disconnect, reload and storage inspection. An OS permission prompt, the deployed site and live provider accounts were outside this check.

```sh
PLAYWRIGHT_CHANNEL=chrome npm run test:browser -- scripts/browser/hosted.browser.mjs --workers=1
```

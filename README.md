# OpenHeyGen

Open-source presenter video studio. Turn a script, a consented presenter photo, and a generated or recorded voice into a captioned talking video.

OpenHeyGen runs as a **static web app** (deployable straight to GitHub Pages with bring-your-own API keys) and includes an optional zero-dependency **local Node 22 runner** for local speech and talking-photo model plugins.

> `OpenHeyGen` is configured in [`packages/ui-theme/src/brand.ts`](packages/ui-theme/src/brand.ts) so forks can rename it in one file. This project is an independent open-source implementation and is not affiliated with HeyGen or any external AI vendor.

## Highlights

- **Full multi-scene studio:** Home prompt composer, Video Agent storyboard builder, Apps hub, interactive drag/resize/snap AI Studio canvas, 8 labeled right-rail tool panels (Avatar, AI tools, Media, Elements, Music, Captions, Templates, Layers), word-highlighted subtitles, SRT export, brand kits, project translation with proofreading, and portable `.json` project backups.
- **Bring your own AI source per stage:** Mix and match browser-only offline mode (`Still photo`), your local machine (`Local runner`), ImagineArt, fal (`veed/fabric-1.0`), ElevenLabs, or any OpenAI-compatible server. No silent fallbacks from local/free to remote/paid.
- **Cost & privacy transparency:** Every paid action shows which provider runs, what data leaves the browser, and the estimated cost before anything is sent. Unchanged scenes reuse cached voice and video takes, and mid-job reload tracking asks before re-sending a request that may already have been billed.
- **Built-in consent & disclosure:** Requires explicit permission attestation for both presenter photos and uploaded/recorded voice audio (stripped from exported backup files so recipients re-confirm locally), strips EXIF metadata from uploaded images, and draws an `"AI-generated"` disclosure label on exported videos by default.

## Time captions to a recording

Add a recording to a scene and type what it says. Open **Captions**, then
**Recording timing**. Pick a caption and use **Listen** to hear just that part.
Drag either edge on the waveform, use the sliders with the arrow keys, or
enter seconds directly. To line up an edge with a nearby quiet stretch, use
**Snap start** or **Snap end**. The controls keep captions in order.

Timing edits are saved with the project and its JSON backup. They affect
preview, video export and SRT without regenerating the scene. The editor
estimates word highlights within each timed caption. If an edit changes the
number of captions, the editor uses estimates until you adjust the timing
again. Replacing the recording clears its timing. Use Undo to reverse an
edit or **Reset timing** to restore estimates for the whole scene.

## Quick start

Requires **Node.js 22+**.

```bash
# Run the web studio in development
npm run dev

# Or build the web studio and serve it through the local runner on http://127.0.0.1:7717
npm run local
```

When using `npm run local`, open the `http://127.0.0.1:7717` address printed in the terminal, go to **AI sources**, select **Local runner**, and paste the generated access token. See [`apps/runner/README.md`](apps/runner/README.md) for adding local CLI or HTTP model plugins.

## Verification

```bash
# TypeScript strict check, module boundary & vendor-neutrality check, Vitest unit/contract tests, and Vite production build
npm run check

# Local runner security, job queue, and plugin validation tests
npm test -w @openheygen/runner
```

## Repository structure

```text
apps/web              Static React 19 + Vite web app and 8-panel video studio
apps/runner           Zero-dependency Node 22 loopback server and local plugin host
packages/contracts    Shared TypeScript schemas for projects, stages, and provider errors
packages/providers    Stage adapters (still-photo, local-runner, imagineart, fal, elevenlabs, openai-compatible)
packages/studio-core  Framework-free storage (IndexedDB), composition (drawFrame), caching, audio, and export
packages/ui-theme     CSS tokens, accessible UI primitives, and single-file brand configuration
scripts/              Automated module-boundary and vendor-neutrality checker
docs/architecture/    Detailed architecture, provider matrix, data/consent, runner, and milestone docs
```

## Architecture and privacy notes

- Read [`ARCHITECTURE.md`](ARCHITECTURE.md) and [`docs/architecture/`](docs/architecture/) for layer boundaries, stage contracts, model licence audits, and the v1-to-v2 roadmap.
- Provider API keys entered in the web app stay in `sessionStorage` by default (cleared when the tab closes). Use keys with spend limits and origin restrictions where your provider supports them, or run through the local runner on your own machine.

## Licence

[Apache-2.0](LICENSE)

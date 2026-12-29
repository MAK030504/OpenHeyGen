# Stages and providers

Open **AI Sources** to choose each stage. For a first local image, [start the desktop app](../../README.md#pick-an-image-model). For small illustrations and English narration, the [browser tools](../creative-studio.md) run in Chrome after their model files are available.

## Results recorded on 29 December 2026

These runs used the production browser app on an Apple Silicon Mac. Times include the app's wait for the result with files already installed. They vary by computer. Each record identifies the model used.

| Tool | Where it runs | Recorded result |
| --- | --- | --- |
| Z-Image Turbo | Local launcher with a separate ComfyUI installation | [768 × 768 PNG](../local-runs/image.png) in [58.868 seconds](../local-runs/image.json). The downloaded bytes matched the Studio background after reopening. |
| Mini Pixel Art | Browser | [16 × 16 sprite](../local-runs/pixel.png) in [4.391 seconds](../local-runs/pixel.json). A [separate edit](../local-runs/edit.json) changed 60 pixels inside the mask and none outside it. |
| U²-Net small | Browser | [Cutout](../local-runs/cutout.png) and [mask](../local-runs/cutout-mask.png) in [1.85 seconds](../local-runs/cutout.json). |
| Kokoro-82M | Browser | [English speech](../local-runs/speech.wav) with the Heart voice, about 5.5 seconds long. [Generation took 9.39 seconds](../local-runs/speech.json). |

The [narrated postcard](../workflows.md) combines speech and an illustrated character using browser video composition. The [local video screen](../creative-studio.md) also has a Wan 2.1 VACE 1.3B option for short, silent clips. The video handoff tests used an existing clip. A successful Wan generation remains unverified.

## What each adapter does today

The [adapter registry](../../packages/providers/src/index.ts) connects these sources. Some Creative Studio and editing tools, including pixel art and subject cutout, run separately from the stage adapters. Tests use simulated replies for paid services. They do not establish that a provider account is connected, has credits or allows a particular model.

| Source | Voice | Talking photo | Script | Translation | Image | After an interruption |
|---|---|---|---|---|---|---|
| Still photo | | The photo stays still | | | | Nothing to collect |
| Kokoro English | English | | | | | Generate a new take |
| SmolLM2 English | | | English draft | | | Start a new draft |
| Local avatar runner | Through a plugin, or macOS voices | Through a plugin | | | | Collects the same job |
| Image runner | | | | | ComfyUI or a session with fal or Replicate | Check provider history before retrying a paid request |
| ImagineArt | | 1 to 60 seconds, 480p or 720p | | | Yes | Collects the same video job |
| ElevenLabs | Yes, with word timing | | | | | Asks before sending again |
| OpenAI-compatible server | Yes | | Yes | Yes | | Asks before sending again |
| fal | Two speech models | Up to 60 seconds with the default model | | | | Collects the same video job |

SmolLM2 English may need a 367 MB download. The selection, cancellation and Studio handoff tests used a test reply. The browser worker rejected a deliberately invalid local model. A draft from the real model remains unverified. The [browser distribution check](../production-dependencies.md) verifies the writing and transcription workers are packaged.

## Prices we found

See [Models and rates](../../README.md#models-and-rates) for live quotes and the date of the saved copy. Other examples below came from public documents on 25 and 26 December 2026. Check your provider’s current price and model availability before submitting work.

| Work | Price | Source |
|---|---|---|
| ImagineArt `imagineart-frame-1.0`, 720p | Based on recording length and resolution | [ImagineArt documents](https://platform.imagine.art/docs) |
| fal `veed/fabric-1.0` | $0.08 per second at 480p, $0.15 at 720p | [fal model page](https://fal.ai/models/veed/fabric-1.0/api) |
| fal `fal-ai/kokoro/american-english` | $0.02 per 1,000 characters | [fal model page](https://fal.ai/models/fal-ai/kokoro/american-english) |
| fal `fal-ai/elevenlabs/tts/turbo-v2.5` | $0.05 per 1,000 characters | [fal model page](https://fal.ai/models/fal-ai/elevenlabs/tts/turbo-v2.5) |

Voice generation is charged separately.

## Known limits

- **ImagineArt** uses the [official SDK](https://github.com/imagine-art/imagine-js) inside the paired local runner. The browser reads public prices without a key and stores returned media. Cancel stops polling. Accepted jobs can still be billed.
- **fal's default model** ignores movement directions. The app says so and leaves them out.
- **OpenAI-compatible servers** vary in their speech models and available voices. Choose a model your server offers.
- **Replicate** uses the [image runner adapter](../../packages/providers/src/adapters/image-runner.ts). Use [Start with provider](../../README.md#use-your-own-provider-account) in packages that include the shortcut or [launch from source](../../README.md#run-the-latest-launcher-from-source). Choose Replicate for that session.
- **Browser access** depends on the provider and the website origin. Uploads, live credentials and paid jobs remain unverified.

## What an adapter must provide

The [provider contract](../../packages/contracts/src/provider.ts) defines what each adapter supplies.

- A manifest identifies where the source runs, which stages it offers, its settings and what data it receives.
- A readiness check reports whether the source can be used. A local capability check alone cannot validate a provider account.
- Each stage exposes its limits, estimates where available and its implementation.
- Job records distinguish a pending submission, a job number that can be collected, and a completed request.
- Provider errors use shared categories and describe recovery without including secrets.

## Stages as data (plan, v2a)

A new kind of AI step, such as lip-sync, means changes in `contracts` and in two files of the runner today. Before that happens:

1. Describe a stage by its name, version, files, fields, result and limits. Adapters and `plugin.json` then share one format.
2. Let a source list its models, with limits, price, the date the price was read, and the date a model ends. The model and its version become part of a scene's fingerprint.
3. Give the runner one address for every stage, and let it say which version it speaks, so that a newer page can ask you to update it.

Models to try for each stage, with their licences, are in [safety and licences](safety-and-licences.md#model-licences).

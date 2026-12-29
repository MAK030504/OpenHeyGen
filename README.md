<h1 align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="docs/brand/banner-dark.png">
    <img src="docs/brand/banner-light.png" width="100%" alt="OpenHeyGen">
  </picture>
</h1>

<p align="center"><strong>Turn a script and a voice recording into a captioned avatar video in your browser.</strong></p>

<p align="center">
  <a href="https://github.com/imagine-art/OpenHeyGen/actions/workflows/pages.yml"><img src="https://github.com/imagine-art/OpenHeyGen/actions/workflows/pages.yml/badge.svg?branch=main" alt="Build and deploy"></a>
  <a href="https://github.com/imagine-art/OpenHeyGen/releases/latest"><img src="https://img.shields.io/github/v/release/imagine-art/OpenHeyGen?color=087F8C" alt="Latest release"></a>
  <a href="LICENSE"><img src="https://img.shields.io/badge/licence-Apache--2.0-7255D9" alt="Apache 2.0 licence"></a>
  <a href="https://discord.gg/ETFn9MzWvG"><img src="https://img.shields.io/badge/Discord-ImagineArt-5865F2" alt="ImagineArt Discord"></a>
</p>

<p align="center">
  <a href="https://imagine-art.github.io/OpenHeyGen/#/home"><strong>Open the studio</strong></a>
  &nbsp; · &nbsp; <a href="https://github.com/imagine-art/OpenHeyGen/releases/latest"><strong>Download</strong></a>
  &nbsp; · &nbsp; <a href="docs/README.md"><strong>Docs</strong></a>
</p>

[![Editing an espresso video in Studio with a three-scene script, a title, captions and the timeline](docs/screens/creator/featured-studio-1440.jpg)](docs/tools/ai-studio.md)

## What you can make

| [Talking avatar](docs/tools/talking-avatar.md) | [Interactive lesson](docs/tools/interactive-video.md) |
| :--- | :--- |
| ![Illustrated presenter](docs/brand/avatar.png) | ![Presenter asking viewers to pick the basics or the details](docs/brand/interactive.png) |
| Record a line and watch the presenter speak along. | Let viewers choose which part to watch next. |
| **[Video storyboard](docs/tools/video-agent.md)** | **[Narrated postcard](docs/tools/workflows.md)** |
| ![Blue jellyfish in a scene from the ocean storyboard](docs/brand/jellyfish.png) | ![A pause by the sea, with a presenter and captions](docs/brand/postcard.png) |
| Split a script into scenes and illustrate each shot. | Turn a greeting into a short video with English narration. |

[Try an example project](examples/README.md) · [Browse all tools](docs/tools/README.md) · [See the screen gallery](docs/screens/README.md)

## Quick start

**In the browser** — Open [Talking Avatar](https://imagine-art.github.io/OpenHeyGen/#/tool/talking-avatar), pick an illustrated presenter and record a voiceover. Confirm permission to use the voice, preview the clip and export it. [Follow the first video guide](docs/getting-started.md).

**On your computer** — [Download the ZIP](https://github.com/imagine-art/OpenHeyGen/releases/latest) for your system, extract it and open **Start OpenHeyGen**. Keep the launcher window open while you edit.

**From source** — Use Node.js 22.24 and npm. Open the local URL printed by Vite.

```sh
git clone https://github.com/imagine-art/OpenHeyGen.git
cd OpenHeyGen && npm ci
npm run dev
```

**With Docker** — Run `docker compose up --build` from the repository root, then open `http://127.0.0.1:8080/`. See [self-hosting](docs/self-hosting.md) for runner setup.

## Models and rates

| Where it runs | What you can do | How to start |
| --- | --- | --- |
| Browser | Edit scenes, record narration, add captions and export WebM or MP4 where supported. | [Follow the Studio guide](docs/tools/ai-studio.md) without a key. |
| Local model | Read English scripts with Kokoro in the browser or create backgrounds with ComfyUI on your computer. | [Choose a model](docs/local-models.md) and check its download size. |
| Provider account | Generate images with ImagineArt, fal or Replicate, or synthesize speech with ElevenLabs. | [Connect your own key](docs/provider-keys.md) in the appropriate source or runner. |

[Compare every model and its price](https://imagine-art.github.io/OpenHeyGen/#/rates) in the app, with ImagineArt first and the other providers from the lowest price up.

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

### Use your own provider account

For images, [set up the launcher from source](docs/local-models.md#run-the-latest-launcher-from-source) and start it with `node runtime/launch.mjs --with-provider`. Choose a service and enter your key at the masked prompt. See the [provider setup guide](docs/provider-keys.md#use-your-own-provider-account) for details.

Local generation uses your hardware. Paid services receive the inputs for their step and may charge your account. Check [ImagineArt rates](https://platform.imagine.art/pricing) or your provider's current prices. For talking photos, use the [animation cost estimator](docs/tools/cost-estimator.md) to compare clip lengths and resolutions.

## How it is built

```mermaid
flowchart LR
  A[Script and media] --> B[Studio in your browser]
  B <--> C[(Local projects)]
  B <--> D[Optional local runner]
  B <--> E[Optional provider]
  D <--> E
  B --> F[Video or interactive HTML]
```

Projects stay in this browser profile. Use **Projects → Export** to move an editable copy to another device. [Architecture](ARCHITECTURE.md) explains storage, rendering and runner connections.

**Built on** React, Vite, DiceBear, Transformers.js and ONNX Runtime Web. Thanks to the [open-source projects behind the studio](THIRD_PARTY_NOTICES.md).

## Roadmap and community

- **Coming in the next version** — Follow the [roadmap](ROADMAP.md) for editable PowerPoint downloads and interactive course packages. See the [changelog](CHANGELOG.md) for released work.
- **Contributing** — [Set up a checkout or add a model](CONTRIBUTING.md). Please follow the [code of conduct](CODE_OF_CONDUCT.md).
- **Community** — Join [ImagineArt on Discord](https://discord.gg/ETFn9MzWvG), [get help](SUPPORT.md) or [report a security issue privately](SECURITY.md).

## Licence

OpenHeyGen is an open-source project by ImagineArt under the [Apache License 2.0](LICENSE). Models and third-party assets have their own terms.

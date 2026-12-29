# OpenHeyGen architecture

A static host serves the editor. The browser stores projects, previews scenes and exports video. A project can use a browser model, a local program or an online provider for a particular step.

```mermaid
flowchart LR
  App["React editor"] --> Core["Studio core"]
  Core <--> Store[("IndexedDB")]
  Core --> Player["Preview and export"]
  App --> Sources["Provider adapters"]
  Sources --> Workers["Browser workers"]
  Sources --> Avatar["Avatar runner"]
  Sources --> Media["Media runner"]
  Sources --> Remote["Online providers"]
  Avatar --> Plugins["Speech and talking-photo plugins"]
  Media --> Comfy["ComfyUI"]
  Media --> Remote
```

## Where to start

| Code | Responsibility |
| --- | --- |
| [Web app](apps/web/src/) | [Startup](apps/web/src/main.tsx) opens storage and registers browser engines. [App services](apps/web/src/services.tsx) connect the editor to the selected providers and settings. |
| [Contracts](packages/contracts/src/) | Define the project format, provider capabilities, requests, progress reports and errors. |
| [Studio core](packages/studio-core/src/) | Validate scenes, store projects, generate takes, lay out the timeline and render frames. |
| [Providers](packages/providers/src/) | Adapt each source to the [provider contract](packages/contracts/src/provider.ts). A source can handle voice, talking photos, writing, translation or images. |
| [UI theme](packages/ui-theme/src/) | Supply shared controls, colours, typography and branding. |

Studio core and providers both depend on contracts. The web app passes the selected adapter into the core. This keeps service-specific requests out of the editor and rendering code. [Import rules](scripts/check-boundaries.mjs) define the allowed dependencies for each workspace.

## From a scene to a video

1. [Scene generation](packages/studio-core/src/generate.ts) checks the presenter and recording permissions. It uses the recording if one exists. Otherwise it splits the script to fit the selected voice and animation limits.
2. Studio saves the audio and word timings. If the user chose an animation provider, it receives the portrait and audio for each segment. A still photo skips this step.
3. The scene stores a take with references to its media. [Input hashes](packages/studio-core/src/hash.ts) let Studio reuse that take when only the layout, background or volume changes.
4. [Preview and export](packages/studio-core/src/render.ts) use the same timeline and frame drawing code. Where the browser can encode VP8 frames and Opus audio, WebM export draws frames on the project timeline and mixes audio offline, so a slow draw cannot skip a cue. Native MP4 and browsers without suitable encoders record in real time. Keep the tab visible while exporting; long projects can use substantial memory. The [command-line renderer](apps/runner/src/render.mjs) opens a saved render file in a local headless browser and blocks external requests.

For scene voice and animation requests, Studio records pending work before submission. If a provider returns a job ID, Studio can use it to collect the result after an interruption. If a remote request may have gone through without returning an ID, Studio asks before sending it again. The original request may already have incurred a charge.

## Where data lives

[Studio storage](packages/studio-core/src/store.ts) keeps projects, media, exports, avatars, brand kits, storyboards and pending jobs in IndexedDB. Each browser profile and site origin has separate storage. A project saved on the hosted site will not appear automatically in a local copy.

[Browser settings](apps/web/src/settings.ts) save provider choices in local storage. Keys entered in the browser use session storage unless the user chooses to remember them on that device. When you enter a key at the [launcher prompt](runtime/provider-prompt.mjs), the local process holds the key and the browser receives a separate pairing token.

## Two optional local services

| Service | Use it for | Connection |
| --- | --- | --- |
| [Avatar runner](apps/runner/README.md) | Serve the web app and run speech or talking-photo plugins. | `npm run local` uses port `7717` by default. Pair with its access token. |
| [Media runner](runtime/README.md) | Connect ComfyUI, manage model downloads or use a provider key held by the launcher. | The [launcher](runtime/launch.mjs) pairs the local app automatically. The [standalone server](runtime/server.mjs) uses port `8789` and prints a session token. |

The services use different tokens. Browser editing works without either service. See [Contributing](CONTRIBUTING.md) for extension points and the [roadmap](ROADMAP.md) for work on `next`.

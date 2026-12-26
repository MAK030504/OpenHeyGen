# Feature Coverage and Build Milestones

Checked on 2026-12-25. Companions: [ARCHITECTURE.md](../../ARCHITECTURE.md).

## 1. Capability coverage matrix

| Capability | Milestone | Owning module(s) | Notes |
|---|---|---|---|
| Photo presenter -> talking video (multi-scene) | **v1 (`works`)** | `avatars`, `video`, `providers` | Hosted providers (`imagineart`, `fal`) + local runner plugins + `still-photo` offline mode |
| Text-to-speech catalog, speed/volume, sample cache | **v1 (`works`)** | `voices`, `providers` | `elevenlabs`, `openai-compatible`, `local-runner` (`macos-say` + custom plugins) |
| Upload or record own scene audio with speaker consent | **v1 (`works`)** | `consent`, `projects`, `media` | WAV encoding in browser, silent-point splitting for long clips |
| Studio canvas (drag, resize, snap, layers, timing, undo) | **v1 (`works`)** | `projects`, `web` | Multi-tab conflict detection via Web Locks |
| Word-highlighted captions (7 styles) & SRT export | **v1 (`works`)** | `captions` | Provider word timestamps, syllable-weighted estimates or editable waveform timing for recordings |
| Brand kits (palettes + logo) & starter templates | **v1 (`works`)** | `brand`, `templates` | 8 original multi-scene templates across `16:9`, `9:16`, `1:1` |
| AI script writer & background/layer image creation | **v1 (`works`)** | `providers`, `web` | Explicit user action with cost/data disclosure |
| Script-level project translation with proofread UI | **v1 (`works`)** | `translation` | Creates an editable translated project copy |
| Upfront cost & privacy panel + mid-job reload guard | **v1 (`works`)** | `usage`, `jobs`, `video` | `ov.inflight.v1` + per-scene Web Locks |
| Visible `"AI-generated"` label (on by default) | **v1 (`works`)** | `video`, `media` | Drawn on preview and MP4/WebM export |
| Portable `.json` project export/import (consent stripped) | **v1 (`works`)** | `projects` | Validated parser, 350 MB cap |
| Bundled synthetic starter avatars (licenced & documented) | **v1.1 (`plan`)** | `avatars` | Lets new users test without uploading a personal photo |
| Local GPU workers (TTS, talking photo, lip-sync, 1080p) | **v2a (`plan`)** | `worker-*`, `gpu-scheduler`, `media` | Containerised Python kit with `unload()` and conformance suite |
| Voice cloning & logical `voiceRef` re-linking | **v2a (`plan`)** | `voices`, `consent` | VoxCPM2 local + vendor clones linked to `Person` consent |
| Background removal & video upscaling | **v2a (`plan`)** | `worker-*`, `providers` | BiRefNet; FlashVSR 1.1 / Real-ESRGAN / hosted adapters |
| Server profile, workspaces, RBAC, REST API & webhooks | **v2b-1 (`plan`)** | `accounts`, `jobs`, `webhooks` | `Caller` isolation + Postgres RLS |
| End-to-end video translation & dubbing (stem split + ASR) | **v2b-2 (`plan`)** | `translation`, `voices`, `video` | Audio-only first, then single-speaker X-Dub lip-sync |
| `Person` verified consent (challenge video + face match) & C2PA | **v2b-3 (`plan`)** | `consent`, `provenance` | C2PA + VideoSeal + AudioSeal |
| Batch CSV/API generation & CLI | **v2b-4 (`plan`)** | `cli`, `jobs` | Shares `routing` and `video` core |
| Realtime WebRTC live avatar | **Later (`plan`)** | `live` | Requires 24 GB+ GPU profile and measured latency budget first |
| Video Agent, trained multi-angle Digital Twins, PPT/SCORM, SSO | **Later (`plan`)** | Unassigned | Deferred until core studio and v2 runner mature |
| Stock library of real actors or unverified scraped voices | **Not planned** | None | High licensing/biometric risk; ship only documented synthetic starters or user-consented media |

## 2. Milestone completion tests

- **Stage 0 done when:** One real low-cost job succeeds from a deployed HTTPS Pages URL against ImagineArt and fal, verifying upload CORS, polling, media download, and MP4/WebM export.
- **v1 done when:** A user configures their own keys (or local runner), creates a multi-scene captioned video with an attested avatar or voice recording, reloads mid-generation and receives the double-charge confirmation prompt before re-sending, edits one word in Scene 2 and pays only for Scene 2, and exports a video bearing the `"AI-generated"` label.
- **v2a done when:** A two-scene 1080p video renders end to end on a single 16 GB CUDA machine with external network access disabled, and an outside contributor adds a lip-sync worker passing conformance without modifying unrelated packages.
- **v2b-1 done when:** Two isolated workspaces submit concurrent API jobs over TLS, receive signed webhooks, and automated cross-workspace read attempts fail at both service and Postgres RLS layers.
- **v2b-2 done when:** An uploaded single-speaker video separates music, transcribes, pauses for human text edits, re-voices with speaker consent, mixes stems, and exports with disclosure labels.
- **v2b-3 done when:** Withdrawing a `Person`'s verified consent cancels queued jobs, purges derived `voice-*`/`face-*` cache blobs, and exported files verify with `c2patool`.
- **v2b-4 done when:** The CLI renders a 20-row batch definition resumably against the local or server runner.

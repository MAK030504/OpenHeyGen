# API reference

| Goal | Interface |
| --- | --- |
| List, import or render projects in this browser | [Browser API](#browser-api) |
| Bring a scene plan from an agent | [Storyboard tool](#storyboard-tool) |
| Notify a service about a finished video | [Webhook](#webhook) |
| Generate speech or animate a photo | [Avatar runner](#avatar-runner) |
| Generate an image or check a model | [Image runner](#image-runner) |
| Render saved jobs from a terminal | [Render command and batches](../apps/runner/README.md#render-a-saved-studio-job) |

The hosted studio serves static files. The two HTTP APIs below run on your computer. Each has its own token and neither has access to your browser's project library.

## Browser API

Open **Integrations → Web Interface** in the browser profile where you saved the project, or append `#/projects?code=1` to the studio URL. Choose **Enable browser API**. Run only scripts you trust in this tab.

Use the developer console to list active projects. Pick an ID for a project with finished takes.

```js
const api = window.openHeyGen
console.table(await api.projects())
```

Keep the tab visible while the project renders. The following example asks for the ID and downloads the resulting video.

```js
const id = prompt("Project ID")
if (id) {
  const result = await api.render(id, fraction => console.log(Math.round(fraction * 100) + "%"))
  const link = document.createElement("a")
  link.href = URL.createObjectURL(result.blob)
  link.download = result.mimeType === "video/mp4" ? "studio.mp4" : "studio.webm"
  link.click()
  setTimeout(() => URL.revokeObjectURL(link.href), 60000)
}
```

| Method | Resolves to |
| --- | --- |
| `projects()` | An array of `{ id, title }` for projects outside Trash. |
| `importCopy(jsonText)` | A new project ID. Pass the text of a JSON file exported from **Projects**. |
| `render(id, onProgress?)` | `{ blob, mimeType, durationSec }`. Progress runs from 0 to 1. Generate missing takes in Studio first. |

Closing the dialog or choosing **Disable browser API** cancels an active render and revokes access. See the [browser interface](../apps/web/src/pages/projects/code.tsx) and [project file reader](../apps/web/src/pages/projects/project-file.ts).

## Storyboard tool

The [local MCP server](../apps/web/public/openheygen-mcp.mjs) exposes `make_storyboard` over standard input and output. It checks a title of up to 120 characters, an aspect of `16:9`, `9:16` or `1:1`, and 1–60 scenes. Each scene needs a heading of up to 100 characters and a spoken script of up to 4,000.

```json
{
  "title": "A pocket garden",
  "aspect": "9:16",
  "scenes": [
    { "heading": "Save a sunny spot", "script": "Pick a windowsill for your herb pot." },
    { "heading": "Try basil", "script": "Plant a few seeds and keep the soil moist." }
  ]
}
```

Paste the returned JSON text into **Storyboard JSON** in [Studio for agents](tools/studio-for-agents.md). Choose **Preview scenes**, then **Open in Studio** to create the project. The tool itself only validates the plan.

## Webhook

In [Integrations](tools/integrations.md), choose **Webhooks** to send one finished export or **Automation Tools** to send events for a batch. After confirmation, the browser sends one HTTPS `POST` per video. The JSON body contains `event` set to `video.ready`, plus `id`, `title`, `durationSec`, `mimeType` and `createdAt`. The file stays in the browser.

Allow the studio origin, `POST` and the `Content-Type` header in the receiver's CORS policy. Respond with a 2xx status. [Delivery](../apps/web/src/modules/integrations/automation.tsx) omits credentials, refuses redirects and stops on the first error. There are no automatic retries. Use the video ID to ignore duplicates if someone resends an event.

## Avatar runner

Start the [avatar runner](../apps/runner/README.md) with `npm start -w @openheygen/runner`. The default base URL is `http://127.0.0.1:7717`. Send `Authorization: Bearer <access-token>` on every request. The runner keeps its token across restarts. Add `-- --new-token` to the start command to replace it.

In a second terminal, this shell example reads the token from the runner's settings folder and asks which plugins are available.

```sh
printf 'Authorization: Bearer %s\n' "$(cat "${OPENHEYGEN_HOME:-$HOME/.openheygen}/runner-token")" |
  curl --fail-with-body --header @- http://127.0.0.1:7717/v1/capabilities
```

| Request | Result |
| --- | --- |
| `GET /v1/health` | `ok` and runner `version`. |
| `GET /v1/capabilities` | `voice` and `talkingPhoto` availability, plugin limits and any licence notices. |
| `GET /v1/voices` | `voices` array with the full `id` to use as `voiceId`. |
| `POST /v1/voice` | Send JSON with `text`, `voiceId` and optional `speed` from 0.5 to 2. Returns audio bytes. |
| `POST /v1/talking-photo` | Send multipart fields `photo` and `audio`. Optional fields are `resolution` (`480p` or `720p`) and `prompt`. Returns HTTP 202 with `{ id }`. |
| `GET /v1/jobs/{id}` | Poll `status` for `queued`, `running`, `done` or `failed`. Read `error` on failure. |
| `GET /v1/jobs/{id}/result` | Video bytes once the job is done. Save them within an hour and before stopping the runner. |
| `DELETE /v1/jobs/{id}` | Cancels the job or removes its files. Returns HTTP 204. |

The [avatar API](../apps/runner/src/server.mjs) limits JSON to 256 KiB, photos to 20 MiB and multipart uploads to 120 MiB in total. Errors include `error.code` and `error.message`. A 501 response means the requested plugin is unavailable.

## Image runner

Start the [standalone image runner](local-models.md#pair-the-web-studio-manually) with `node runtime/server.mjs` after installing its dependencies. Use `http://127.0.0.1:8789` and `Authorization: Bearer <pairing-token>`. Restarting it creates a new token. The desktop launcher assigns its own port and pairs its editor automatically.

In a second Bash terminal, enter the pairing token at the hidden prompt. This request lists available models without submitting a job.

```bash
read -rs -p 'Pairing token ' token
printf '\n'
printf 'Authorization: Bearer %s\n' "$token" |
  curl --fail-with-body --header @- http://127.0.0.1:8789/status
unset token
```

For `POST` requests send `Content-Type: application/json`. The limit is 16 MiB including base64 data. [Runner errors](../runtime/server.mjs) contain an `error` string. Check the token for HTTP 401, the host and allowed origin for 403, and the current model or running job for 409.

| Request | Use |
| --- | --- |
| `GET /status` | Read `providers`, `comfy`, `models`, download progress and hardware information. |
| `POST /generate` | Send `provider` and a `prompt` of 1–2,000 characters. For `comfyui`, pass a `model` from `models`. The response contains an `image` data URL. |
| `POST /install` | Supply the recommended model's `id`. Restricted downloads require `acceptLicense: true`. A 202 response starts the download. Follow progress at `/status`. |
| `POST /local-video` | Use `model` set to `wan-t2v` and `action` set to `inspect`, `install`, `submit`, `status` or `cancel`. See the [Wan workflow](../runtime/workflows/wan.mjs). |
| `POST /agent` | Send `{}` to list [local Ollama models](../runtime/adapters/agent.mjs), or send `model` and `messages` to draft an image prompt. |
| `POST /media` | [fal jobs](../runtime/adapters/media.mjs) use `kind` and `action`. Submission requires `confirmed: true`. Keep the returned `requestId` for status or cancellation. |
| `POST /score` | Submit a job or check its status on a separately installed [ACE-Step service](../runtime/adapters/score.mjs). |

**Check costs before submitting.** An image request with `fal`, `replicate` or `imagineart` uses the [configured provider account](provider-keys.md). These requests can incur charges immediately. Check the provider's job history before retrying a timed-out request.

[Self-hosting](self-hosting.md) · [Local models](local-models.md) · [Manual](README.md)

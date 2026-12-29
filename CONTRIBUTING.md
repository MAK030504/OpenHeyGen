# Contributing to OpenHeyGen

A small fix to a caption, an example project or a clear bug report is a good first contribution. [Search the issues](https://github.com/imagine-art/OpenHeyGen/issues) before starting. For a new model or a change to the shared contracts, [open an issue](https://github.com/imagine-art/OpenHeyGen/issues/new/choose) to discuss the design.

Please follow the [code of conduct](CODE_OF_CONDUCT.md). [Report security issues privately](SECURITY.md).

## Set up the web editor

Use Git and Node.js 22.24.0 with npm. This matches the portable packaging workflow and meets the requirements of the development tools. Fork the repository if you plan to submit changes. Substitute your fork's URL in the first command.

```sh
git clone https://github.com/imagine-art/OpenHeyGen.git
cd OpenHeyGen
npm ci
npm run dev
```

Open the address Vite prints, usually [127.0.0.1:5183](http://127.0.0.1:5183/). You can edit scenes and captions without a provider key or a local model.

For work on local generation, choose the relevant setup. Run commands from the repository root.

- **Speech and talking photos.** Run `npm run local`. It builds the editor and starts the [avatar runner](apps/runner/README.md). Open the printed address and enter the token in **AI Sources → Advanced → Voice → Local runner**.
- **Desktop launcher and image models.** Run `npm ci --prefix runtime`, then `npm run build` and `npm run launch --prefix runtime`. The [image runner guide](runtime/README.md) covers ComfyUI, model files and hosted services.

## Find the right file

| Folder | What belongs here |
| --- | --- |
| [apps/web/src](apps/web/src) | React pages, app modules and the Studio editor |
| [packages/studio-core](packages/studio-core) | Project storage, generation, captions and export |
| [packages/contracts](packages/contracts) | Shared types, provider interfaces and error codes |
| [packages/providers](packages/providers) | Browser, local and hosted provider adapters |
| [packages/ui-theme](packages/ui-theme) | Colours, fonts, icons and shared controls |
| [apps/runner](apps/runner) | Node.js runner for speech and talking photos |
| [runtime](runtime) | Desktop launcher, model installer and image workflows |

Import workspace packages by name, such as `@openheygen/contracts`. Keep provider names out of the UI and core logic. The avatar runner uses Node.js built-ins and talks to the editor over HTTP. See the [architecture](ARCHITECTURE.md) and [import rules](scripts/check-boundaries.mjs).

## Add a model

### Local speech or talking photos

1. Copy a folder from [apps/runner/examples](apps/runner/examples) into `apps/runner/plugins.local/`. Git ignores this directory.
2. Replace every `FILL_IN` in `plugin.json`. Set the stage, command or local HTTP request, limits, and separate licence details for the code and weights. Follow the [plugin reference](apps/runner/README.md#pluginjson).
3. Restart the avatar runner. Look for the plugin name beside **Voices** or **Talking photo**. If it was skipped, read **Plugins not loaded**. To share the integration, contribute a template under `apps/runner/examples/`. Leave out model files and personal paths.

### Local image model

Use the [Z-Image workflow](runtime/workflows/z-image.mjs) and its [file manifest](runtime/workflows/z-image.files.json) as examples. Pin the source revision, sizes, hashes and licences. Add the workflow under `runtime/workflows/`, handle selection and memory limits in [models.mjs](runtime/models.mjs), and connect the graph to the [ComfyUI adapter](runtime/adapters/comfyui.mjs). Show download size and requirements before installation.

### New provider

1. Implement [ProviderAdapter](packages/contracts/src/provider.ts) in `packages/providers/src/adapters/`. Declare supported stages, limits, credentials, browser access and what data leaves the device. If cost is unknown, set `usd` to `null` and explain why in `note`.
2. Keep `check()` free of charges. Use [submit()](packages/providers/src/http.ts) for paid work. Record a resumable job with `await ctx.job?.accepted(ticket)` and collect the existing job when `ctx.job?.resume` is present. Keep secrets out of tickets and errors.
3. Register the adapter in [providers/src/index.ts](packages/providers/src/index.ts). Check it against the [provider contract](packages/providers/test/contract.test.ts) using simulated replies, including cancellation and a lost connection.

## Add a module

1. For an existing app slot, create `apps/web/src/modules/<page>/index.tsx`. Default-export a React component with no props. In [registry.ts](apps/web/src/modules/registry.ts), set its `Module` to a lazy import. Check the existing `Screen` for behaviour to preserve.
2. For a new route, register the page in [features.ts](apps/web/src/features.ts). Use [useApp()](apps/web/src/services.tsx) for shared services. For a Studio panel, register it in [editor/tools.ts](apps/web/src/editor/tools.ts) and edit the project through [useEditor()](apps/web/src/editor/context.tsx) so undo and autosave work.
3. When integrating an existing project, isolate it behind an adapter and load it when the tool opens. Prefer a package. For vendored code, keep its licence and record the source URL, exact commit and any omissions in `vendor/<name>/UPSTREAM.md`. Explain any external requests before sending media.

### Finish a stub

If a control has an entry in `apps/web/src/stubs/`, replace the placeholder with the working action. Remove the entry and run `npm run stubs` to refresh the generated list.

## Open a pull request

- Keep related changes together. Describe what users can now do, link the issue and give steps to verify it.
- For a UI change, check keyboard access, narrow screens and both themes. For editor changes, try undo, save, reopen and export. Use only media you have permission to share.
- For a new bundled dependency, review the [import rules](scripts/check-boundaries.mjs), update [notices.mjs](scripts/notices.mjs) and run `npm run notices`.
- Run `npm run check` for types, boundaries, generated files, unit and runner tests, and the web build. For changes in `runtime/`, also run `npm test --prefix runtime` after installing its dependencies. Mention any checks you could not run.
- For media, storage or timing changes, also run the browser tests in Chromium, Firefox and WebKit. The browsers run one at a time so they do not compete for the video encoder:

  ```sh
  npx playwright install --with-deps chromium firefox webkit
  npm run test:browser:all
  ```

OpenHeyGen uses the [Apache 2.0 licence](LICENSE). Keep third-party licences with their code and include attribution for models, fonts and artwork.

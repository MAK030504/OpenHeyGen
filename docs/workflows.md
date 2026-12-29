# Make a workflow

Open **Apps → Workflows**. Start from a template or choose **New workflow**, pick a step and click **Add step**. Use **Picture from** and **Sound from** to choose a previous result. A connection follows its source when you move steps. If the source moves below its consumer, the editor highlights the missing link until you move it back or choose another input.

* **Narrated postcard** makes a landscape title card, reads an English script, sets the speech peak, then exports a video with a speaking illustrated presenter. The free browser voice can download 91 MB on first use. Keep this tab visible during video export. **Edit in Studio** opens an independently saved project.
* **Product spotlight** starts with a local model, changes the generated picture, resizes it with Pica and combines it with English narration. Choose a compatible local image model in **AI Sources** first. This workflow refuses paid or hosted image providers.
* **Pixel sticker** draws a 16 × 16 sprite locally, applies a filter and enlarges it with sharp pixel boundaries. Describe a small object in up to 12 English words. First use may download 36 MB.
* **Print a card** uses browser drawing, a color filter and Pica to make a 1920 px PNG. It works without model files.

Click **Run workflow** to start over. Each step shows its own status, preview and download. **Stop** cancels the chain. An image job already submitted to the local runner may finish there. **Retry step** keeps completed results above a failure. After a change use **Continue** to run from the first affected step.

Changes save in this browser on this address. Names and links use local storage, media uses IndexedDB. **Save a copy** duplicates the recipe without the outputs. Clearing site data removes both. Running another workflow in the same browser is blocked while a run is active when Web Locks is available.

## Verification

[Desktop](screens/workflow-1440.jpg) and [phone](screens/workflow-390.jpg) show the editor. The browser suite covers input routing, moving, duplicating and deleting steps, persistence, an offline resize with a real PNG download, cancellation, invalid responses and retry. Image service responses in those recovery tests are simulated. Model evidence is recorded independently.

```sh
npm run test -- apps/web/src/pages/test/workflows.test.ts
npm run build
PLAYWRIGHT_CHANNEL=chrome npm run test:browser -- scripts/browser/workflows.browser.mjs --workers=1
```

The editor reuses OpenHeyGen's React controls and Studio store. Rendering uses the Studio compositor, browser recording, and its existing illustrated avatar module. Image resizing uses [Pica](https://github.com/nodeca/pica) under MIT. The model adapters remain separate from the editor and runner.

## Local examples

The [Pixel sticker run](local-runs/workflow.jpg) made a new 16 × 16 sprite, applied a filter and downloaded a [512 × 512 PNG](local-runs/workflow.png). Its [run record](local-runs/workflow.json) lists the three installed files read by Chrome.

The [Narrated postcard run](local-runs/postcard.jpg) generated new English speech with Kokoro-82M, adjusted its level, and rendered an illustrated presenter to a [5.37 second MP4](local-runs/postcard.mp4). Chrome opened the saved result after a reload and opened the linked project in Studio. The [run record](local-runs/postcard.json) includes the model, sample text, file digest and elapsed time. Presenter animation follows audio volume. The voice comes from a model, while the video uses local browser composition.

Use `node scripts/prove-browser-model.mjs workflow` and `node scripts/prove-browser-model.mjs postcard` to verify the examples offline. The postcard check decodes speech and compares frames in the presenter region. Both commands support an explicit `--record` with shared files available and the production app built.

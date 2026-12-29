# Studio checks

The [public Studio overview](https://help.heygen.com/en/articles/11049655-overview-our-new-ai-studio) shows a script panel, a central preview, a tool rail on the right and a scene timeline underneath. We placed its editor image alongside the production build in Chrome at both widths on December 29, 2026. It is a desktop guide to a signed-in screen. No private account was available. Captures below show the local editor with an original two-line script.

| State | 1440 × 860 | 390 × 860 |
| --- | --- | --- |
| Script | [Desktop](screens/studio-script-1440.jpg) | [Phone](screens/studio-script-390.jpg) |
| Portrait canvas | [Desktop](screens/studio-canvas-1440.jpg) | [Phone](screens/studio-canvas-390.jpg) |
| Element controls | [Desktop](screens/studio-tools-1440.jpg) | [Phone](screens/studio-tools-390.jpg) |

On a wide screen the four areas stay together. Opening a panel resizes the preview. The phone uses separate Script, Canvas and Tools views, so a narrow screen still fits the scene options and inspector. Tool names remain visible. The empty sample keeps the presenter and voice unassigned until the creator chooses them.

## Editing and saving

* In a scene’s options choose **Copy scene**. Use another scene’s menu to **Paste scene below**. A layer’s menu can also copy that layer. Select **Paste layer** in the destination scene. Copies use fresh IDs. The editor keeps the clipboard in memory only for this project. Reloading clears it.
* Focus a thumbnail or a canvas layer and press Ctrl or Cmd with C or V. Text fields keep the browser’s clipboard behavior. Move a layer with the arrows, resize with Alt and the arrows, and hold Shift for a larger step. Press Enter to edit text on the canvas.
* A copied scene used to leave selection at the first scene after undo. Undo now returns to the insertion point. Announcements leave the timeline buttons accessible. The tests change video shape, zoom and fit, collapse the timeline, reorder scenes, use undo and redo, and verify the saved scene and layer after reload.
* In two tabs, the earlier copy can load an edit saved elsewhere. Separate tests simulate a storage error and verify that discarding a failed save leaves the earlier project available for edits.

```sh
npm run test -- apps/web/src/editor/state.test.mts
npm run build
PLAYWRIGHT_CHANNEL=chrome npm run test:browser -- scripts/browser/editor.browser.mjs scripts/browser/saving.browser.mjs --workers=1
```

## Speech and script timing

Choose a voice on a script line. The play button explains the price and what the source receives. For local speech it shows the possible download size. See the [desktop](screens/studio-sample-1440.jpg) or [phone](screens/studio-sample-390.jpg) preview. It reads up to 160 characters, respects the provider limit and uses the same pronunciation glossary as generation.

* Changing words, speaker or speed stops the previous preview. Going back to the original words reuses the cached sample. Volume changes keep an existing generated take. Script edits on one line leave sibling takes intact.
* Place the cursor within a word, then choose **Add a pause**. The editor adds an ellipsis after that word. The voice determines pause length. Recordings keep their own timing and voice when applying a speaker to all other scenes.
* On December 29, 2026, Chrome on this Mac produced a [4.96 second preview](local-runs/studio-voice.json) from [Studio](local-runs/studio-voice.jpg) using local Kokoro Heart files. Playback started after 11.34 seconds, then stopped mid-line on an edit. Automated tests separately delay a worker reply and use an existing sample to test cancellation. The recording test loads a file without processing it.

```sh
node scripts/prove-studio-voice.mjs
npm run test -- apps/web/src/editor/words.test.ts apps/web/src/editor/generate.test.ts apps/web/src/test/flow.test.tsx packages/studio-core/test/generate.test.ts packages/studio-core/test/layer-timing.test.ts
npm run build
PLAYWRIGHT_CHANNEL=chrome npm run test:browser -- scripts/browser/editor-voice.browser.mjs --workers=1
```

With the verified files installed for the launcher, add `--record` to the first command after building to repeat inference. The check blocks all external requests.

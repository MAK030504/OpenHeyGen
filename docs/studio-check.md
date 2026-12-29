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

## Inspectors, framing and fonts

We compared the [public voice guide](https://help.heygen.com/en/articles/11202248-using-voices-in-the-ai-studio) and the Studio overview with [desktop](screens/studio-framing-1440.jpg) and [phone](screens/studio-framing-390.jpg) Studio. Speed and volume were below the fold. They now sit together immediately under the selected speaker. Desktop positions the panel between the preview and the tools. On the phone, use the Tools tab. These tests change a framing setting without assigning a person or generating another recording.

Select a text layer, then **Aa**. The [desktop](screens/studio-fonts-1440.jpg) and [phone](screens/studio-fonts-390.jpg) pickers preview the first line of your own text with its current weight. Automatic picks a brand role by weight and size. Individual layers can also use a specific brand role, Albert Sans or a system serif or monospace. A missing role falls back to the Studio family. System fonts can vary by device. The same family selection applies to editing, preview and export.

* On phones we reduced toolbar padding so the last action stays visible. Applying a title twice skips identical copies. Editing the copied layer leaves the original alone.
* In Layers, focus a move button and press the up or down arrow to reorder items. Word timing and canvas zoom preserve the selection.
* A blue branch symbol marks scenes containing a quiz, link or jump. The scene's accessible name lists its actions and updates when destinations move or disappear. Only the interactive player uses these choices.

```sh
npm run test -- packages/studio-core/test/layer-font.test.ts packages/studio-core/test/compose.test.ts packages/studio-core/test/layer-timing.test.ts apps/web/src/editor/state.test.mts
npm run build
PLAYWRIGHT_CHANNEL=chrome npm run test:browser -- scripts/browser/inspector.browser.mjs --workers=1
```

## Video layers and sound

We put the [public media guide](https://help.heygen.com/en/articles/7951425-add-media-in-ai-studio) beside a dark-theme Studio running in Chrome at both widths. The guide shows an excerpt strip on the canvas. The local editor originally had only a silent layer, with no clip trim controls. It now offers a filmstrip as well as exact source times.

| Control | 1440 × 860 | 390 × 860 |
| --- | --- | --- |
| Media inspector | [Desktop](screens/studio-media-1440.jpg) | [Phone](screens/studio-media-390.jpg) |
| On-canvas trim | [Desktop](screens/studio-trim-1440.jpg) | [Phone](screens/studio-trim-390.jpg) |

* In **Media**, choose **Upload video**. Set source start and end in seconds or use the scissors above the selected clip. Drag either end of the strip, or use the arrow keys. Changes leave the original file intact.
* Fit preserves the entire picture. Fill crops around the center. Both actions size the layer to the frame. Resize it afterwards to keep a border. Layer timing sets when the clip appears on the scene, independently of the source excerpt.
* Clips start muted. **Include clip audio** mixes a supported audio track with narration and music. The volume in the source player is independent of the mix. **Loop excerpt** repeats the selected picture and sound. With looping off, the last frame holds in silence. Old projects retain silent playback until edited.
* Chrome opened a locally produced MP4 at both widths and recovered settings after reload. A separate export test captures a square WebM with red ends and alternating green and blue centers. It uses a short piece of the local speech recording only on green. The test verifies crop, preview and six decoded picture and audio samples in the exported file. It caught a bug where a short audio track repeated during a silent gap.

```sh
npm run test -- packages/studio-core/test/video-timing.test.ts packages/studio-core/test/compose.test.ts apps/web/src/pages/test/video-backup.test.ts apps/web/src/pages/test/pages.test.mts
npm run build
PLAYWRIGHT_CHANNEL=chrome npm run test:browser -- scripts/browser/editor-media.browser.mjs --workers=1
```

The browser can also recover the last timestamp of an unindexed WebM before trimming. If a browser cannot determine a source duration, the inspector asks for a file with timing information. Playback and sound depend on the browser's supported codecs.

## Screen recorder and microphone

The [public screen recording guide](https://help.heygen.com/en/articles/14251628-how-to-use-screen-recorder-in-ai-studio) shows a floating timer, stop and pause. The local inspector used to insert a recording immediately. It now offers a review step. We compared the guide alongside wide and narrow browser screenshots. Desktop uses a floating strip on the left. On a phone-sized viewport the controls sit along the bottom and the preview height leaves room for Add and Discard.

| Screen | 1440 × 860 | 390 × 860 |
| --- | --- | --- |
| Active | [Desktop](screens/studio-record-active-1440.jpg) | [Phone](screens/studio-record-active-390.jpg) |
| Review | [Desktop](screens/studio-record-review-1440.jpg) | [Phone](screens/studio-record-review-390.jpg) |

* Choose **Screen Recorder**. Enable the microphone if wanted, then choose **Record screen**. Pause, resume or stop to review. Discard creates no media. Add stores the video and its poster. The optional microphone goes into one audio track in that clip. It does not replace the scene narration. Mute either source separately in the editor.
* Keep Studio visible while capturing. Hiding the browser tab, switching away from Tools in the phone layout, leaving the recorder or cancelling a pending request stops capture. If the browser reports a sharing denial, choose another source or upload a video.
* **Record your voice** records narration separately. Play a take before using it. Cancelling a retake keeps the previous take available.
* Chrome ran real media capture, recording, decoding and playback using a dedicated test tab and a virtual microphone. The tests separately exercise simulated denial, a late permission callback and a hidden tab. No personal desktop, microphone or account was used. A narrow viewport does not establish mobile OS support for screen capture.

```sh
npm run test -- apps/web/src/test/flow.test.tsx apps/web/src/editor/state.test.mts
npm run build
PLAYWRIGHT_CHANNEL=chrome npm run test:browser -- scripts/browser/recording.browser.mjs --workers=1
```

## Captions and subtitle files

We compared the [public caption guide](https://help.heygen.com/en/articles/8305536-how-to-use-captions) side by side with Chrome at both widths. It shows a desktop editor with a script column, upright preview, timeline and a tool rail. The local inspector adds a safe margin and a burn-in switch. Close it to enlarge the canvas. On narrow screens the same controls move into Tools and the picture into Canvas. The guide does not show a separate mobile design.

| Screen | 1440 × 860 | 390 × 860 |
| --- | --- | --- |
| Style, size and margins | [Desktop](screens/studio-captions-controls-1440.jpg) | [Phone](screens/studio-captions-controls-390.jpg) |
| Upright canvas | [Desktop](screens/studio-captions-canvas-1440.jpg) | [Phone](screens/studio-captions-canvas-390.jpg) |
| Imported MP4 and subtitles | [Desktop](screens/studio-captions-tool-1440.jpg) | [Phone](screens/studio-captions-tool-390.jpg) |

- Select **Captions** and a style, then set the size and position. Long words wrap at complete characters. The safe margin limits placement on every side. **Burn into video** controls the exported picture independently of the editor preview.
- **Project menu** downloads SRT or WebVTT. The timing follows the actual take where available. Word boundaries for recordings and voices without alignment data are estimates. Regenerate stale scenes and check timing before publication.
- For an existing video, open the caption tool. Import, split, merge, seek and edit timed lines. On desktop, cues now sit left of the video as in the guide's second example. On phones they follow it vertically. Playback controls moved below the video because the browser controls covered the bottom caption. Move the caption position to avoid existing text. Switch back to browser controls for browser-specific playback options.
- Chrome loaded the local [Kokoro recording](local-runs/speech.wav) and exported two WebM videos with and without burn-in. Each kept audible speech. The checker decodes a frame at one second, detects the selected background only on the burned copy, and checks the 5.485 second end time in both subtitle downloads. The separate MP4 test uses the [local postcard](local-runs/postcard.mp4), checks overlapping cues and reimports its WebVTT. These tests reuse saved media. They do not run a transcription model.

```sh
npm run test -- packages/studio-core/test/compose.test.ts packages/studio-core/test/text.test.ts apps/web/src/pages/test/speech.test.ts apps/web/src/pages/test/pages.test.mts
npm run build
PLAYWRIGHT_CHANNEL=chrome npm run test:browser -- scripts/browser/captions.browser.mjs --workers=1
```

## Review and resume scene generation

The [public Studio overview](https://help.heygen.com/en/articles/11049655-overview-our-new-ai-studio) shows the top-right generation action above the scene canvas. We compared it with both sizes in Chrome. The public screenshot does not show the private queue. Our review dialog keeps scene order, shows the cost before any request and moves each status below the words on narrow screens. The completed dialog keeps the AI label and export action visible.

| Screen | 1440 × 860 | 390 × 860 |
| --- | --- | --- |
| Generating three scenes | [Desktop](screens/studio-generation-progress-1440.jpg) | [Phone](screens/studio-generation-progress-390.jpg) |
| Ready to export | [Desktop](screens/studio-generation-ready-1440.jpg) | [Phone](screens/studio-generation-ready-390.jpg) |

1. Open **Generate** to review sources, permissions and estimates. A missing original picture or recording now blocks the affected scene and offers a repair. Missing generated media makes a take eligible for regeneration.
2. Cancel during a scene and reopen the project. Completed takes persist. Select **Generate** again to prepare the unfinished scenes. A failed item has its own **Retry** action. A late result for an earlier script is kept with the matching undo step.
3. If a remote source returned a job ticket, retrying collects the original request. An uncertain paid submission requires explicit review before resending. The tests use local provider doubles for those cases. No paid calls or account sign-ins were made.

Chrome prepared three takes from the existing [local recording](local-runs/speech.wav). The test delays the second WAV decode or injects a read error, then verifies cancellation, reload, retry and preservation of prior timestamps. It also removes media and permission records in the temporary browser database and checks that export is blocked. This exercises scene preparation, without another model run.

```sh
npm run test -- apps/web/src/editor/generate.test.ts apps/web/src/editor/state.test.mts apps/web/src/test/flow.test.tsx packages/studio-core/test/generate.test.ts packages/studio-core/test/paid-work.test.ts
npm run build
PLAYWRIGHT_CHANNEL=chrome npm run test:browser -- scripts/browser/generation.browser.mjs --workers=1
```

## Export and keep each version

Use **Generate** to prepare the scene audio. The export panel lists the file types this browser can record. Choose **MP4** or **WebM** where available. Landscape renders at 1280 × 720, portrait at 720 × 1280 and square at 960 × 960. The canvas dimensions are independent of the talking-photo model's own resolution. The export uses real-time browser recording, so keep the tab visible.

| Screen | 1440 × 860 | 390 × 860 |
| --- | --- | --- |
| File type and size | [Desktop](screens/studio-export-format-1440.jpg) | [Phone](screens/studio-export-format-390.jpg) |
| Saved video | [Desktop](screens/studio-export-watch-1440.jpg) | [Phone](screens/studio-export-watch-390.jpg) |

We used the [Studio overview](https://help.heygen.com/en/articles/11049655-overview-our-new-ai-studio) and [caption guide](https://help.heygen.com/en/articles/8305536-how-to-use-captions) as public references at both widths. The public examples show the canvas controls and caption positions. The local export dialog describes the browser's actual output formats and storage. On phones Watch previously put a portrait movie in a small, wide player. The player now follows the source aspect ratio and the action rail moves below it.

New Studio and batch exports retain their own SRT and WebVTT files. In Watch, **Captions** saves SRT and the **More** menu saves WebVTT. The player uses the same saved words. Editing the project leaves these files unchanged. For videos saved before this change, captions can only be reconstructed from the current project if it still exists.

The Chrome tests decode actual exports of the earlier local picture and narration. They check the waveform and a separate measurement tone, the AI label and caption pixels, and whether a red marker appears during its assigned interval. They also compare download bytes with the saved video after reopening it and check that a missing audio track blocks export. This test exercises composition and recording. A separate video-model proof is still required.

```sh
npm run test -- apps/web/src/pages/test/video-store.test.ts apps/web/src/pages/test/video-backup.test.ts apps/web/src/test/flow.test.tsx packages/studio-core/test/compose.test.ts packages/studio-core/test/generate.test.ts packages/studio-core/test/video-timing.test.ts
npm run build
PLAYWRIGHT_CHANNEL=chrome npm run test:browser -- scripts/browser/video-versions.browser.mjs scripts/browser/editor-media.browser.mjs scripts/browser/captions.browser.mjs --workers=1
```

## Saving and restoring projects

For the signed-in library, we compared Chrome at 1440 and 390 px with the public [workspace guide](https://help.heygen.com/en/articles/13016632-how-to-organize-your-workspace-folders-collections-more) and [restore guide](https://help.heygen.com/en/articles/8300959-how-to-restore-a-deleted-video) on December 29. The desktop guides show card and row views with folder menus, a search field, filters, sorting and recovery actions. We used the first available grid frame, then the list and trash frames from the recovery guide. The phone layout is our adaptation of these desktop guides. No private account was used.

| Screen | Desktop | Phone | Result |
| --- | --- | --- | --- |
| Library | [1440](screens/projects-library-1440.jpg) | [390](screens/projects-library-390.jpg) | The view switch joins the sort and filter controls. The AI label fits beside the project status on small cards. |
| List | [1440](screens/projects-list-1440.jpg) | [390](screens/projects-list-390.jpg) | Folders show local counts and creation times. Phones retain counts and row menus, with edit times below each video title. |
| Move | [1440](screens/projects-move-1440.jpg) | [390](screens/projects-move-390.jpg) | Results can come from any folder. Only the actual common location of all selected drafts is disabled. |
| Trash | [1440](screens/projects-trash-1440.jpg) | [390](screens/projects-trash-390.jpg) | The wide cards became rows with backup, restore and delete controls. Phones retain all three. Local drafts show scene counts and deletion time. |

Choose **Export** from a project's menu to download a portable file. **Import** makes a new copy in the current folder. An unconfirmed avatar still requires permission on a new device. Browser-local projects have no remote collaborator field. Backups contain the script and media, so share them only with intended recipients.

The browser test compares the downloaded image and audio byte for byte with the original files before and after deleting a shared draft and restoring its backup. It verifies that local folder, trash and consent records stay out of the file. Another tab can no longer overwrite a move or restore a trashed project with a stale save. The database reads and writes the revision inside one transaction. The unit tests include simultaneous writers, failure recovery, shared assets and malformed files.

```sh
npm run test -- packages/studio-core/test/store.test.ts apps/web/src/pages/test/library.test.ts apps/web/src/editor/state.test.mts apps/web/src/pages/test/pages.test.mts apps/web/src/pages/test/creator.test.ts apps/web/src/pages/test/quick-tools.test.ts apps/web/src/pages/test/library.test.tsx
npm run build
PLAYWRIGHT_CHANNEL=chrome npm run test:browser -- scripts/browser/projects.browser.mjs scripts/browser/saving.browser.mjs --workers=1
```

## Saved videos

On December 29 we placed the public [download guide](https://help.heygen.com/en/articles/9834825-how-to-download-or-export-a-video) and [sharing guide](https://help.heygen.com/en/articles/11788079-how-to-share-your-videos) beside Chrome at 1440 and 390 px. These signed-in views were reconstructed from desktop guidance. The first available gallery frame has dark surfaces and the sharing guide has light ones. The app uses its existing theme and locally generated media. The [workspace guide](https://help.heygen.com/en/articles/13016632-how-to-organize-your-workspace-folders-collections-more) describes grouping videos in collections. The playlist arrangement and narrow layouts are local adaptations.

| Screen | Desktop | Phone | Result |
| --- | --- | --- | --- |
| Exported videos | [1440](screens/videos-gallery-1440.jpg) | [390](screens/videos-gallery-390.jpg) | Cards show the saved frame, duration, name, format and local actions. Collection shortcuts sit above them. |
| Collection | [1440](screens/videos-collection-1440.jpg) | [390](screens/videos-collection-390.jpg) | The saved captions travel with each version into the playlist. Removing an entry leaves the video in the gallery. |
| Review | [1440](screens/videos-downloads-1440.jpg) | [390](screens/videos-downloads-390.jpg) | The menu now offers a WAV soundtrack, the current frame as a PNG and WebVTT. The player keeps optional captions clear of text already burned into a frame. The actions move under the player on phones. |

**Download** keeps the original video. To save a still image, pause on the frame you want and use the menu next to **Share**. **Translate** opens the exact saved clip and its timed text. If the source is still available, **Translate source draft** in that menu opens the editable project. Older exports without saved subtitles may need a caption file.

The browser test creates a real export from the saved local picture and voice, permanently deletes its draft in a fresh browser profile, then checks collection playback, search, download bytes, frame dimensions, WAV duration, and both original and manually translated cues. A separate revision test checks landscape, portrait and square files after changes to the source. No model is called for this check.

```sh
npm run test -- apps/web/src/pages/test/video-store.test.ts apps/web/src/pages/test/video-backup.test.ts apps/web/src/pages/test/reviews.test.ts apps/web/src/pages/test/library.test.tsx
npm run build
PLAYWRIGHT_CHANNEL=chrome npm run test:browser -- scripts/browser/videos.browser.mjs scripts/browser/video-versions.browser.mjs --workers=1
```

## Local runner and browser comparison

The [Studio overview](https://help.heygen.com/en/articles/11049655-overview-our-new-ai-studio) shows the signed-in editing area and its generation action. On December 29 we compared that desktop guide beside our [1440 px](screens/studio-runner-1440.jpg) and [390 px](screens/studio-runner-390.jpg) views. The usual browser export stays first. Our additional local file action and instructions sit together in a closed disclosure, shown expanded here. At phone width the form stacks in the available width. The command line and the narrower form are local additions. The guide does not describe a compatible render file or phone layout.

Follow the [runner instructions](../apps/runner/README.md) to take a finished scene set out of the original tab. The private file contains source media and permission records. Use a trusted copy of the project on a machine that has the same fonts.

The [recorded comparison](local-runs/runner.json) covers twelve scenes totaling 65.82 seconds at 1280 × 720. A visible browser and the isolated runner used the same timing plan, 30 fps target, voice and background levels, caption and layer boundaries, and text measurements including an embedded WOFF2 face. Chrome decoded both WebMs. In the first and last scenes, the red overlay appeared only between the designated boundaries and both the title and subtitle regions contained rendered text. The test also checks an MP4 at phone width, missing permission records, changed font measurements, unsupported extensions and an existing destination. Browser recording time can vary slightly. These are re-exports using previously generated speech, with no new video inference.

```sh
npm run test:runner
npm run build
PLAYWRIGHT_CHANNEL=chrome npm run test:browser -- scripts/browser/video-versions.browser.mjs --workers=1
```

To refresh the long comparison and both screenshots, run

```sh
RECORD_LONG=yes RECORD_RUNNER=yes PLAYWRIGHT_CHANNEL=chrome npm run test:browser -- scripts/browser/video-versions.browser.mjs --workers=1 -g "local render runner"
```

## Keyframes and saved motion

Select a picture, shape, text layer or avatar. Choose **Animate this layer → Edit keyframes**, or open **AI Tools → Keyframes**. Move the playhead to a percentage of the layer’s visible time and add a keyframe. Use the controls to set horizontal and vertical offsets, scale, point opacity and the curve to the next point. Add a second point and preview. The layer opacity multiplies the point opacity, so either one can fade it.

**Motion Designer** recognizes a small local vocabulary. For example, “move right 20% and back linear” creates three points. Try left, right, up, down, bounce, reset, fade, slide, rise, pop or zoom. The **Saved motion** section keeps up to 24 named effects in the project. Applying a saved effect copies the motion and leaves the destination media, size and script timing intact.

On December 29 we compared the [Studio overview](https://help.heygen.com/en/articles/11049655-overview-our-new-ai-studio) beside the [1440 px](screens/studio-motion-1440.jpg) and [390 px](screens/studio-motion-390.jpg) layouts. The signed-in desktop guide anchors the script, canvas, thumbnail strip and tools. Our time controls use the existing right inspector and the phone’s Tools view. The keyframe diamonds, named effects, curve choices and keyword interpreter are local additions.

The [measured export](local-runs/motion.json) tracks two shapes at four points in the recording. Chrome checked the layer bounds, midpoint thumbnail, paused frame, live playback, saved effects after reload and decoded WebM. The markers move at constant speed for the first half, expand to 150%, fade to 60% and hold until the final point. This is a Studio composition test.

```sh
npm run test -- apps/web/src/editor/motion.test.ts apps/web/src/editor/directions.test.ts packages/studio-core/test/compose.test.ts
npm run build
PLAYWRIGHT_CHANNEL=chrome npm run test:browser -- scripts/browser/motion.browser.mjs --workers=1
```

## Motion compositions

In Studio, choose **AI Tools → Motion compositions**. Start with a layout, edit the text and choose **Add to scene**. To reuse an existing composition in the same scene, choose its saved name and update it. This replaces the linked layers after confirmation. **Unlink layers** keeps them as ordinary editable Studio elements.

**Edit HTML** accepts fragments of up to 16,000 characters and 24 separate text or shape tags. Its help lists the supported attributes. Use **Save source** to keep a file for this editor. **Save animation** exports a script-free HTML player. **Save poster** renders the midpoint as a PNG. The layout preview runs in an isolated frame with network access and scripts disabled. Studio's own renderer fits text into the specified boxes. Line wrapping and font metrics can differ from the HTML preview.

On December 29 we compared the [public motion composition guide](https://help.heygen.com/en/articles/15001510-how-to-create-videos-with-hyperframes-by-heygen) beside both widths. Its examples show animated type and overlays. The Studio inspector keeps those tasks next to the canvas and exposes the HTML editor on demand. On phones, preview and source share the Tools panel. This local editor supports a limited HTML subset. It cannot run arbitrary web apps, JavaScript, linked assets or general HyperFrames projects.

| Step | Desktop | Phone |
| --- | --- | --- |
| Layout | [1440 px](screens/composition-preview-1440.jpg) | [390 px](screens/composition-preview-390.jpg) |
| Source | [1440 px](screens/composition-html-1440.jpg) | [390 px](screens/composition-html-390.jpg) |

The [measured fallback](local-runs/composition.json) records a shape moving across a WebM after unlinking the HTML. The browser tests import a fragment, edit its text, download a poster and player, save the scene, reopen and change its linked layers, then export the native layers. The checker also exercises unsupported tags and project backups.

```sh
npm run test -- apps/web/src/editor/composition.test.ts
npm run build
PLAYWRIGHT_CHANNEL=chrome npm run test:browser -- scripts/browser/composition.browser.mjs --workers=1
```

## Remove a background on this device

Open **AI Tools → Remove background**, choose the picture and select **Remove background here**. The local worker uses [U²-Net small](https://huggingface.co/nfa04/u2netp-onnx). It can reuse installed weights from the launcher. A browser without those weights downloads about 4.6 MB on the first use. The worker verifies the file size and SHA-256 before it starts. Pictures remain on the device. The separate paid option stays under Advanced and requires its own confirmation.

Choose **Show mask** to inspect the edges. Move **Refine edge** left to keep more or right to tighten the cutout. Download a transparent PNG and the matching grayscale mask or apply the result. A presenter becomes a separate copy. Images are limited to six megapixels and 4,096 pixels per side. The model uses a 320 × 320 mask. Check fine details before relying on the result.

On December 29 we compared the [Studio media guide](https://help.heygen.com/en/articles/7951425-add-media-in-ai-studio) beside the [desktop cutout](screens/studio-cutout-1440.jpg) and [phone mask](screens/studio-cutout-390.jpg). The signed-in desktop guide shows selecting media and editing its layer. Our local controls use the inspector or the phone Tools view. The mobile mask preview and edge adjustment are local additions.

The [recorded run](local-runs/cutout.json) processed a previously generated [apple](local-runs/workflow.png) through the production Studio screen using the local worker. The [512 × 512 PNG](local-runs/cutout.png) has transparent, opaque and partially covered pixels. The [mask](local-runs/cutout-mask.png) is grayscale. Refining the edge changed the saved PNG. Undo, Redo and reload preserved the expected files. This proves the local mask and editing flow on one illustration. Fine hair and other difficult photographs remain unverified.

```sh
node scripts/prove-cutout.mjs
npm run test -- apps/web/src/lib/subject/subject.test.ts
npm run build
PLAYWRIGHT_CHANNEL=chrome npm run test:browser -- scripts/browser/cutout.browser.mjs --workers=1
```

To refresh the evidence on a computer with the verified weights under `models/u2net/u2netp.onnx`, set `COMFYUI_DIR` to your ComfyUI folder and run `node scripts/prove-cutout.mjs --record`. This starts an isolated launcher and Chrome, blocks external access and stops them when done.

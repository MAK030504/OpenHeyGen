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

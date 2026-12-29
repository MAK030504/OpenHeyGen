# Batch videos

Open **Apps → Batch mode**. Name the set and choose its format. Type a script, pick a presenter and choose a voice. Add another presenter to make a second version, or add a new script tab. An empty line starts a new scene. If you have a permitted recording in the library, select it under **Narration**. All presenters on that tab then share the recording and one transcript, regardless of paragraph breaks.

**Save as projects** produces editable drafts. **Generate** shows how many videos and scenes need work, the estimated total and which services would receive your inputs. Check the permissions and estimates before confirming. The built-in portrait source uses a still picture. A full-body motion prompt requires a compatible animation source.

Keep the tab open until the exports finish. If you stop, close the tab or lose a connection, reopen Batch mode in the same browser and choose **Review and resume**. The projects and completed takes live in this browser. Check any earlier requests with your provider if you see an alert in Studio. A failed row can be edited in Studio and retried independently. Results from successful rows are retained when another row fails. Clearing the queue leaves the drafts and saved videos intact.

Download finished files at any point between runs using **Download saved videos (.zip)**. Each file has its row number. The included `results.json` lists the row states and the size and duration of each completed file. The ZIP limit is 350 MB. For larger sets, use **Exported Videos** to save individual files.

## Browser checks

On December 29 we compared both widths with the signed-in desktop layout in the public [batch guide](https://help.heygen.com/en/articles/12704317-batch-mode). The setup now aligns the heading to the left and arranges the cast as compact cards beside the tabbed script. Our app keeps its existing navigation and adds a portrait mode selector, a saved recording option and an editable drafts action. The phone view stacks those fields and keeps the generation actions within reach. The guide does not show a phone view, local recovery controls or a multi-scene job.

| Screen | Desktop | Phone |
| --- | --- | --- |
| Scripts and presenters | [1440 px](screens/batch-setup-1440.jpg) | [390 px](screens/batch-setup-390.jpg) |
| Saved versions | [1440 px](screens/batch-results-1440.jpg) | [390 px](screens/batch-results-390.jpg) |

The [recorded results](local-runs/batch.json) cover two presentations made with existing local [speech](local-runs/speech.json), [illustration](local-runs/pixel.json) and [edited artwork](local-runs/workflow.json). The desktop run stopped during rendering, reloaded and resumed using the finished scene. A concurrent project edit prevented saving a stale first version. The unaffected video finished. Its SHA-256 matched in the partial ZIP and the final ZIP after retrying only the edited row. Chrome decoded speech in both archives. These were compositions from local assets. No new models were run for the test.

```sh
npm run test -- apps/web/src/pages/batch/queue.test.ts apps/web/src/pages/test/library.test.tsx
npm run build
PLAYWRIGHT_CHANNEL=chrome npm run test:browser -- scripts/browser/batch.browser.mjs --workers=1
```

## Unattended multi-scene exports

Expand the advanced option at the bottom of Batch mode for [desktop](screens/batch-runner-1440.jpg) or [phone](screens/batch-runner-390.jpg) instructions. The [local runner](../apps/runner/README.md) renders the Studio files in the terminal after scene generation. This is an added local workflow. The public batch guide covers single-scene clips.

The [queue record](local-runs/runner-batch.json) shows two two-scene WebM jobs. The first pass rejected a malformed input and rendered the other project. A second simultaneous command was blocked. After the damaged file was replaced, the runner finished it and kept the previous output byte for byte. The test decodes the second scene in each result and measures its audio and timed layers.

```sh
npm run test:runner
npm run build
PLAYWRIGHT_CHANNEL=chrome npm run test:browser -- scripts/browser/video-versions.browser.mjs scripts/browser/batch.browser.mjs --workers=1 -g batch
```

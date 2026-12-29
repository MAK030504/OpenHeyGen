# Make a workflow

Open **Apps → Workflows**. Start from a template or choose **New workflow**, pick a step and click **Add step**. Use **Picture from** and **Sound from** to choose a previous result. A connection follows its source when you move steps. If the source moves below its consumer, the editor highlights the missing link until you move it back or choose another input.

* **Narrated postcard** makes a landscape title card, reads an English script, sets the speech peak, then exports a video with a speaking illustrated presenter. The free browser voice can download 97 MB on first use. Keep this tab visible during video export. **Edit in Studio** opens an independently saved project.
* **Product spotlight** starts with a local model, changes the generated picture, resizes it with Pica and combines it with English narration. Choose a compatible local image model in **AI Sources** first. This workflow refuses paid or hosted image providers.
* **Pixel sticker** draws a 16 × 16 sprite locally, applies a filter and enlarges it with sharp pixel boundaries. Describe a small object in up to 12 English words. First use may download 36 MB.
* **Print a card** uses browser drawing, a color filter and Pica to make a 1920 px PNG. It works without model files.

Click **Run workflow** to start over. Each step shows its own status, preview and download. **Stop** cancels the chain. An image job already submitted to the local runner may finish there. **Retry step** keeps completed results above a failure. After a change use **Continue** to run from the first affected step.

Changes save in this browser on this address. Names and links use local storage, media uses IndexedDB. **Save a copy** duplicates the recipe without the outputs. Clearing site data removes both. Running another workflow in the same browser is blocked while a run is active when Web Locks is available.

## Examples

See the editor on [desktop](screens/workflow-1440.jpg) or [phone](screens/workflow-390.jpg).

* Compare the [Pixel sticker preview](local-runs/workflow.jpg) with the [512 × 512 PNG](local-runs/workflow.png). The workflow filters the sprite and enlarges it with sharp edges.
* Open the [Narrated postcard preview](local-runs/postcard.jpg) or [download the MP4](local-runs/postcard.mp4). Kokoro-82M reads the script and the illustrated presenter moves its mouth in response to the volume. Studio composes the video in your browser.

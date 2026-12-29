# AI Tools

[AI Studio](ai-studio.md) · [All tools](README.md)

Open **AI Tools** in a scene to direct motion and voice, draft a script or create media. Motion and voice directions use local keyword rules. Generating speech or media depends on the source you choose.

## Direct a scene

1. Add a title in [Elements](elements.md). Open **Motion Designer**, choose the title under **Layer** and try **Move right 20% and back**. Review the proposed motion, then select **Apply motion**.
2. Choose **Edit keyframes** to adjust the path and [preview the movement](layers.md#animate-the-graphic-with-keyframes). For an animated title with several layers, choose a **Starting point** in **Motion compositions**, name it and select **Add to scene**.
3. For a scene with a generated voice, open **Voice director** and try **Gentle**. Review the speed and volume, then select **Apply to voice**. Generate the scene again to hear the new pace. Voice directions require a generated voice and cannot change an uploaded recording.

## Choose a generation tool

Check **AI Sources** before starting. See [local models](../local-models.md) and [provider keys](../provider-keys.md) for setup.

| Tool | How to use it |
| --- | --- |
| Script Writer | Describe the audience and topic, set **Target length** and choose **Write a script**. Review the draft before using it in one or several scenes. |
| Image Generator | Describe the picture and choose **Create picture**, then **Use as background** or **Add to scene**. |
| AI Edit | Select a still picture, describe the result and adjust **Change strength**. **Edit picture** requires a local image source with editing support. |
| Remove background | Select a still picture or presenter, choose **Remove background here**, inspect the edges and select **Apply cutout**. The first use may download a model. |
| Video Generator | Choose text or an image as the source, describe the clip and select **Generate video**. This sends the inputs to a paid provider after confirmation. Cancellation can still incur charges. The clip starts muted. |
| Translate Video | Open [Translate Videos](translate-videos.md) with the current project to create a copy in another language. |

To make standalone assets outside a scene, open [Creative Studio](creative-studio.md).

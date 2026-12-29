# Interactivity

[AI Studio](ai-studio.md) · [All tools](README.md)

Use **Interactivity** to add a quiz and let viewers choose where to go next. For a new project built around choices, see [Interactive Video](interactive-video.md).

1. Prepare two scenes. In the first, select **Add quiz**. Write a **Quiz question**, enter at least two answers and check every correct one. Add **Feedback** to explain the answer.
2. Choose **Add button**. Label it “Continue” and set **Jump to** to scene 2. Add another button called “Watch again” and choose scene 1 for replay. Set **Button prompt** to “What would you like to do next?”
3. Choose **Test interactions**. Try a wrong answer, use **Check answer** and review the feedback. Select all correct answers to reveal the buttons. Follow each route to check its destination.
4. Generate every scene, return to **Interactivity** and choose **Download interactive HTML**. Keep the tab visible during export. Open the downloaded page in a browser to play the video with its quiz and buttons.

Scene jumps require **Wait for click**. To offer an external resource, select **Add web link** and enter a complete HTTPS address. Regular video exports omit interactive controls.

Review threads in [Scene comments](comments.md) stay in this browser. Exchange project files to share feedback with another editor.

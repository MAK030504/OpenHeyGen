# Studio for agents

[Open Studio for agents](https://imagine-art.github.io/OpenHeyGen/#/platform/mcp) to turn a JSON storyboard into editable scenes. Select **Load example** to try a three-scene plan without sharing a brief with a chat service.

## Bring a plan from a chat

1. Select your agent, fill in **Video brief** and choose a **Frame**. Open **View prompt** and check what you're about to share.
2. Copy the prompt into your chat. Paste the returned plan into **Storyboard JSON**, or choose **Import JSON** for a file under 1 MB.
3. Leave **Presenter** on **Text only** or choose an avatar with confirmed permission. Select **Preview scenes**. Use the numbered buttons to review the headings and spoken scripts.
4. Select **Save JSON** to download a copy of the plan. Choose **Open in Studio** to make a project and continue in [AI Studio](ai-studio.md).

If the plan fails validation, compare it with this minimal example. Use a title of up to 120 characters and 1–60 scenes. Each heading can have up to 100 characters and each script up to 4,000.

```json
{
  "title": "A quieter recording",
  "aspect": "16:9",
  "scenes": [
    {
      "heading": "Listen to the room",
      "script": "Record five seconds of silence and listen for background noise."
    }
  ]
}
```

## Optional local MCP setup

For a desktop client that can run local commands, choose its tab and expand **Set up a local MCP server**. Use **Download server**, enter the saved script's full path in **Server file path** and choose **Copy configuration**. Add the configuration to your client and restart it. The script needs Node.js 22 or later.

The `make_storyboard` tool checks the plan and returns JSON. It has no access to your projects and cannot render media or save files. Paste the result into the page to preview it.

[All tools](README.md)

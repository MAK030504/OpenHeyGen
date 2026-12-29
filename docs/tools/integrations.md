# Integrations

[Open Integrations](https://imagine-art.github.io/OpenHeyGen/#/integrations) · [All tools](README.md)

## Turn rows into drafts

1. Prepare a CSV file with a `script` column and an optional `title` column.

   ```csv
   title,script
   Welcome,Welcome to the workshop.
   Break,We will resume in ten minutes.
   ```

2. Open **Spreadsheets**, choose the file and check the draft titles. Use up to 100 entries in a file under 1 MB.
3. Choose **Create 2 drafts** for this example. Open the drafts in [Projects](projects.md) to select a presenter and voice.

**Documents** splits a text file into scenes at blank lines. **Calendar** creates greetings from calendar events. For automatic rendering, choose **Automation Tools**, select an avatar and voice, then **Review batch**. Check provider costs before proceeding.

## Send a finished export

- **Cloud Storage**, **Team Chat** and **Email** let you download the video or use the system share menu when available. For a synced folder, save the download into that folder.
- **Webhooks** sends a `video.ready` event with JSON metadata to a trusted HTTPS receiver that accepts browser requests. Choose the export and select **Review delivery**. The receiver must handle duplicate video IDs if you retry. The payload excludes the video file.

See the [API guide](../api.md) for programmatic access.

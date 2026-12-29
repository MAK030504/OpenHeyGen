# Local video conversion

The browser reads WebM, MP4 and QuickTime when the operating system and browser support their codecs. An unsupported codec can still fail to open even if the extension is recognized. For video exports, use WebCodecs in a secure browser context. Try a recent Chrome and switch to WebM if your device cannot encode AAC.

- **Upscale** renders stills through the existing image resizer. Video processing can change the size, contrast and frame rate. Slow motion still drops the soundtrack.
- **Clipping** keeps the chosen interval. Source-time captions follow the trim and shapes use a centered crop.
- **Remix** applies a chosen local color filter and tint. Recasting with an external provider is a separate action.
- **Speech cleanup** removes matching spans from sound and picture. **Video translation** can replace the soundtrack and burn in a reviewed subtitle track.

## Implementation and licenses

[The encoder](../apps/web/src/modules/common/media-export.ts) adapts the Apache-2.0 [OpenFal WebCodecs adapter](https://github.com/imagine-art/OpenFal/blob/main/web/src/tools/media-export.js). It uses [webm-muxer 5.1.4](https://github.com/Vanilagy/webm-muxer) and [mp4-muxer 5.2.2](https://github.com/Vanilagy/mp4-muxer), both MIT. These versions are deprecated upstream. The adapter isolates their API and tests the generated files in a browser. The encoder uses VP9 and Opus for WebM, and AVC and AAC for MP4. It limits queued frames, closes encoders on cancellation and preserves the full last frame duration in the WebM header.

[Track timing](../apps/web/src/modules/common/media-times.ts) reads MP4 presentation times through [MP4Box.js 2.6.0](https://github.com/gpac/mp4box.js), BSD-3-Clause. For WebM it reuses the [Studio EBML reader](../packages/studio-core/src/webm.ts). The browser decodes the source video and audio. A missing frame index falls back to 30 fps unless you selected a rate. Long files can take time to seek and use significant memory while the browser decodes the audio. The current path handles a primary audio track. Check another player for unusual codecs or multiple tracks. License texts are included in [third-party notices](../apps/web/public/third-party-notices.txt).

## Reproducing the checks

```sh
npm run check
PLAYWRIGHT_CHANNEL=chrome npm run test:browser -- scripts/browser/codecs.browser.mjs scripts/browser/cleanup.browser.mjs scripts/browser/talking.browser.mjs scripts/browser/workflows.browser.mjs --workers=1
```

On December 29 the Chrome tests generated local calibration clips, decoded the files, checked audio after a trim and a dub, inspected pixels at three timestamps, tested slow motion and cancelled a running export. The QuickTime case uses a generated AVC/AAC fixture with the QuickTime file type. This covers the tested codec combination. UI tests uploaded a moving rectangle clip at both widths and sought to the midpoint of each downloaded result preview. These checks exercise conversion and playback. They do not use a video model.

| Screen | Desktop | Phone |
| --- | --- | --- |
| Upscale | [1440](screens/codecs-upscale-1440.jpg) | [390](screens/codecs-upscale-390.jpg) |
| Clipping | [1440](screens/codecs-clipping-1440.jpg) | [390](screens/codecs-clipping-390.jpg) |
| Remix | [1440](screens/codecs-remix-1440.jpg) | [390](screens/codecs-remix-390.jpg) |

The public [clipping guide](https://help.heygen.com/en/articles/9278954-ai-clipping-explained) starts in the app library. These pictures document the local export results. They do not establish visual parity with a signed-in workspace.

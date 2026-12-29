# MuseTalk 1.5

Lip sync and LiveTalking each fetch the [selected files](source-files.txt) into their private environments during setup from [TMElyralab/MuseTalk](https://github.com/TMElyralab/MuseTalk/tree/69963839c0cdb66f63a6530c98a329dc3015138b), commit `69963839c0cdb66f63a6530c98a329dc3015138b`, under MIT. The original LICENSE and NOTICE are included.

This is the offline inference entry point, audio processor, model loaders, UNet, VAE and blending code. Training, demos, sample media, web UI, downloader, legacy Whisper, S3FD, pose estimation and third-party parsing checkpoints are excluded. The S3FD and parsing checkpoints have unclear permissions. During explicit setup the adapter patches a private copy of the script to use OpenCV YuNet landmarks, keep the timeline intact when detection fails, read frames from disk on demand, select Apple acceleration when available and report errors and progress.

The adapter pins revisions and SHA-256 digests for every file. No weights are redistributed here.

| Package | Revision | Terms |
| --- | --- | --- |
| [MuseTalk 1.5](https://huggingface.co/TMElyralab/MuseTalk/tree/b32b9e5e6dcb70f4c9206ca35d094a6e9eec5975/musetalkV15) | b32b9e5e6dcb70f4c9206ca35d094a6e9eec5975 | MIT, see weights.LICENSE and the HDTF notice below |
| [SD VAE ft mse](https://huggingface.co/stabilityai/sd-vae-ft-mse/tree/31f26fdeee1355a5c34592e401dd41e45d25a493) | 31f26fdeee1355a5c34592e401dd41e45d25a493 | MIT |
| [Whisper Tiny](https://huggingface.co/openai/whisper-tiny/tree/169d4a4341b33bc18d8881c4b69c2e104e1cc0af) | 169d4a4341b33bc18d8881c4b69c2e104e1cc0af | Apache-2.0 on the Hugging Face release |
| [YuNet March 2023](https://huggingface.co/opencv/face_detection_yunet/tree/3cc26e7f1014a5ee5d74a42acee58bafc9d0a310) | 3cc26e7f1014a5ee5d74a42acee58bafc9d0a310 | MIT, see YuNet.LICENSE |

The [MuseTalk maintainers](https://github.com/TMElyralab/MuseTalk/tree/69963839c0cdb66f63a6530c98a329dc3015138b#commercial-use-faq) ask commercial users to check permission and attribution with the [HDTF maintainers](https://github.com/MRzzm/HDTF). The setup screen presents this caveat before installation.

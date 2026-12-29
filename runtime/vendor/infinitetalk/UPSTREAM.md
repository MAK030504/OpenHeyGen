# InfiniteTalk

Source [MeiGen-AI/InfiniteTalk at 50aa0a94184315407a991ae804d9b58d6d311ba8](https://github.com/MeiGen-AI/InfiniteTalk/tree/50aa0a94184315407a991ae804d9b58d6d311ba8)
under [Apache-2.0](LICENSE.txt). Includes Wan code, copyright 2024–2025 The Alibaba Wan Team Authors.
The CLIP implementation credits [OpenAI CLIP](https://github.com/openai/CLIP/tree/d05afc436d78f1c48dc0dbf8e5980a9d471f35f6)
and [OpenCLIP](https://github.com/mlfoundations/open_clip/tree/7d8fd0dac57c45b099a6bbf2190ff2abff9f003a).
The [CLIP](LICENSE-clip.txt) and [OpenCLIP](LICENSE-open-clip.txt) MIT notices are included.

Setup fetches the [selected files](source-files.txt) from this commit for the original CLI
and the `src` and `wan` packages. The web demo, examples,
media, tools, Kokoro, scene segmentation, prompt extension and its Qwen utilities are omitted.
The [adapter](../../adapters/portrait.mjs) installs only the dependencies for one GPU, a still photo
and an existing speech track. It applies [single-gpu.patch](single-gpu.patch) to its private
installation to defer imports for video, distributed inference and bundled speech generation.
The model code and its generation settings are otherwise unchanged.

[weights.json](weights.json) lists the exact source revisions and per-file digests. The installer
verifies the SHA-256 of every LFS object and the Git object ID of each smaller configuration file.
The weights are fetched directly from their publishers on request. No checkpoints, voice samples or
portraits are shipped here.

| Model | Files installed | License on model card |
| --- | --- | --- |
| [MeiGen-AI/InfiniteTalk](https://huggingface.co/MeiGen-AI/InfiniteTalk/tree/d59847ebdacf19245bfca3fb23311c0cada8378a) | Single-speaker FP8 transformer and T5 with their quantization maps | [Apache-2.0](https://huggingface.co/MeiGen-AI/InfiniteTalk/blob/d59847ebdacf19245bfca3fb23311c0cada8378a/README.md) |
| [Wan-AI/Wan2.1-I2V-14B-480P](https://huggingface.co/Wan-AI/Wan2.1-I2V-14B-480P/tree/6b73f84e66371cdfe870c72acd6826e1d61cf279) | CLIP, VAE, tokenizer files and model configuration | [Apache-2.0](https://huggingface.co/Wan-AI/Wan2.1-I2V-14B-480P/blob/6b73f84e66371cdfe870c72acd6826e1d61cf279/LICENSE.txt) |
| [TencentGameMate/chinese-wav2vec2-base](https://huggingface.co/TencentGameMate/chinese-wav2vec2-base/tree/5f7a6cfdfc5440ec78748f79a9dd66f077c2b463) | Audio encoder and its settings from the safetensors conversion recommended by InfiniteTalk | [MIT](https://huggingface.co/TencentGameMate/chinese-wav2vec2-base/blob/5f7a6cfdfc5440ec78748f79a9dd66f077c2b463/README.md) |

The FP8 path loads the already combined transformer and T5, so it skips the redundant full-size
transformer shards, T5 and separate audio-condition model. The user supplies a system FFmpeg
with H.264 and AAC support. No FFmpeg build is redistributed here.

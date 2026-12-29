# Qwen3 TTS

[QwenLM/Qwen3-TTS](https://github.com/QwenLM/Qwen3-TTS/tree/022e286b98fbec7e1e916cb940cdf532cd9f488e) at `022e286b98fbec7e1e916cb940cdf532cd9f488e`, Apache-2.0. Original LICENSE included.

The dubbing installer fetches the pinned project in its private environment. Only the inference package is imported through the Masis Dub Qwen3 voice interface. We omit Gradio, the demo, training and other voice models from the installation dependencies.

[Qwen3-TTS 12Hz 0.6B Base](https://huggingface.co/Qwen/Qwen3-TTS-12Hz-0.6B-Base/tree/5d83992436eae1d760afd27aff78a71d676296fc) and its speech tokenizer are Apache-2.0. Files are checked against their Git object IDs or SHA-256 digests in `../../adapters/dubbing-models.json`. Local inference is offline and requires explicit permission to reproduce each speaker's voice for each job.

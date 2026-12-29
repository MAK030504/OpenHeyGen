# WhisperX

[m-bain/whisperX](https://github.com/m-bain/whisperX/tree/46a4714dd56f39ff83c037dd63680abfcd287178) at `46a4714dd56f39ff83c037dd63680abfcd287178`, BSD-2-Clause. Original LICENSE included.

Setup fetches the [selected files](source-files.txt) from this commit for alignment, schema, logging, audio and utilities plus the lazy package entry point. We omit the command line, ASR pipeline, diarization, VAD, subtitles, assets and tests. The adapter supplies Masis transcript segments and audio samples, uses the local English [Wav2Vec2 checkpoint](https://huggingface.co/facebook/wav2vec2-base-960h/tree/22aad52d435eb6dbaf354bdad9b0da84ce7d6156), Apache-2.0, and keeps the recognizer's word times for other languages. The installer checks pinned weights and prepares default Punkt sentence boundaries locally. No gated speaker models or separate tokenizer data are fetched.

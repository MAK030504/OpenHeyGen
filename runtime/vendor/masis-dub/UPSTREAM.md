# Masis Dub

[masis-ai/masis-dub](https://github.com/masis-ai/masis-dub/tree/c344fc010af74e67926d1fb3bf396612f6925e9f) at `c344fc010af74e67926d1fb3bf396612f6925e9f`, Apache-2.0.
The original LICENSE and NOTICE are included.

Setup fetches the [selected Python files](source-files.txt) from this commit for transcription, segmentation, line timing, speaker helpers, utilities and the Qwen voice interface. We omit the command line, server, remote translators, separation and face models, alternate voice model, application builds, benchmarks and tests. The adapter calls the local transcription and line synthesis functions directly. Studio keeps its own reviewed translations, glossary, locked lines, overlapping recordings, captions, music tracks and video renderer. It never selects the default noncommercial OmniVoice weights.

The installer verifies the [Whisper Base conversion](https://huggingface.co/Systran/faster-whisper-base/tree/ebe41f70d5b6dfa9166e2c581c45c9c0cfc57b66), MIT, using the hashes in `../../adapters/dubbing-models.json`. Model files are downloaded only during local setup.

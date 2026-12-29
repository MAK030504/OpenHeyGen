# Chatterbox

[Resemble AI Chatterbox](https://github.com/resemble-ai/chatterbox/tree/cc812d31d4a9b05452a1b906b086f5417a4cbd4a), MIT, commit `cc812d31d4a9b05452a1b906b086f5417a4cbd4a`. The maintainer has archived this research project. The Python package, packaging metadata, README and license are unchanged. Images, demos, examples, CI and tests are omitted. Individual source headers retain the applicable notices, including Apache-2.0 (see the repository license).

The installer builds a private copy for the paired computer. It leaves out the Gradio demo and optional segmentation and pronunciation libraries, including GPL-licensed pykakasi. The language menu omits Japanese. Chinese uses the included Cangjie table without optional word segmentation. The installer pins the [Perth watermarker](https://github.com/resemble-ai/Perth/tree/ff1c8ac55a976971245cdd53c18d6131ca00d993) at `ff1c8ac55a976971245cdd53c18d6131ca00d993` (MIT, see LICENSE-Perth). Both generation paths retain its watermark.

[Multilingual V3 and voice conversion files](https://huggingface.co/ResembleAI/chatterbox/tree/5bb1f6ee58e50c3b8d408bc82a6d3740c2db6e18) are MIT, revision `5bb1f6ee58e50c3b8d408bc82a6d3740c2db6e18`. The installer verifies the published LFS SHA-256 hashes and Git blob IDs. No model files, default speaker, credentials or recordings ship in this tree.

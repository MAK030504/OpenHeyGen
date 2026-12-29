# ACE-Step 1.5 Turbo

[ACE-Music/ACE-Step-1.5](https://github.com/ACE-Music/ACE-Step-1.5/tree/2e59c9d00d62c86ddb3d3b779203a20663f001f7) at `2e59c9d00d62c86ddb3d3b779203a20663f001f7`, MIT. The local nano-vllm dependency keeps its own [MIT notice](acestep/third_parts/nano-vllm/LICENSE).

Included are the Python inference and handler modules, core, Turbo model code, shared and Apple silicon model code, the configuration types imported by the handler, and the upstream dependency manifest and lockfile. The lockfile uses the local nano-vllm package on platforms other than Apple silicon. The separate API, web UI, launchers, training pipeline, language model inference, other model variants, demonstrations, media and tests are omitted.

During setup [the adapter](../../adapters/acestep.mjs) fetches the [selected files](source-files.txt) from this commit into the private music environment and installs the locked dependencies. The [worker](../../adapters/score-worker.py) imports the source directly and calls `generate_music` for one text-to-music track. The separate HTTP service and a user-managed Python installation remain optional.

The [default model pack](https://huggingface.co/ACE-Music/Ace-Step1.5/tree/19671f406d603126926c1b7e2adc169acbcade22) is MIT at `19671f406d603126926c1b7e2adc169acbcade22`. Setup verifies the model files against the hashes in [acestep-install.py](../../adapters/acestep-install.py). No weights ship with this module.
